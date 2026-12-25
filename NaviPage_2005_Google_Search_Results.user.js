// ==UserScript==
// @name         NaviPage - 2005 Google - Search Results
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  2005-era reskin for Google search results pages
// @author       Solarity991
// @license      MIT
// @match        *://www.google.com/search*
// @match        *://www.google.com/local*
// @match        *://www.google.com/maps
// @match        *://www.google.com/maps?*
// @match        *://www.google.com/maps/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

/*
 * NaviPage - 2005 Google - Search Results
 * Copyright (c) 2026 Solarity991. MIT License.
 *
 * The web results code (the "Web results" block above runGoogleResults) contains code
 * reused or adapted from Gplex Extended v9.1.3, Copyright (c) 2026 Ziptino9098, which
 * is derived from "Gplex - Old Google Frontend" by lightbeam24
 * (https://greasyfork.org/scripts/492193). Each function there notes whether it was
 * copied or adapted from Gplex. The Gplex portions are used under the MIT License,
 * reproduced here:
 *
 * Copyright (c) 2026 Ziptino9098
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Google logos and images are not covered by either licence and are not copied here.
 */

(function() {
    'use strict';

    // NaviPage opens Google pages in hidden frames itself (the related-pages and Local-cards fallbacks) and
    // reads them; inside a frame this script does nothing.
    if (window.top !== window.self) return;

    var RETRO_ICON  = "https://retrogoogle.neocities.org/2001/favicon.png";
    var GOOGLE_LOGO = "https://retrogoogle.neocities.org/2004/logo.gif";
    // Backup copies of Google's pager GIFs (npPagerImg / npPagerFallback).
    var NP_PAGER_FB = "https://retrogooglemobile.neocities.org/Google%20Search%20Results/";

    // Gecko / Firefox compatibility helpers
    // Google's results pages send a CSP that requires Trusted Types for scripts. Current Firefox (and so
    // PowerFox) enforces it, which makes plain document.write(string) and el.innerHTML = string throw a
    // TypeError, and the retro page never appears. These helpers use a Trusted Types policy when the page allows
    // one, and otherwise build the page with createElement and friends, so no string is ever handed to the HTML
    // parser.
    // Filter the console for "[NaviPage]" to see what ran.
    function log() {
        try {
            var args = Array.prototype.slice.call(arguments);
            args.unshift("[NaviPage]");
            console.log.apply(console, args);
        } catch (e) {}
    }

    var ttPolicy = null, ttTried = false;
    function getTTPolicy() {
        if (ttTried) return ttPolicy;
        ttTried = true;
        try {
            if (window.trustedTypes && window.trustedTypes.createPolicy) {
                ttPolicy = window.trustedTypes.createPolicy("navipage", {
                    createHTML: function(s) { return s; }
                });
            }
        } catch (e) {
            ttPolicy = null;   // the page's CSP does not allow this policy name
            log("Trusted Types policy not allowed, building the page with DOM calls instead:", e && e.message);
        }
        return ttPolicy;
    }

    // Constructable stylesheets are a fallback for when a strict CSP stops an
    // inline <style> element from applying.
    function rescueStyles() {
        try {
            var styles = document.querySelectorAll("style");
            for (var i = 0; i < styles.length; i++) {
                if (!styles[i].sheet && styles[i].textContent && window.CSSStyleSheet && document.adoptedStyleSheets) {
                    var sheet = new CSSStyleSheet();
                    sheet.replaceSync(styles[i].textContent);
                    document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]);
                }
            }
        } catch (e) { log("style fallback failed:", e && e.message); }
    }

    // ---- Minimal HTML-to-DOM builder (no innerHTML / DOMParser) ----
    // Handles the simple, well-formed markup this script generates: nested
    // tags, void tags, quoted attributes, entities, <style>, <title>.
    // <script> blocks are skipped (as they would be with innerHTML).
    var NAMED_ENTITIES = {
        nbsp: " ", lt: "<", gt: ">", amp: "&", quot: "\"", apos: "'",
        ndash: "–", mdash: "—", raquo: "»", laquo: "«",
        copy: "©", bull: "•", middot: "·", hellip: "…"
    };
    var VOID_TAGS = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1 };
    var HEAD_TAGS = { title: 1, meta: 1, link: 1, style: 1, base: 1 };
    var CLOSES_P  = { address: 1, blockquote: 1, center: 1, div: 1, dl: 1, fieldset: 1, form: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, hr: 1, ol: 1, p: 1, pre: 1, table: 1, ul: 1 };

    function decodeEntities(s) {
        return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, function(m, e) {
            if (e.charAt(0) === "#") {
                var code = e.charAt(1).toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
                try { return String.fromCodePoint(code); } catch (x) { return m; }
            }
            var v = NAMED_ENTITIES[e.toLowerCase()];
            return v === undefined ? m : v;
        });
    }

    function parseAttrs(str) {
        var out = [], re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g, m;
        while ((m = re.exec(str)) !== null) {
            var v = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ""));
            out.push([m[1].toLowerCase(), decodeEntities(v)]);
        }
        return out;
    }

    function applyAttrs(el, attrs) {
        for (var i = 0; i < attrs.length; i++) {
            var name = attrs[i][0], val = attrs[i][1];
            try {
                if (name.slice(0, 2) === "on") {
                    // Inline handlers are Trusted Types script sinks. Support the one
                    // pattern this script uses (clearing a hidden form field).
                    var m = /^this\.form\.(?:elements\[['"]([^'"]+)['"]\]|([A-Za-z_]\w*))\.value\s*=\s*(?:''|"");?$/.exec(val);
                    if (m && name === "onclick") {
                        (function(field) {
                            el.addEventListener("click", function() {
                                if (el.form && el.form.elements[field]) el.form.elements[field].value = "";
                            });
                        })(m[1] || m[2]);
                    } else {
                        log("skipped inline " + name + " handler");
                    }
                } else if (name === "style") {
                    el.style.cssText = val;   // CSSOM, so a strict style CSP cannot block it
                } else {
                    el.setAttribute(name, val);
                }
            } catch (e) {}
        }
    }

    // Returns { head: DocumentFragment, body: DocumentFragment, bodyAttrs: [[name, value], ...] }
    function buildNodes(html) {
        var lower = html.toLowerCase();
        var head = document.createDocumentFragment();
        var body = document.createDocumentFragment();
        var bodyAttrs = [];
        var inBody = false;
        var stack = [];
        var TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/y;
        var i = 0, n = html.length;

        function top() { return stack.length ? stack[stack.length - 1] : null; }
        function topName() { var t = top(); return t ? t.nodeName.toLowerCase() : ""; }
        function addNode(node, name) {
            var t = top();
            if (t) { t.appendChild(node); return; }
            if (!inBody && name && HEAD_TAGS[name]) { head.appendChild(node); return; }
            inBody = true;
            body.appendChild(node);
        }
        function addText(s) {
            if (!s) return;
            if (!top() && !inBody && /^\s*$/.test(s)) return;
            addNode(document.createTextNode(decodeEntities(s)), null);
        }
        function popWhile(re) { while (stack.length && re.test(topName())) stack.pop(); }

        while (i < n) {
            var lt = html.indexOf("<", i);
            if (lt === -1) { addText(html.slice(i)); break; }
            if (lt > i) addText(html.slice(i, lt));
            if (html.substr(lt, 4) === "<!--") {
                var ce = html.indexOf("-->", lt + 4);
                i = ce === -1 ? n : ce + 3;
                continue;
            }
            var c1 = html.charAt(lt + 1);
            if (c1 === "!" || c1 === "?") {
                var de = html.indexOf(">", lt);
                i = de === -1 ? n : de + 1;
                continue;
            }
            TAG_RE.lastIndex = lt;
            var m = TAG_RE.exec(html);
            if (!m) { addText("<"); i = lt + 1; continue; }
            i = TAG_RE.lastIndex;

            var closing = m[1] === "/", name = m[2].toLowerCase(), attrStr = m[3];

            if (closing) {
                for (var k = stack.length - 1; k >= 0; k--) {
                    if (stack[k].nodeName.toLowerCase() === name) { stack.length = k; break; }
                }
                continue;
            }
            if (name === "html" || name === "head") continue;
            if (name === "body") { bodyAttrs = parseAttrs(attrStr); inBody = true; continue; }
            if (name === "script") {
                var se = lower.indexOf("</script", i);
                var sg = se === -1 ? -1 : lower.indexOf(">", se);
                i = sg === -1 ? n : sg + 1;
                log("skipped an inline <script> block");
                continue;
            }

            // Implied end tags
            if (CLOSES_P[name] && topName() === "p") stack.pop();
            else if (name === "li" && topName() === "li") stack.pop();
            else if (name === "td" || name === "th") popWhile(/^(td|th)$/);
            else if (name === "tr") popWhile(/^(td|th|tr)$/);
            else if (name === "tbody" || name === "thead" || name === "tfoot") popWhile(/^(td|th|tr|tbody|thead|tfoot)$/);
            else if (name === "option" && topName() === "option") stack.pop();

            var el = document.createElement(name);
            applyAttrs(el, parseAttrs(attrStr.replace(/\/\s*$/, "")));

            // <table><tr> gets an implied <tbody>, as the real parser does
            if (name === "tr" && topName() === "table") {
                var tb = document.createElement("tbody");
                top().appendChild(tb);
                stack.push(tb);
            }

            if (name === "style" || name === "title" || name === "textarea") {
                var re2 = lower.indexOf("</" + name, i);
                var raw = html.slice(i, re2 === -1 ? n : re2);
                el.textContent = name === "style" ? raw : decodeEntities(raw);
                addNode(el, name);
                var rg = re2 === -1 ? -1 : lower.indexOf(">", re2);
                i = rg === -1 ? n : rg + 1;
                continue;
            }

            addNode(el, name);
            if (!VOID_TAGS[name] && !/\/\s*$/.test(attrStr)) stack.push(el);
        }
        return { head: head, body: body, bodyAttrs: bodyAttrs };
    }

    // Swap the built nodes into the live document.
    function applyBuilt(built) {
        var root = document.documentElement;
        if (!root) {
            root = document.createElement("html");
            document.appendChild(root);
        }
        var head = document.head;
        if (!head) { head = document.createElement("head"); root.insertBefore(head, root.firstChild); }
        var body = document.body;
        if (!body) { body = document.createElement("body"); root.appendChild(body); }

        while (head.firstChild) head.removeChild(head.firstChild);
        head.appendChild(built.head);

        while (body.attributes.length) body.removeAttribute(body.attributes[0].name);
        for (var i = 0; i < built.bodyAttrs.length; i++) {
            try { body.setAttribute(built.bodyAttrs[i][0], built.bodyAttrs[i][1]); } catch (e) {}
        }
        while (body.firstChild) body.removeChild(body.firstChild);
        body.appendChild(built.body);
        rescueStyles();
    }

    // Replace the whole document with a full HTML string.
    function writeDocument(html) {
        var policy = getTTPolicy();
        // Only call document.open() when document.write can succeed, because
        // open() wipes the page and a failed write would leave it blank.
        if (!window.trustedTypes || policy) {
            try {
                document.open();
                document.write(policy ? policy.createHTML(html) : html);
                document.close();
                log("page written with document.write" + (policy ? " (Trusted Types policy)" : ""));
                return;
            } catch (e) {
                log("document.write failed, switching to DOM calls:", e && e.message);
                try { document.close(); } catch (e2) {}
            }
        }
        applyBuilt(buildNodes(html));
        log("page written with DOM calls");
    }

    // Set an element's contents from an HTML string (also handles <html> itself).
    function setInner(el, html) {
        var policy = getTTPolicy();
        if (!window.trustedTypes || policy) {
            try {
                el.innerHTML = policy ? policy.createHTML(html) : html;
                return;
            } catch (e) {
                log("innerHTML failed, switching to DOM calls:", e && e.message);
            }
        }
        var built = buildNodes(html);
        if (el === document.documentElement) {
            applyBuilt(built);
        } else {
            while (el.firstChild) el.removeChild(el.firstChild);
            el.appendChild(built.head);
            el.appendChild(built.body);
            rescueStyles();
        }
    }

    var path = window.location.pathname;
    var params = new URLSearchParams(window.location.search);
    var tbm = params.get('tbm') || '';
    var udm = params.get('udm') || '';

    // ---- Early guard ----------------------------------------------------
    // The script starts at document-start. On the routes it replaces with a 2005 page (web results and Local
    // results, including Google's /maps redirect of a Local search) it hides the page at once with opacity 0
    // (not visibility: hidden, so innerText can still read it). Google's modern page is never shown while
    // NaviPage reads it; the user sees white until the 2005 page is written. Every route still starts at
    // DOMContentLoaded. npShow() brings the page back when ours is written, or after 45 s regardless, so it can
    // never stay blank.
    function npHideEarly() {
        function apply() {
            try {
                var root = document.documentElement;
                root.style.setProperty("opacity", "0", "important");
                var s = document.createElement("style");
                s.id = "np-hide";
                s.textContent = "html{opacity:0!important;background:#fff!important;}";
                (document.head || root).appendChild(s);
            } catch (e) {}
        }
        // At document-start some browsers have not made the <html> element
        // yet: wait for it (one observer, disconnected as soon as it exists).
        if (document.documentElement) {
            apply();
        } else {
            try {
                var mo = new MutationObserver(function() {
                    if (document.documentElement) { mo.disconnect(); apply(); }
                });
                mo.observe(document, { childList: true });
            } catch (e) {}
        }
        setTimeout(npShow, 45000);
    }
    function npShow() {
        try {
            var s = document.getElementById("np-hide");
            if (s && s.parentNode) s.parentNode.removeChild(s);
            if (document.documentElement) document.documentElement.style.removeProperty("opacity");
        } catch (e) {}
    }

    // Writes a NaviPage page in place of
    // Google's at once: Google's page is stopped first (its HTML and scripts
    // are never loaded or run), an <html> element is made if the browser has
    // not made one yet (at document-start it may not have), and NaviPage's
    // page is put into it. document.write is not used here: browsers ignore
    // it at this early point. then() runs once the page is in place.
    function npEarlyPage(html, then) {
        try { window.stop(); } catch (e) {}
        if (!document.documentElement) document.appendChild(document.createElement("html"));
        setInner(document.documentElement, html);
        html = null;
        npShow();
        if (then) then();
    }

    var npRoute = path.indexOf('/local') === 0 ? "local"
        : (path === '/maps' || path.indexOf('/maps/') === 0) ? (npLocalRequest() ? "local" : "")
        : (tbm === 'isch' || udm === '2') ? "images"
        : (tbm === 'nws' || udm === '14') ? "news"
        : (tbm === 'shop' || udm === '28') ? "froogle"
        : (params.get('np_rel') === '1' && params.get('q')) ? "related"
        : "web";
    // Local results and related pages write their own page at once
    // (npEarlyPage), so only ordinary web results need hiding.
    if (npRoute === "web") npHideEarly();

    // /maps belongs to the Homepages script (Google Maps); this script keeps /local.
    // Google now redirects /local to /maps, so this script also runs on /maps, but
    // acts there only for a Local search request (npLocalRequest); everything else
    // on /maps is left to the Homepages script.
    function npStartRoute() {
        if (npRoute === "images") runImagesResults();
        else if (npRoute === "news") runNewsResults();
        else if (npRoute === "froogle") runFroogleResults();
        else if (npRoute === "web") runGoogleResults();
    }
    // Local results and related-pages searches don't wait for Google's page: they stop it, write their own 2005
    // page at once and fill it in as their data arrives. Every other route starts at DOMContentLoaded.
    if (npRoute === "local") runLocalResults();
    else if (npRoute === "related") runRelatedResults();
    else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", npStartRoute);
    else npStartRoute();

    // Web results
    // Each function here says whether it was copied unchanged from Gplex Extended v9.1.3 ("From") or adapted
    // from it (changes noted); the rest is NaviPage's own. Line numbers refer to latest_Gplex_Extended.user.js
    // (v9.1.3). Gplex code is used under its MIT licence; see the notice at the top of this file.

    // From ugfEscapeHtml (Gplex 94132-94138).
    // Escapes & < > " (not '), so every attribute below is double-quoted.
    function ugfEscapeHtml(t) {
        return String(t == null ? "" : t)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    // From ugfBasicHref (Gplex 93505-93516).
    // Unwraps /url?q= redirect links. Returns "" for anything that is not http(s).
    function ugfBasicHref(a) {
        let href = a.getAttribute("href") || "";
        if (href.indexOf("/url?") === 0 || href.indexOf("https://www.google.com/url?") === 0) {
            try {
                const u = new URL(href, "https://www.google.com");
                href = u.searchParams.get("q") || u.searchParams.get("url") || "";
            } catch (e) {
                href = "";
            }
        }
        // Google now links results through /goto?url=<token> (the address is sealed in the token and only
        // Google's redirect knows it). Dropping those left only the odd result that still linked directly, so
        // they're kept as absolute Google links, which still take the user to the site.
        if (/^(https:\/\/www\.google\.com)?\/goto\?/.test(href)) {
            return href.charAt(0) === "/" ? "https://www.google.com" + href : href;
        }
        return /^https?:\/\//.test(href) ? href : "";
    }

    // For a /goto result the
    // site's address is only shown, not linked: Google prints it in the
    // result's <cite> as "https://example.com › path › page". This turns it
    // back into an address for the green URL line ("" when there is none).
    // Snippet text without the "Read more" link Google now adds to it.
    function npSnippetText(node) {
        var s = String(node.innerText || node.textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
        return s.replace(/\s*Read more$/, "");
    }
    function npIsGoogleGoto(href) {
        return /^https:\/\/www\.google\.com\/goto\?/.test(href);
    }
    function npCiteUrl(box) {
        var c = box ? box.querySelector("cite") : null;
        if (!c) return "";
        var s = String(c.textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
        if (!/^https?:\/\/\S/.test(s)) return "";
        return s.replace(/\s*\u203a\s*/g, "/");
    }

    // Adapted from ugfGetSearchTerms (Gplex 44947-44978).
    // Changed: no UGF_LANG / lang argument (uses the page language); skips -excluded words
    // and operator words such as site:example.com, which 2005 Google never bolded.
    // The Intl.Segmenter pass is kept behind its original guard: it only runs where
    // Intl.Segmenter exists (not MyPal or PowerFox, where plain word splitting is used).
    function ugfGetSearchTerms(query) {
        if (!query || !query.trim()) return [];
        const lang = document.documentElement.lang || navigator.language || "en";
        const terms = new Set();
        const isCjk = function(s) { return /[一-鿿぀-ヿ가-힯]/.test(s); };

        // 1. Whitespace tokens
        query.trim().split(/\s+/).forEach(function(w) {
            if (/^-/.test(w) || /^[a-z_]+:/i.test(w)) return;          // NaviPage addition
            const clean = w.replace(/^["'+]+|["'+]+$/g, "").trim();
            if (!clean) return;
            if (isCjk(clean) ? clean.length >= 1 : clean.length >= 3) {
                terms.add(clean);
            }
        });

        // 2. Native Intl.Segmenter for fine-grained multi-language word segmentation
        if (typeof Intl !== "undefined" && Intl.Segmenter) {
            try {
                const segmenter = new Intl.Segmenter(lang, { granularity: "word" });
                const segments = segmenter.segment(query);
                for (const item of segments) {
                    if (item.isWordLike) {
                        const trimmed = item.segment.trim();
                        if (isCjk(trimmed) ? trimmed.length >= 1 : trimmed.length >= 3) {
                            terms.add(trimmed);
                        }
                    }
                }
            } catch (e) {}
        }

        return Array.from(terms);
    }

    // Adapted from ugfNewsBold (Gplex 44980-45045).
    // Changed: the term list is passed in (Gplex read its global searchValue); renamed.
    // Returns escaped HTML with the literal query terms wrapped in <b>. Input is plain text.
    function ugfBoldTerms(text, terms) {
        if (!text) return "";
        if (!terms || !terms.length) {
            return ugfEscapeHtml(text);
        }

        const intervals = [];
        const isCjk = function(s) { return /[一-鿿぀-ヿ가-힯]/.test(s); };

        terms.forEach(function(term) {
            const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            let re;
            if (isCjk(term)) {
                re = new RegExp(safe, "gi");
                let match;
                while ((match = re.exec(text)) !== null) {
                    intervals.push({ start: match.index, end: match.index + match[0].length });
                }
            } else {
                // Unicode letter/digit boundary for Latin / Cyrillic / European words
                re = new RegExp("(?:^|[^\\p{L}\\p{N}])(" + safe + ")(?=[^\\p{L}\\p{N}]|$)", "giu");
                let match;
                while ((match = re.exec(text)) !== null) {
                    const fullMatch = match[0];
                    const group1 = match[1];
                    const offset = fullMatch.indexOf(group1);
                    const start = match.index + offset;
                    intervals.push({ start: start, end: start + group1.length });
                    if (re.lastIndex === match.index) re.lastIndex++;
                }
            }
        });

        if (!intervals.length) {
            return ugfEscapeHtml(text);
        }

        // Sort intervals by start ascending, then end descending
        intervals.sort(function(a, b) {
            return a.start - b.start || b.end - a.end;
        });

        // Merge overlapping or adjacent intervals
        const merged = [intervals[0]];
        for (let i = 1; i < intervals.length; i++) {
            const last = merged[merged.length - 1];
            const curr = intervals[i];
            if (curr.start <= last.end) {
                last.end = Math.max(last.end, curr.end);
            } else {
                merged.push(curr);
            }
        }

        // Build safe HTML string from raw slices to prevent HTML tag collisions
        let result = "";
        let lastIndex = 0;
        merged.forEach(function(interval) {
            result += ugfEscapeHtml(text.slice(lastIndex, interval.start));
            result += "<b>" + ugfEscapeHtml(text.slice(interval.start, interval.end)) + "</b>";
            lastIndex = interval.end;
        });
        result += ugfEscapeHtml(text.slice(lastIndex));

        return result;
    }

    // Adapted from ugfDateDash (Gplex 44104-44124).
    // Gplex only swapped " - " for the em dash after a date prefix; NaviPage removes the
    // modern "Feb 4, 2026 -" / "3 days ago -" prefix entirely (2005 results had none).
    function npStripDatePrefix(text) {
        var M = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
        var re = new RegExp("^\\s*(?:" + M + " \\d{1,2}, \\d{4}|\\d{1,2} " + M + " \\d{4}|\\d+ (?:second|minute|hour|day|week|month|year)s? ago)\\s*[\\u2014\\u2013-]\\s*");
        return text.replace(re, "");
    }

    // Adapted from ugfClassicUrlLines (Gplex 93922-93954) and its CSS (34080-34090).
    // Changed: returns an HTML string for one result instead of editing Gplex's DOM, and runs
    // once (Gplex re-ran it from a MutationObserver). Kept: scheme stripped, 60 character
    // cut-off, " - " separators, Cached = Wayback Machine (https://web.archive.org/web/2/).
    // Removed: the "Similar pages" link (the related: operator is retired) and any file size.
    function npUrlLine(href, citeUrl) {
        // A /goto link shows the address from the result's <cite>; Cached is kept only when that address is
        // whole (not cut short by Google with an ellipsis).
        if (npIsGoogleGoto(href)) {
            if (!citeUrl) return "";
            var whole = !/\u2026|\.\.\./.test(citeUrl);
            var cs = citeUrl.replace(/^https?:\/\//, "");
            if (cs.length > 60) cs = cs.slice(0, 57) + "...";
            return '<div class="u"><span class="a">' + ugfEscapeHtml(cs) + "</span>" +
                (whole ? ' - <a class="fl" href="' + ugfEscapeHtml("https://web.archive.org/web/2/" + citeUrl) + '">Cached</a>' : "") +
                "</div>";
        }
        var shown = href.replace(/^https?:\/\//, "");
        if (shown.length > 60) {
            shown = shown.slice(0, 57) + "...";
        }
        return '<div class="u"><span class="a">' + ugfEscapeHtml(shown) + '</span> - ' +
               '<a class="fl" href="' + ugfEscapeHtml("https://web.archive.org/web/2/" + href) + '">Cached</a></div>';
    }

    // Adapted from ugfEraResultsLine (Gplex 44840-44866).
    // Changed: works from the scraped #result-stats text and returns a string. Gplex took the
    // first number in the text, which is "2" on "Page 2 of about 659,000,000 results", so the
    // count is read after "about" instead; the last result number is the real count shown.
    function npResultsLine(statsText, first, last, query) {
        var t = String(statsText || "").replace(/\s+/g, " ");
        var num = "(\\d[\\d.,\\u00a0\\u202f ]*\\d|\\d)";
        var m = new RegExp("(?:of about|about)\\s*" + num, "i").exec(t) ||
                new RegExp("^\\s*" + num + "\\s+results?", "i").exec(t);
        var count = m ? m[1].replace(/[   ]/g, ",") : "";
        var s = /\(\s*([\d.,]+)\s*(?:s\b|sec|seconds?)/i.exec(t);
        var secs = s ? s[1] : "";
        return "Results <b>" + first + "</b> - <b>" + last + "</b>" +
               (count ? " of about <b>" + ugfEscapeHtml(count) + "</b>" : "") +
               " for <b>" + ugfEscapeHtml(query) + "</b>." +
               (secs ? " (<b>" + ugfEscapeHtml(secs) + "</b> seconds)" : "");
    }

    // Adapted from non-organic exclusion list (Gplex ~39609-39616, inside parseHTMLNeo).
    // Changed: written with closest()/querySelector instead of ?. chains.
    function npIsNonOrganic(h3) {
        if (h3.closest('[data-attrid*="lab/"], .related-question-pair, .EyBRub, .vRy7rc')) return true;
        var box = h3.closest(".MjjYud");
        if (box) {
            var hd = box.querySelector('[role="heading"][aria-level="2"]');
            var t = hd ? String(hd.textContent || "").trim() : "";
            if (t === "People also ask" || t === "Things to know") return true;
        }
        return false;
    }

    // Adapted from "Did you mean" reader (Gplex ~39771-39800).
    // Changed: only reads #fprs (no ugfNeuroMine / dynamic-visibility-control paths) and
    // returns a plain object that the page builder turns into 2005 markup.
    function npReadSpelling() {
        var fprs = document.querySelector("#fprs");
        if (!fprs) return null;
        var links = fprs.querySelectorAll("a[href]");
        if (!links.length) return null;
        var txt = String(fprs.textContent || "").replace(/\s+/g, " ").trim();
        return {
            dym: /^\s*Did you mean/i.test(txt),
            fixed: String(links[0].textContent || "").trim(),
            href: links[0].href,
            instead: links[1] ? String(links[1].textContent || "").trim() : "",
            insteadHref: links[1] ? links[1].href : ""
        };
    }

    // (layout reconstructed from an early-2006 saved Google results
    // page; artwork as in Gplex's 2005 pager, 25694-25717, but the individual GIFs
    // rather than Gplex's later nav_logo3.png sprite).
    // The "Goooooogle" pager drawn with Google's original GIFs, one table cell per
    // piece, the page number or Previous/Next under its image:
    //   "Result Page:" | nav_previous (with Previous) or nav_first |
    //   nav_current / nav_page per page | nav_next (with Next).
    // Images come from www.google.com first; an image that fails to load is switched
    // once to the copy on NaviPage's Neocities site (npPagerFallback).
    // The last page has no nav_last.gif any more (Google returns 404 for it), so the
    // "gle" there is nav_next.gif shown 44 px wide: the same artwork, arrow cut off.
    function npPagerImg(name, w, crop) {
        var img = '<img src="https://www.google.com/' + name + '" data-np-fb="' + NP_PAGER_FB + name +
            '" width="' + w + '" height="26" alt="" border="0">';
        return crop ? '<span class="np-crop" style="width:' + crop + 'px">' + img + "</span>" : img;
    }
    // pages: [{ n: number, href: link or "" for the current page }]
    // prevHref / nextHref: "" when there is no previous / next page.
    function npPagerHTML(pages, prevHref, nextHref) {
        var h = '<div class="np-pg"><table border="0" cellpadding="0" cellspacing="0" align="center"><tr align="center" valign="top">' +
            '<td valign="bottom" nowrap class="np-rp">Result&nbsp;Page:&nbsp;</td>';
        h += prevHref
            ? '<td nowrap><a href="' + ugfEscapeHtml(prevHref) + '">' + npPagerImg("nav_previous.gif", 68) + '<span class="b">Previous</span></a></td>'
            : '<td>' + npPagerImg("nav_first.gif", 18) + "</td>";
        pages.forEach(function(p) {
            h += p.href
                ? '<td><a href="' + ugfEscapeHtml(p.href) + '">' + npPagerImg("nav_page.gif", 16) + p.n + "</a></td>"
                : '<td><span class="i">' + npPagerImg("nav_current.gif", 16) + p.n + "</span></td>";
        });
        h += nextHref
            ? '<td nowrap><a href="' + ugfEscapeHtml(nextHref) + '">' + npPagerImg("nav_next.gif", 100) + '<span class="b">Next</span></a></td>'
            : '<td>' + npPagerImg("nav_next.gif", 100, 44) + "</td>";
        return h + "</tr></table></div>";
    }
    // 2005 Google pager styles (numbers 13px under each image; current page bold dark red).
    function npPagerCss() {
        return ".np-pg{margin:26px 0 0 0;}" +
            ".np-pg td{font:13px arial,sans-serif;padding:0;}" +
            ".np-pg img{display:block;margin:0 auto;border:0;}" +
            ".np-pg .np-crop{display:block;overflow:hidden;height:26px;margin:0 auto;}" +
            ".np-pg .np-crop img{margin:0;}" +
            ".np-pg a{text-decoration:underline;}.np-pg .b{font-weight:bold;}" +
            ".np-pg .i{color:#a90a08;font-weight:bold;}";
    }
    // Switch a pager image to its Neocities copy if Google's fails: once per image,
    // so if both fail nothing is asked again. No timers; the browser caches as usual.
    function npPagerFallback(root) {
        var imgs = (root || document).querySelectorAll("img[data-np-fb]");
        for (var i = 0; i < imgs.length; i++) {
            (function(img) {
                function swap() {
                    if (img.getAttribute("data-np-fb-used")) return;   // already switched: stop
                    img.setAttribute("data-np-fb-used", "1");
                    img.src = img.getAttribute("data-np-fb");
                }
                img.addEventListener("error", swap);
                // failed before the listener was attached
                if (img.complete && !img.naturalWidth && img.getAttribute("src")) swap();
            })(imgs[i]);
        }
    }

    // Google Search Results
    // Origin of the page layout, CSS and footer: ORIGINAL (NaviPage), with colour, size and
    // spacing values taken from Gplex's 2005 CSS: bar #e5ecf9 / top border #36c / 24px
    // (32523-32552), titles #00c 16px/19px, snippets 13px/15px max 600px, URL line #008000,
    // Cached link #77c (34053-34090), tab margins (33113). Gplex's 2005 values come from an
    // October 2005 capture, which is the agreed visual reference.
    function runGoogleResults() {
        function setFaviconOnce() {
            document.querySelectorAll("link[rel*='icon']").forEach(function(el) { el.remove(); });
            var link = document.createElement("link");
            link.rel = "shortcut icon";
            link.type = "image/png";
            link.href = RETRO_ICON;
            document.head.appendChild(link);
        }

        var searchParams = new URLSearchParams(location.search);

        var pollInterval = null;

        var SNIPPET_SEL = "div.VwiC3b, [data-sncf], div[style*='line-clamp']";

        // Reads the organic results from a
        // Google results document (the live page, or the next page fetched
        // below) and counts every result it sets aside, and why.
        //  - Every linked <h3> in the results area is a candidate, in page
        //    order. Before, only h3.LC20lb was read when any existed; Google
        //    gives that class to ordinary results only, so its video, forum
        //    and article results (Reddit, YouTube, Medium...) were skipped.
        //  - A result's snippet and <cite> are read from the largest block
        //    around its title that holds no other title, so a block shared by
        //    several results never lends one result another's text.
        //  - Duplicates are the same link only; results from the same site
        //    are all kept.
        function textOf(el) {
            return el ? String(el.innerText || el.textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") : "";
        }
        function resultBox(h3, area) {
            var el = h3, best = null;
            for (var i = 0; i < 12; i++) {
                el = el.parentElement;
                if (!el || el === area) break;
                if (el.querySelectorAll("h3").length !== 1) break;
                best = el;
            }
            return best;
        }
        function npExtractWeb(doc) {
            var d = { titles: 0, noLink: 0, ad: 0, badLink: 0, module: 0, dup: 0, noTitle: 0 };
            var out = { results: [], d: d };
            var area = doc.querySelector("#search") || doc.querySelector("#rso") || doc.querySelector("#center_col") || doc.body;
            if (!area) return out;
            var list = area.querySelectorAll("h3"), seen = {};
            for (var i = 0; i < list.length; i++) {
                var h3 = list[i];
                d.titles++;
                var link = h3.closest("a");
                if (!link) { d.noLink++; continue; }            // headings inside modules (AI Overview...)
                if (h3.closest("#tads, #tadsb, #bottomads, [data-text-ad]")) { d.ad++; continue; }
                var href = ugfBasicHref(link);
                if (!href) { d.badLink++; continue; }           // links that are not results
                if (npIsNonOrganic(h3)) { d.module++; continue; }
                if (seen[href]) { d.dup++; continue; }
                var title = textOf(h3);
                if (!title) { d.noTitle++; continue; }
                seen[href] = 1;
                var box = resultBox(h3, area);
                var sn = box ? box.querySelector(SNIPPET_SEL) : null;
                out.results.push({
                    href: href,
                    cite: npCiteUrl(box || link),
                    title: title,
                    snippet: npStripDatePrefix(sn ? npSnippetText(sn) : "")
                });
            }
            return out;
        }
        function npHasNext(doc) {
            if (doc.querySelector('#pnnext, a[aria-label="Next page"]')) return true;
            var navs = doc.querySelectorAll('[role="navigation"] a');
            for (var i = 0; i < navs.length; i++) if (textOf(navs[i]) === "Next") return true;
            return false;
        }

        // Google now often puts 8 or 9
        // organic results on a page. A 2005 page held 10, so a short page is
        // completed from Google's next page: one request, made only then,
        // never two at once, and given up after 8 s (the page is then shown
        // with what it has). The results used are not shown again: the Next
        // link carries where the following page starts (start = Google's
        // page, np_k = results of it already shown, np_n = number of the
        // first result shown).
        function fetchGooglePage(href, then) {
            var done = false, xhr = new XMLHttpRequest();
            function finish(v) { if (done) return; done = true; try { clearTimeout(timer); } catch (e) {} then(v); }
            var timer = setTimeout(function() { try { xhr.abort(); } catch (e) {} finish(null); }, 8000);
            try {
                xhr.open("GET", href, true);
                xhr.onload = function() {
                    if (xhr.status !== 200) { finish(null); return; }
                    var doc = null;
                    try { doc = new DOMParser().parseFromString(xhr.responseText, "text/html"); } catch (e) {}
                    if (!doc || !doc.body) { finish(null); return; }
                    var ex = npExtractWeb(doc);
                    ex.hasNext = npHasNext(doc);
                    doc = null;
                    finish(ex);
                };
                xhr.onerror = function() { finish(null); };
                xhr.send();
            } catch (e) { finish(null); }
        }

        // Returns true once results were found (the page is then written,
        // at once or after the next page has been read).
        function scrapeAndRender() {
            var query = searchParams.get("q") || "";

            // Scrape result stats
            var statsNode = document.querySelector("#result-stats");
            var statsText = statsNode ? statsNode.textContent : "";

            var terms = ugfGetSearchTerms(query);

            // Read all organic results NOW, before the document is replaced
            var ex = npExtractWeb(document);
            log("titles " + ex.d.titles + ", organic " + ex.results.length, JSON.stringify(ex.d));

            // Nothing usable yet: keep Google's own page and let the poll try again,
            // rather than replacing it with an empty retro page.
            if (!ex.results.length) return false;

            if (pollInterval !== null) {
                clearInterval(pollInterval);
                pollInterval = null;
            }

            var hasNext = npHasNext(document);
            var spell = npReadSpelling();

            // Where this page starts (see fetchGooglePage)
            var gStart = parseInt(searchParams.get("start"), 10) || 0;
            if (gStart < 0) gStart = 0;
            var skipK = parseInt(searchParams.get("np_k"), 10) || 0;
            if (skipK < 0) skipK = 0;
            var firstN = parseInt(searchParams.get("np_n"), 10) || (gStart + 1);
            var currentPage = Math.floor((firstN - 1) / 10) + 1;
            var q = encodeURIComponent(query);

            // Page links keep a short whitelist of stable settings; Google's per-visit
            // tokens (sca_esv, sxsrf, ei, sstk, ved, sa) are dropped.
            var KEEP = { q: 1, hl: 1, gl: 1, lr: 1, cr: 1, safe: 1, filter: 1, nfpr: 1, tbs: 1, np_diag: 1 };
            function pageHref(s, k, n) {
                var out = [];
                searchParams.forEach(function(v, key) {
                    if (KEEP.hasOwnProperty(key) || key.indexOf("as_") === 0) {
                        out.push(encodeURIComponent(key) + "=" + encodeURIComponent(v));
                    }
                });
                if (s > 0) out.push("start=" + s);
                if (k > 0) out.push("np_k=" + k);
                if (n && n !== s + 1) out.push("np_n=" + n);
                return "/search?" + out.join("&");
            }

            var diag = ex.d;
            diag.organic = ex.results.length;
            diag.shownBefore = Math.min(skipK, ex.results.length);
            var results = ex.results.slice(skipK);
            var next = null;                       // where the following page starts
            if (results.length > 10) next = { s: gStart, k: skipK + 10 };
            else if (hasNext) next = { s: gStart + 10, k: 0 };
            results = results.slice(0, 10);
            diag.fromNext = 0;
            diag.nextPage = "not needed";
            ex = null;

            function render() {
                diag.renderer = results.length;

                // Pages already worked out in this tab keep their exact start;
                // others start at Google's page of the same number.
                var known = {};
                try { known = JSON.parse(sessionStorage.getItem("NaviPage_WebPages") || "{}"); } catch (e) {}
                if (known.q !== query) known = { q: query, p: {} };
                known.p[currentPage] = [gStart, skipK, firstN];
                if (next) known.p[currentPage + 1] = [next.s, next.k, firstN + results.length];
                try { sessionStorage.setItem("NaviPage_WebPages", JSON.stringify(known)); } catch (e) {}
                function pageLink(n) {
                    var c = known.p[n];
                    return c ? pageHref(c[0], c[1], c[2]) : pageHref((n - 1) * 10, 0, (n - 1) * 10 + 1);
                }

                // Pager: ten page numbers around this one, as in 2005, while
                // there are more results; no numbers past the last page.
                var nums = [];
                if (next || currentPage > 1) {
                    var lo = Math.max(1, currentPage - 5);
                    var hi = next ? lo + 9 : currentPage;
                    for (var ni = lo; ni <= hi; ni++) nums.push(ni);
                }

                var pagerHTML = "";
                if (nums.length) {
                    pagerHTML = npPagerHTML(
                        nums.map(function(n) { return { n: n, href: n === currentPage ? "" : pageLink(n) }; }),
                        currentPage > 1 ? pageLink(currentPage - 1) : "",
                        next ? pageLink(currentPage + 1) : "");
                }

            var resultsHTML = "";
            results.forEach(function(r) {
                resultsHTML +=
                    '<div class="g">' +
                    '<a class="l" href="' + ugfEscapeHtml(r.href) + '">' + ugfBoldTerms(r.title, terms) + "</a>" +
                    (r.snippet ? '<div class="s">' + ugfBoldTerms(r.snippet, terms) + "</div>" : "") +
                    npUrlLine(r.href, r.cite) +
                    "</div>";
            });

            var spellHTML = "";
            if (spell) {
                spellHTML = '<div class="sp">';
                if (spell.dym) {
                    spellHTML += '<span class="dym">Did you mean:</span> <a href="' + ugfEscapeHtml(spell.href) + '"><b><i>' + ugfEscapeHtml(spell.fixed) + "</i></b></a>";
                } else {
                    spellHTML += 'Showing results for <a href="' + ugfEscapeHtml(spell.href) + '"><b><i>' + ugfEscapeHtml(spell.fixed) + "</i></b></a>";
                    if (spell.instead) {
                        spellHTML += '<br>Search instead for <a href="' + ugfEscapeHtml(spell.insteadHref) + '">' + ugfEscapeHtml(spell.instead) + "</a>";
                    }
                }
                spellHTML += "</div>";
            }

            // Tabs keep the 2005 labels and point at services that still exist.
            var tabs = [
                ["Images",  "/search?udm=2&q=" + q],
                ["Groups",  "https://groups.google.com/groups?q=" + q],
                ["News",    "/search?tbm=nws&q=" + q],
                ["Froogle", "/search?udm=28&q=" + q],
                ["Local",   "https://www.google.com/local?hl=en&q=" + q]
            ];
            var navHTML = "<b>Web</b>";
            tabs.forEach(function(t) {
                navHTML += '<a href="' + ugfEscapeHtml(t[1]) + '">' + t[0] + "</a>";
            });
            navHTML += '<a href="https://about.google/products/"><b>more &raquo;</b></a>';

            var safeQ = ugfEscapeHtml(query);
            var first = firstN;
            var last = firstN + results.length - 1;

            var pageHTML =
                "<!DOCTYPE html><html><head>" +
                "<meta http-equiv=\"content-type\" content=\"text/html; charset=UTF-8\">" +
                "<title>" + safeQ + " - Google Search</title>" +
                "<style>" +
                "body{margin:0;background:#fff;color:#000;font:13px arial,sans-serif;}" +
                "td,div,span,input{font-family:arial,sans-serif;}" +
                "a:link{color:#00c;}a:visited{color:#551a8b;}a:active{color:#f00;}" +
                "form{margin:0;}" +
                "#top{margin:4px 8px 0 8px;}" +
                ".nav{font-size:13px;white-space:nowrap;padding:6px 0 3px 0;}" +
                ".nav a{margin:0 7px;}.nav>b{margin:0 7px 0 0;}" +
                "#top input{font-size:13px;}" +
                ".adv{font-size:11px;line-height:13px;padding-left:10px;white-space:nowrap;}" +
                "#bar{width:100%;border-top:1px solid #36c;background:#e5ecf9;height:24px;margin-top:2px;}" +
                "#bar td{padding:0 4px;}" +
                ".w{font-size:16px;font-weight:bold;}.rl{font-size:13px;text-align:right;white-space:nowrap;}" +
                "#res{padding:10px 8px 0 8px;}" +
                ".sp{margin:0 0 12px 0;}.dym{color:#c00;}" +
                ".g{margin:0 0 14px 0;}" +
                "a.l:link,a.l:visited{font-size:16px;line-height:19px;}" +
                ".s{font-size:13px;line-height:15px;max-width:600px;}" +
                ".u{font-size:13px;line-height:15px;color:#008000;}.u .a{color:#008000;}" +
                "a.fl:link,a.fl:visited{color:#77c;}" +
                npPagerCss() +
                "#bot{text-align:center;margin:14px 0 0 0;}" +
                ".lk{text-align:center;font-size:13px;margin:10px 0 0 0;}" +
                ".ft{text-align:center;font-size:13px;margin:22px 0 0 0;}" +
                ".cp{text-align:center;font-size:11px;margin:12px 0 14px 0;}" +
                "</style></head><body>" +

                '<div id="top"><table border="0" cellpadding="0" cellspacing="0"><tr valign="top">' +
                '<td><a href="https://www.google.com/"><img src="' + GOOGLE_LOGO + '" alt="Go to Google Home" width="150" height="55" border="0"></a></td>' +
                '<td style="padding-left:8px;"><div class="nav">' + navHTML + "</div>" +
                '<form action="/search" method="get"><table border="0" cellpadding="0" cellspacing="0"><tr valign="middle">' +
                '<td><input type="text" name="q" size="31" maxlength="256" value="' + safeQ + '"> <input type="submit" name="btnG" value="Search"></td>' +
                '<td class="adv"><a href="https://www.google.com/advanced_search?q=' + q + '">Advanced Search</a><br>' +
                '<a href="https://www.google.com/preferences?hl=en">Preferences</a></td>' +
                "</tr></table></form></td></tr></table></div>" +

                '<table id="bar" border="0" cellpadding="0" cellspacing="0"><tr>' +
                '<td class="w">Web</td><td class="rl">' + npResultsLine(statsText, first, last, query) + "</td></tr></table>" +

                '<div id="res">' + spellHTML + resultsHTML + pagerHTML + "</div>" +

                '<div id="bot"><form action="/search" method="get">' +
                '<input type="text" name="q" size="31" maxlength="256" value="' + safeQ + '"> <input type="submit" name="btnG" value="Search"></form></div>' +
                '<div class="lk"><a href="https://translate.google.com/">Language Tools</a> | ' +
                '<a href="https://support.google.com/websearch/">Search Tips</a></div>' +
                '<div class="ft"><a href="https://www.google.com/">Google Home</a> - ' +
                '<a href="https://www.google.com/ads/">Advertising Programs</a> - ' +
                '<a href="https://www.google.com/services/">Business Solutions</a> - ' +
                '<a href="https://www.google.com/about.html">About Google</a></div>' +
                '<div class="cp">&copy;2005 Google</div>' +
                "</body></html>";

            // Null out large variables before document.open
            results = null;
            resultsHTML = null;

            writeDocument(pageHTML);
            npShow();
            npPagerFallback(document);

            pageHTML = null;

            setFaviconOnce();
            npWatchLocalLinks(document);
            npShowDiag(diag);
            }   // render

            // A short page is completed from Google's next page (see
            // fetchGooglePage); otherwise the page is written at once.
            if (results.length < 10 && hasNext) {
                diag.nextPage = "requested";
                fetchGooglePage(pageHref(gStart + 10, 0, 0), function(more) {
                    if (!more) { diag.nextPage = "failed or timed out"; render(); return; }
                    diag.nextPage = "read: " + more.results.length + " organic";
                    var have = {};
                    results.forEach(function(r) { have[r.href] = 1; have[r.title + "|" + r.cite] = 1; });
                    var add = [], used = 0;
                    for (var i = 0; i < more.results.length && results.length + add.length < 10; i++) {
                        var r = more.results[i];
                        used = i + 1;
                        if (have[r.href] || (r.cite && have[r.title + "|" + r.cite])) continue;
                        add.push(r);
                    }
                    results = results.concat(add);
                    diag.fromNext = add.length;
                    if (used < more.results.length) next = { s: gStart + 10, k: used };
                    else next = more.hasNext ? { s: gStart + 20, k: 0 } : null;
                    more = null;
                    render();
                });
            } else {
                render();
            }
            return true;
        }

        // With np_diag=1 in the address, the
        // counts of the last page read are listed under the 2005 page (the
        // same counts always go to the console as "[NaviPage]").
        function npShowDiag(d) {
            var shown = document.querySelectorAll("#res .g").length;
            log("web results:", JSON.stringify(d), "displayed " + shown);
            if (searchParams.get("np_diag") !== "1") return;
            var rows = [
                ["Titles (h3) in Google's results area", d.titles],
                ["Set aside: no link (module headings)", d.noLink],
                ["Set aside: sponsored", d.ad],
                ["Set aside: link is not a result", d.badLink],
                ["Set aside: special module (People also ask...)", d.module],
                ["Set aside: same link twice", d.dup],
                ["Set aside: empty title", d.noTitle],
                ["Organic results recognised on this Google page", d.organic],
                ["Of these, shown on the previous NaviPage page", d.shownBefore],
                ["Google's next page", d.nextPage],
                ["Taken from Google's next page", d.fromNext],
                ["Passed to the 2005 page", d.renderer],
                ["Displayed", shown]
            ];
            var box = document.createElement("div");
            box.id = "np-diag";
            box.style.cssText = "margin:10px auto;width:520px;font:11px arial,sans-serif;color:#555;border:1px solid #ccc;padding:4px 8px;";
            var tbl = document.createElement("table");
            tbl.style.cssText = "font-size:11px;width:100%;";
            rows.forEach(function(r) {
                var tr = tbl.insertRow(-1);
                tr.insertCell(-1).appendChild(document.createTextNode(r[0]));
                var c = tr.insertCell(-1);
                c.style.textAlign = "right";
                c.appendChild(document.createTextNode(String(r[1])));
            });
            box.appendChild(document.createTextNode("NaviPage diagnostics (np_diag=1)"));
            box.appendChild(tbl);
            document.body.appendChild(box);
        }

        // When Google's page cannot be
        // read, a plain 2005-style notice is written instead of revealing
        // Google's modern page (which the early guard keeps hidden).
        function writeNotice(why) {
            var query = searchParams.get("q") || "";
            var safeQ = ugfEscapeHtml(query);
            writeDocument("<!DOCTYPE html><html><head><meta http-equiv=\"content-type\" content=\"text/html; charset=UTF-8\">" +
                "<title>" + safeQ + " - Google Search</title>" +
                "<style>body{margin:8px;background:#fff;color:#000;font:13px arial,sans-serif;}a:link{color:#00c;}" +
                "#bar{width:100%;border-top:1px solid #36c;background:#e5ecf9;height:24px;margin-top:6px;}" +
                ".w{font-size:16px;font-weight:bold;padding:0 4px;}p{margin:14px 4px;}</style></head><body>" +
                "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\"><tr valign=\"middle\">" +
                "<td><a href=\"https://www.google.com/\"><img src=\"" + GOOGLE_LOGO + "\" alt=\"Go to Google Home\" width=\"150\" height=\"55\" border=\"0\"></a></td>" +
                "<td style=\"padding-left:8px;\"><form action=\"/search\" method=\"get\"><input type=\"text\" name=\"q\" size=\"31\" maxlength=\"256\" value=\"" + safeQ + "\"> " +
                "<input type=\"submit\" name=\"btnG\" value=\"Search\"></form></td></tr></table>" +
                "<table id=\"bar\" border=\"0\" cellpadding=\"0\" cellspacing=\"0\"><tr><td class=\"w\">Web</td></tr></table>" +
                "<p>NaviPage could not read Google's results for <b>" + safeQ + "</b> (" + ugfEscapeHtml(why) + ").</p>" +
                "<p><a href=\"" + ugfEscapeHtml(location.href) + "\">Try again</a></p>" +
                "<p style=\"font-size:11px;text-align:center;margin-top:30px;\">&copy;2005 Google</p></body></html>");
            npShow();
            setFaviconOnce();
        }

        // Poll until results exist. Google's busier pages (a local business
        // panel with photos and a map, for example) can take well over 10 s
        // to build in MyPal, so the limit is 30 s; a reading error is kept for
        // the route log (Maps #np-diag) instead of being thrown every 250 ms.
        var pollCount = 0, lastError = "";
        pollInterval = setInterval(function() {
            pollCount++;
            try {
                if (document.querySelector("#search, #rso, #center_col") && scrapeAndRender()) {
                    return;
                }
            } catch (e) {
                lastError = (e && e.message) || String(e);
            }
            if (pollCount > 120) {
                // 120 * 250ms = 30 seconds, give up
                clearInterval(pollInterval);
                pollInterval = null;
                var nTitles = document.querySelectorAll("h3.LC20lb").length;
                var nAny = document.querySelectorAll("#search a h3, #rso a h3").length;
                var why = (document.querySelector("#search, #rso, #center_col") ? "" : "no results area; ") +
                    nTitles + " LC20lb titles, " + nAny + " linked titles" + (lastError ? "; error: " + lastError : "");
                log("gave up after 30s on", location.href, why);
                npRouteLog("Web results: gave up after 30 s for \"" + (searchParams.get("q") || "") + "\" (" + why + ")");
                writeNotice("no results found on Google's page after 30 seconds");
            }
        }, 250);
    }

    // Related pages
    // Uses the web-results helpers above (ugfBasicHref, ugfGetSearchTerms, ugfBoldTerms, npStripDatePrefix,
    // npUrlLine, npIsNonOrganic) and the same 2005 page and CSS as runGoogleResults. Reached from Local results'
    // "more related pages »" link, which adds np_rel=1 plus the business name (np_name) and town (np_town).
    // Waiting for Google's own results page to build and reading it off the screen failed in MyPal for business
    // searches (Google's heavy local business page): 30 s of white page, then a notice. So instead:
    //   - the 2005 results page is written at once, with "Searching..." in the
    //     results area, and Google's page is stopped;
    //   - Google's results HTML is fetched once and read without running it
    //     (DOMParser); only if it can't be read is Google's page opened in a
    //     hidden frame and read as it builds;
    //   - each query gets REL_TIMEOUT_MS (9 s); then a short message with Try
    //     again appears in the results area, and nothing else is tried;
    //   - broader queries are tried in turn, only when Google's page was read and
    //     really had no results: name + town + state, then name + town, then the
    //     name alone. A page that couldn't be read is never taken as "no results";
    //   - an answer for an older run (before Try again) is dropped.
    function runRelatedResults() {
        var REL_TIMEOUT_MS = 9000;     // per query, request and frame together
        var FRAME_CHECK_MS = 500;      // how often the fallback frame is read
        var SNIPPET_SEL = "div.VwiC3b, [data-sncf], div[style*='line-clamp']";
        var sp = new URLSearchParams(location.search);
        var query = (sp.get("q") || "").replace(/^\s+|\s+$/g, "");
        var queries = [query];
        function addQuery(x) {
            x = String(x || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
            if (x && queries.indexOf(x) === -1) queries.push(x);
        }
        var bizName = sp.get("np_name") || "", bizTown = sp.get("np_town") || "";
        if (bizName) {
            if (bizTown) addQuery(bizName + " " + bizTown);
            addQuery(bizName);
        }
        var runId = 0, frame = null, frameTimer = null;
        var safeQ = ugfEscapeHtml(query), q = encodeURIComponent(query);

        // ---- the page, written at once
        var tabs = [
            ["Images",  "/search?udm=2&q=" + q],
            ["Groups",  "https://groups.google.com/groups?q=" + q],
            ["News",    "/search?tbm=nws&q=" + q],
            ["Froogle", "/search?udm=28&q=" + q],
            ["Local",   "https://www.google.com/local?hl=en&q=" + q]
        ];
        var navHTML = "<b>Web</b>";
        for (var ti = 0; ti < tabs.length; ti++) navHTML += '<a href="' + ugfEscapeHtml(tabs[ti][1]) + '">' + tabs[ti][0] + "</a>";
        navHTML += '<a href="https://about.google/products/"><b>more &raquo;</b></a>';
        var pageHTML =
            "<!DOCTYPE html><html><head>" +
            "<meta http-equiv=\"content-type\" content=\"text/html; charset=UTF-8\">" +
            "<title>" + safeQ + " - Google Search</title>" +
            "<style>" +
            "body{margin:0;background:#fff;color:#000;font:13px arial,sans-serif;}" +
            "td,div,span,input{font-family:arial,sans-serif;}" +
            "a:link{color:#00c;}a:visited{color:#551a8b;}a:active{color:#f00;}" +
            "form{margin:0;}" +
            "#top{margin:4px 8px 0 8px;}" +
            ".nav{font-size:13px;white-space:nowrap;padding:6px 0 3px 0;}" +
            ".nav a{margin:0 7px;}.nav>b{margin:0 7px 0 0;}" +
            "#top input{font-size:13px;}" +
            ".adv{font-size:11px;line-height:13px;padding-left:10px;white-space:nowrap;}" +
            "#bar{width:100%;border-top:1px solid #36c;background:#e5ecf9;height:24px;margin-top:2px;}" +
            "#bar td{padding:0 4px;}" +
            ".w{font-size:16px;font-weight:bold;}.rl{font-size:13px;text-align:right;white-space:nowrap;}" +
            "#res{padding:10px 8px 0 8px;}" +
            ".sp{margin:0 0 12px 0;}.dym{color:#c00;}" +
            ".g{margin:0 0 14px 0;}" +
            "a.l:link,a.l:visited{font-size:16px;line-height:19px;}" +
            ".s{font-size:13px;line-height:15px;max-width:600px;}" +
            ".u{font-size:13px;line-height:15px;color:#008000;}.u .a{color:#008000;}" +
            "a.fl:link,a.fl:visited{color:#77c;}" +
            "#np-rel-wait{color:#666;}" +
            "#bot{text-align:center;margin:14px 0 0 0;}" +
            ".lk{text-align:center;font-size:13px;margin:10px 0 0 0;}" +
            ".ft{text-align:center;font-size:13px;margin:22px 0 0 0;}" +
            ".cp{text-align:center;font-size:11px;margin:12px 0 14px 0;}" +
            "</style></head><body>" +
            '<div id="top"><table border="0" cellpadding="0" cellspacing="0"><tr valign="top">' +
            '<td><a href="https://www.google.com/"><img src="' + GOOGLE_LOGO + '" alt="Go to Google Home" width="150" height="55" border="0"></a></td>' +
            '<td style="padding-left:8px;"><div class="nav">' + navHTML + "</div>" +
            '<form action="/search" method="get"><table border="0" cellpadding="0" cellspacing="0"><tr valign="middle">' +
            '<td><input type="text" name="q" size="31" maxlength="256" value="' + safeQ + '"> <input type="submit" name="btnG" value="Search"></td>' +
            '<td class="adv"><a href="https://www.google.com/advanced_search?q=' + q + '">Advanced Search</a><br>' +
            '<a href="https://www.google.com/preferences?hl=en">Preferences</a></td>' +
            "</tr></table></form></td></tr></table></div>" +
            '<table id="bar" border="0" cellpadding="0" cellspacing="0"><tr>' +
            '<td class="w">Web</td><td class="rl" id="np-rel-line"></td></tr></table>' +
            '<div id="res"><div id="np-rel-note"></div><div id="np-rel-list"></div></div>' +
            '<div id="bot"><form action="/search" method="get">' +
            '<input type="text" name="q" size="31" maxlength="256" value="' + safeQ + '"> <input type="submit" name="btnG" value="Search"></form></div>' +
            '<div class="lk"><a href="https://translate.google.com/">Language Tools</a> | ' +
            '<a href="https://support.google.com/websearch/">Search Tips</a></div>' +
            '<div class="ft"><a href="https://www.google.com/">Google Home</a> - ' +
            '<a href="https://www.google.com/ads/">Advertising Programs</a> - ' +
            '<a href="https://www.google.com/services/">Business Solutions</a> - ' +
            '<a href="https://www.google.com/about.html">About Google</a></div>' +
            '<div class="cp">&copy;2005 Google</div>' +
            "</body></html>";
        npEarlyPage(pageHTML, function() {
        pageHTML = null;
        document.title = query + " - Google Search";
        (function() {
            var old = document.querySelectorAll("link[rel*='icon']");
            for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
            var link = document.createElement("link");
            link.rel = "shortcut icon"; link.type = "image/png"; link.href = RETRO_ICON;
            (document.head || document.documentElement).appendChild(link);
        })();
        npWatchLocalLinks(document);
        run();
        });

        function $(id) { return document.getElementById(id); }
        function setList(h) { setInner($("np-rel-list"), h); }
        function setNote(h) { setInner($("np-rel-note"), h); }

        // ---- reading a Google results document (parsed or live)
        function wrapperOf(h3) {
            var w = h3.closest("div.MjjYud");
            if (w) return w;
            var el = h3.parentElement;
            for (var i = 0; el && i < 8; i++, el = el.parentElement) {
                if (el.querySelectorAll("h3").length === 1 && el.querySelector(SNIPPET_SEL)) return el;
            }
            return null;
        }
        function textIn(el) { return String((el && (el.innerText || el.textContent)) || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, ""); }
        function readDoc(doc) {
            var out = { results: [], empty: false };
            if (!doc || !doc.body) return out;
            var titles = doc.querySelectorAll("h3.LC20lb");
            if (!titles.length) titles = doc.querySelectorAll("#search a h3, #rso a h3");
            if (!titles.length) titles = doc.querySelectorAll("a h3");
            var seen = {};
            for (var i = 0; i < titles.length && out.results.length < 10; i++) {
                var h3 = titles[i], link = h3.closest("a");
                if (!link) continue;
                var href = ugfBasicHref(link);
                if (!href || seen[href] || npIsNonOrganic(h3)) continue;
                seen[href] = 1;
                var w = wrapperOf(h3), sn = w ? w.querySelector(SNIPPET_SEL) : null;
                var title = textIn(h3);
                if (title) out.results.push({ href: href, cite: npCiteUrl(w || link), title: title, snippet: npStripDatePrefix(sn ? npSnippetText(sn) : "") });
            }
            if (!out.results.length) {
                var box = doc.querySelector("#topstuff, #res, #search, #center_col") || doc.body;
                out.empty = /did not match any documents|No results found for|did not match any results/i.test(textIn(box).slice(0, 4000));
            }
            return out;
        }

        // ---- one query: request first, then the frame; done(state, results, why)
        // state: "ok" (results), "empty" (read, genuinely none), "fail" (not read)
        function dropFrame() {
            if (frameTimer) { clearInterval(frameTimer); frameTimer = null; }
            if (frame) {
                try { frame.src = "about:blank"; } catch (e) {}
                if (frame.parentNode) frame.parentNode.removeChild(frame);
                frame = null;
            }
        }
        function searchOnce(words, done) {
            var over = false, x = null;
            var url = "/search?q=" + encodeURIComponent(words) + "&hl=en";
            function end(state, results, why) {
                if (over) return;
                over = true;
                clearTimeout(timer);
                try { if (x) x.abort(); } catch (e) {}
                x = null;
                dropFrame();
                done(state, results || [], why || "");
            }
            var timer = setTimeout(function() {
                end("fail", null, (frame ? "Google's page could not be read" : "no answer from Google") +
                    " within " + Math.round(REL_TIMEOUT_MS / 1000) + " seconds");
            }, REL_TIMEOUT_MS);
            function useFrame() {
                if (over) return;
                frame = document.createElement("iframe");
                frame.style.cssText = "position:absolute;left:-12000px;top:0;width:1024px;height:768px;border:0;";
                frame.src = url;
                document.body.appendChild(frame);
                frameTimer = setInterval(function() {
                    var d = null;
                    try { d = frame && frame.contentDocument; } catch (e) { d = null; }
                    if (!d || !d.body) return;
                    var r = readDoc(d);
                    if (r.results.length) end("ok", r.results);
                    else if (r.empty) end("empty");
                }, FRAME_CHECK_MS);
            }
            try {
                x = new XMLHttpRequest();
                x.open("GET", url, true);
                x.onload = function() {
                    if (over) return;
                    if (x.status === 429) { end("fail", null, "Google asked to confirm that a person is searching"); return; }
                    if (x.status < 200 || x.status >= 300) { end("fail", null, "HTTP " + x.status); return; }
                    if (/\/sorry\//.test(x.responseURL || "")) { end("fail", null, "Google asked to confirm that a person is searching"); return; }
                    var r = { results: [], empty: false };
                    try { r = readDoc(new DOMParser().parseFromString(x.responseText, "text/html")); } catch (e) {}
                    x = null;
                    if (r.results.length) end("ok", r.results);
                    else if (r.empty) end("empty");
                    else useFrame();            // the page needs its own scripts to show results
                };
                x.onerror = function() { end("fail", null, "network error"); };
                x.send();
            } catch (e) {
                end("fail", null, (e && e.message) || "request failed");
            }
        }

        // ---- showing the outcome (only the results area changes)
        function showResults(words, results, emptied) {
            var terms = ugfGetSearchTerms(words), h = "";
            for (var i = 0; i < results.length; i++) {
                var r = results[i];
                h += '<div class="g"><a class="l" href="' + ugfEscapeHtml(r.href) + '">' + ugfBoldTerms(r.title, terms) + "</a>" +
                    (r.snippet ? '<div class="s">' + ugfBoldTerms(r.snippet, terms) + "</div>" : "") + npUrlLine(r.href, r.cite) + "</div>";
            }
            setNote(emptied.length ? '<div class="sp">No results were found for <b>' + ugfEscapeHtml(emptied.join(" / ")) + "</b>. " +
                "Showing results for <b>" + ugfEscapeHtml(words) + "</b>:</div>" : "");
            setList(h);
            setInner($("np-rel-line"), "Results <b>1</b> - <b>" + results.length + "</b> for <b>" + ugfEscapeHtml(words) + "</b>.");
        }
        function showEmpty(emptied) {
            setNote("");
            setList('<div class="s">Your search - <b>' + ugfEscapeHtml(emptied[0]) + "</b> - did not match any documents." +
                (emptied.length > 1 ? "<br>Also searched for: " + ugfEscapeHtml(emptied.slice(1).join("; ")) + "." : "") + "</div>");
            setInner($("np-rel-line"), "");
        }
        function showFail(words, why) {
            setNote("");
            setList('<div class="s">NaviPage could not read Google\'s results for <b>' + ugfEscapeHtml(words) + "</b> (" +
                ugfEscapeHtml(why) + "). " + '<a href="#" id="np-rel-retry">Try again</a></div>');
            setInner($("np-rel-line"), "");
            var a = $("np-rel-retry");
            if (a) a.addEventListener("click", function(e) { e.preventDefault(); run(); });
        }

        function run() {
            var my = ++runId, i = 0, emptied = [];
            dropFrame();
            setNote("");
            setList('<div class="s" id="np-rel-wait">Searching&hellip;</div>');
            setInner($("np-rel-line"), "");
            function next() {
                var words = queries[i];
                searchOnce(words, function(state, results, why) {
                    if (my !== runId) return;                    // an older run's answer
                    if (state === "ok") {
                        npRouteLog("Related pages: " + results.length + " result(s) for \"" + words + "\"" + (emptied.length ? " (after " + emptied.length + " empty)" : ""));
                        showResults(words, results, emptied);
                    } else if (state === "empty") {
                        emptied.push(words);
                        i++;
                        if (i < queries.length) {
                            setList('<div class="s" id="np-rel-wait">No results for <b>' + ugfEscapeHtml(words) + "</b>. Searching for <b>" +
                                ugfEscapeHtml(queries[i]) + "</b>&hellip;</div>");
                            next();
                        } else {
                            npRouteLog("Related pages: no results for " + emptied.length + " search(es), from \"" + emptied[0] + "\"");
                            showEmpty(emptied);
                        }
                    } else {
                        npRouteLog("Related pages: could not read Google for \"" + words + "\" (" + why + ")");
                        showFail(words, why);
                    }
                });
            }
            next();
        }
    }

    // Images Search Results
    function runImagesResults() {
    var searchParams = new URLSearchParams(location.search);

        function forceRetroFavicon() {
            function applyFavicon() {
                var existing = document.querySelector("link[rel*='icon']");
                if (existing && existing.href.startsWith(RETRO_ICON)) return;
                document.querySelectorAll("link[rel*='icon']").forEach(function(el) { el.remove(); });
                var link = document.createElement("link");
                link.rel = "shortcut icon";
                link.type = "image/png";
                link.href = RETRO_ICON;
                document.head.appendChild(link);
            }
            applyFavicon();
            var obs2 = new MutationObserver(applyFavicon);
            obs2.observe(document.head, { childList: true, subtree: true });
        }

        function waitForImages(callback) {
            // If already present, fire immediately
            if (document.querySelectorAll("div[data-lpage]").length > 0) {
                callback();
                return;
            }
            // Otherwise watch for div[data-lpage] elements to appear
            var obs = new MutationObserver(function() {
                if (document.querySelectorAll("div[data-lpage]").length > 0) {
                    obs.disconnect();
                    callback();
                }
            });
            obs.observe(document.body, { childList: true, subtree: true });
        }

        waitForImages(function() {

            var query = searchParams.get("q") || "";
            var currentStart = parseInt(searchParams.get("start")) || 0;
            var currentPage = Math.floor(currentStart / 20) + 1;

            // Grab image results before rewriting
            var imageResults = Array.from(document.querySelectorAll("div[data-lpage]"));

            var statsNode = document.querySelector("#result-stats");
            var resultCountText = statsNode ? statsNode.innerText : "";

            writeDocument(`
            <html>
            <head>
                <title>Google Image Search</title>
                <style>
                    body {
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13px;
                        margin: 0;
                        background: #fff;
                        color: #000;
                    }
                    a { color: #0000cc; text-decoration: none; }
                    a:visited { color: #551a8b; }
                    a:hover { text-decoration: underline; }

                    /* ---- TOP BAR ---- */
                    #topbar {
                        padding: 6px 10px;
                        border-bottom: 1px solid #ccc;
                        display: flex;
                        align-items: center;
                        gap: 16px;
                    }
                    #topbar-logo {
                        display: flex;
                        flex-direction: column;
                        align-items: flex-start;
                        line-height: 1;
                    }
                    #topbar-logo span {
                        font-size: 13px;
                        color: #0000cc;
                        font-weight: bold;
                        margin-top: 2px;
                        margin-left: 2px;
                    }
                    #topbar-right {
                        display: flex;
                        flex-direction: column;
                        gap: 4px;
                    }
                    #topbar-tabs {
                        font-size: 13px;
                    }
                    #topbar-tabs a {
                        margin-right: 14px;
                        color: #0000cc;
                    }
                    #topbar-tabs .active {
                        font-weight: bold;
                        color: #000;
                        text-decoration: underline;
                    }
                    #topbar-search {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                    }
                    #topbar-search input[type="text"] {
                        width: 280px;
                        font-size: 13px;
                    }
                    #topbar-search input[type="submit"] {
                        font-size: 13px;
                    }
                    #topbar-links {
                        font-size: 12px;
                    }
                    #topbar-links a { margin-right: 10px; }
                    #safesearch {
                        font-size: 12px;
                        margin-top: 2px;
                    }

                    /* ---- RESULTS HEADER BAR ---- */
                    #results-header {
                        background: #e5ecf9;
                        border-top: 1px solid #aac;
                        border-bottom: 1px solid #aac;
                        padding: 5px 10px;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        font-size: 13px;
                    }
                    #results-header .left {
                        font-size: 15px;
                        font-weight: bold;
                    }
                    #results-header .right {
                        font-size: 12px;
                        text-align: right;
                    }
                    #results-header .right a { color: #0000cc; }
                    #results-header .right strong { font-weight: bold; }

                    /* ---- IMAGE GRID ---- */
                    #image-grid {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 30px 20px;
                        padding: 20px 30px;
                    }
                    .img-item {
                        text-align: center;
                        font-size: 12px;
                        line-height: 1.5;
                    }
                    .img-item a img {
                        border: 2px solid #0033cc;
                        padding: 2px;
                        background: white;
                        max-width: 150px;
                        max-height: 120px;
                    }
                    .img-item .img-filename {
                        font-weight: bold;
                    }
                    .img-item .img-dims {
                        color: #000;
                    }
                    .img-item .img-domain {
                        color: #008000;
                    }

                    /* ---- PAGINATION ---- */
                    #pagination {
                        text-align: center;
                        margin: 20px 0 10px 0;
                        font-size: 14px;
                    }
                    /* the pager itself: npPagerCss() */

                    /* ---- BOTTOM SEARCH BAR ---- */
                    #bottom-search {
                        background: #e5ecf9;
                        border-top: 1px solid #aac;
                        border-bottom: 1px solid #aac;
                        padding: 12px;
                        text-align: center;
                        margin-top: 10px;
                    }
                    #bottom-search input[type="text"] {
                        width: 280px;
                        font-size: 13px;
                    }
                    #bottom-search input[type="submit"] {
                        font-size: 13px;
                    }
                    #bottom-search-links {
                        margin-top: 6px;
                        font-size: 12px;
                    }
                    #bottom-search-links a { color: #0000cc; }

                    /* ---- FOOTER ---- */
                    #footer {
                        text-align: center;
                        padding: 16px;
                        font-size: 12px;
                        color: #000;
                    }
                    #footer a { color: #0000cc; margin: 0 4px; }
                </style>
            </head>
            <body>

            <!-- TOP BAR -->
            <div id="topbar">
                <div id="topbar-logo">
                    <a href="https://www.google.com/"><img id="np-images-results-logo" src="https://retrogooglemobile.neocities.org/Google%20Image%20Search_files/images_hp.gif" width="138" height="55" alt="Google Image Search" border="0"></a>
                </div>
                <div id="topbar-right">
                    <div id="topbar-tabs">
                        <a href="/webhp?hl=en&tab=iw">Web</a>
                        <span class="active">Images</span>
                        <a href="https://www.google.com/grphp">Groups</a>
                        <a href="/nwshp?hl=en&tab=in">News</a>
                        <a href="/frghp?hl=en&tab=if">Froogle</a>
                        <a href="/desktophere?hl=en&tab=id">Desktop</a>
                        <a href="/options/"><b>more »</b></a>
                    </div>
                    <div id="topbar-search">
                        <form action="/search" method="GET" style="display:inline;">
                            <input type="hidden" name="tbm" value="isch">
                            <input type="hidden" name="hl" value="en">
                            <input type="text" name="q" value="${query}">
                            <input type="submit" value="Search">
                        </form>
                        <div id="topbar-links">
                            <a href="/advanced_image_search?hl=en">Advanced Image Search</a>
                            &nbsp;&nbsp;
                            <a href="/preferences?hl=en">Preferences</a>
                        </div>
                    </div>
                    <div id="safesearch">
                        <a href="/search?tbm=isch&q=${encodeURIComponent(query)}&safe=active">SafeSearch is off</a>
                    </div>
                </div>
            </div>

            <!-- RESULTS HEADER -->
            <div id="results-header">
                <div class="left">Images</div>
                <div class="right">
                    ${resultCountText}<br>
                    Show: <strong>All sizes</strong> -
                    <a href="/search?tbm=isch&q=${encodeURIComponent(query)}&imgsz=large">Large</a> -
                    <a href="/search?tbm=isch&q=${encodeURIComponent(query)}&imgsz=medium">Medium</a> -
                    <a href="/search?tbm=isch&q=${encodeURIComponent(query)}&imgsz=small">Small</a>
                </div>
            </div>

            <!-- IMAGE GRID -->
            <div id="image-grid"></div>

            <!-- PAGINATION -->
            <div id="pagination"></div>

            <!-- BOTTOM SEARCH BAR -->
            <div id="bottom-search">
                <form action="/search" method="GET">
                    <input type="hidden" name="tbm" value="isch">
                    <input type="hidden" name="hl" value="en">
                    <input type="text" name="q" value="${query}" size="40">
                    <input type="submit" value="Search">
                </form>
                <div id="bottom-search-links">
                    <a href="/search?tbm=isch&q=${encodeURIComponent(query)}&swin=1">Search within results</a>
                    &nbsp;|&nbsp;
                    <a href="/help/faq_images.html">Image Search Help</a>
                </div>
            </div>

            <!-- FOOTER -->
            <div id="footer">
                <a href="https://www.google.com/">Google Home</a> -
                <a href="/ads/">Advertising Programs</a> -
                <a href="/services/">Business Solutions</a> -
                <a href="/intl/en/about.html">About Google</a>
                <br><br>
                <font size="-2">©2005 Google</font>
            </div>

            </body>
            </html>
            `);

            forceRetroFavicon();

            /* ---- POPULATE IMAGE GRID ---- */
            var grid = document.getElementById("image-grid");

            imageResults.forEach(function(container) {
                var img = container.querySelector("img");
                if (!img || !img.src) return;

                var destUrl = container.getAttribute("data-lpage") || "#";
                var altText = img.alt || "image";

                var fullPath = "";
                var filename = altText;

                try {
                    var u = new URL(destUrl);
                    var domain = u.hostname.replace(/^www\./, '');
                    var imgpath = u.pathname;
                    fullPath = domain + imgpath;
                    if (fullPath.length > 35) fullPath = domain + "/.../" + imgpath.split("/").pop();
                } catch(e) {}

                var item = document.createElement("div");
                item.className = "img-item";
                setInner(item, `
                    <a href="${destUrl}">
                        <img src="${img.src}" alt="${altText}">
                    </a>
                    <div>
                        <span class="img-filename">${filename}</span><br>
                        <span class="img-dims">Unknown size - ?k</span><br>
                        <span class="img-domain">${fullPath}</span>
                    </div>
                `);
                grid.appendChild(item);
            });

            /* ---- PAGINATION ---- */
            var pagination = document.getElementById("pagination");

            // Same pages and links as before (1-10, 20 images a page, Next); drawn
            // with Google's pager artwork (npPagerHTML). The 2005 artwork for a
            // page after the first is the arrow and G with "Previous" under it.
            var imgPages = [];
            for (var i = 1; i <= 10; i++) {
                imgPages.push({ n: i, href: i === currentPage ? "" :
                    "/search?tbm=isch&q=" + encodeURIComponent(query) + "&start=" + ((i - 1) * 20) });
            }
            setInner(pagination, "<style>" + npPagerCss() + "</style>" + npPagerHTML(imgPages,
                currentPage > 1 ? "/search?tbm=isch&q=" + encodeURIComponent(query) + "&start=" + Math.max(0, currentStart - 20) : "",
                "/search?tbm=isch&q=" + encodeURIComponent(query) + "&start=" + (currentStart + 20)));
            npPagerFallback(pagination);

        });
    }

    // News Search Results
    function runNewsResults() {
        var params = new URLSearchParams(location.search);
        var NEWS_LOGO  = "https://retrogooglemobile.neocities.org/Google%20News_files/news.gif";

        function forceRetroFavicon() {
            function applyFavicon() {
                document.querySelectorAll("link[rel*='icon']").forEach(function(el) { el.remove(); });
                var link = document.createElement("link");
                link.rel = "shortcut icon";
                link.type = "image/png";
                link.href = RETRO_ICON;
                document.head.appendChild(link);
            }
            applyFavicon();         // once: an observer here would see its own change and run again
        }

        // ---- Reading Google's news results (rewritten for 1.2)
        // Google renamed the classes the 1.0 reader looked for (a.WlydOe, .NUnG9d, ...): the containers were
        // still found, so the page was drawn, but no link inside them matched and the list came out empty.
        // Results are now found by what they are, not by class names: a link to a page outside Google that
        // holds a heading (or, in Google's basic HTML page, a heading-sized line), in Google's results area.
        // Source, time and snippet are the lines of that result's box, told apart by their form.
        function npNewsText(el) { return String(el ? (el.innerText || el.textContent || "") : "").replace(/[ \t\u00a0]+/g, " ").replace(/^\s+|\s+$/g, ""); }
        function npNewsEsc(t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
        var NP_NEWS_TIME = /^(\d+\s+(sec|secs|second|seconds|min|mins|minute|minutes|hour|hours|day|days|week|weeks|month|months|year|years)\s+ago|\d+\s*[mhdw]|yesterday|(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4})$/i;
        function npNewsHref(a) {
            var h = ugfBasicHref(a);
            if (!h) return "";
            if (npIsGoogleGoto(h)) return h;                            // Google's sealed redirect: still reaches the site
            var host = "";
            try { host = new URL(h).hostname; } catch (e) { return ""; }
            if (/(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleadservices\.com|doubleclick\.net|youtube\.com)$/i.test(host)) return "";
            return h;
        }
        function npNewsArea(doc) { return doc.querySelector("#rso") || doc.querySelector("#search") || doc.querySelector("#center_col") || doc.querySelector("#main") || null; }
        function npNewsAd(a) { return !!a.closest("#tads, #tadsb, #bottomads, [data-text-ad]"); }
        // The result's box: the largest ancestor (inside the results area) that holds no other result link.
        // Each link's address is worked out once per reading (kept on the link as _npNews) to keep this cheap.
        function npNewsBox(a, area) {
            var el = a, best = a, own = a._npNews;
            while (el.parentNode && el.parentNode !== area && el.parentNode.nodeType === 1) {
                var p = el.parentNode, links = p.getElementsByTagName("a"), other = false, k;
                for (k = 0; k < links.length && !other; k++) { var h = links[k]._npNews; if (h && h !== own) other = true; }
                if (other) break;
                best = p; el = p;
            }
            return best;
        }
        function npNewsExtract(doc) {
            var area = npNewsArea(doc), out = [], seen = {}, d = { links: 0, ads: 0 };
            if (!area) return { items: out, d: d, area: false };
            var all = area.getElementsByTagName("a"), i, j;
            for (i = 0; i < all.length; i++) all[i]._npNews = npNewsHref(all[i]).replace(/#.*$/, "");
            for (i = 0; i < all.length && out.length < 10; i++) {
                var a = all[i], href = a._npNews ? npNewsHref(a) : "";
                if (!href) continue;
                d.links++;
                if (npNewsAd(a)) { d.ads++; continue; }
                var key = href.replace(/#.*$/, "");
                if (seen[key]) continue;
                var box = npNewsBox(a, area);
                var head = a.querySelector('[role="heading"], h3, h4') || a.closest("h3, h4, [role='heading']") || box.querySelector('[role="heading"], h3, h4');
                var title = npNewsText(head);
                if (!title) {                                           // no heading: the link's first long line
                    var al = npNewsText(a).split(/\n+/);
                    for (j = 0; j < al.length && !title; j++) if (al[j].replace(/^\s+|\s+$/g, "").length >= 20) title = al[j].replace(/^\s+|\s+$/g, "");
                }
                title = title.replace(/\s*\n\s*/g, " ");
                if (!title || title.length < 12) continue;
                var lines = npNewsText(box).split(/\n+/), L = [];
                for (j = 0; j < lines.length; j++) { var t = lines[j].replace(/^\s+|\s+$/g, "").replace(/^[\u00b7\u2022|]\s*|\s*[\u00b7\u2022|]$/g, ""); if (t && L.indexOf(t) < 0) L.push(t); }
                var time = "", source = "", snippet = "", ti = -1;
                for (j = 0; j < L.length; j++) if (L[j] === title || L[j].indexOf(title) >= 0 || title.indexOf(L[j]) === 0 && L[j].length > 20) { ti = j; break; }
                for (j = 0; j < L.length && !time; j++) {
                    var parts = L[j].split(/\s+[\u00b7\u2022\-]\s+/), q;
                    for (q = 0; q < parts.length && !time; q++) { var pt = parts[q].replace(/^\s+|\s+$/g, ""); if (NP_NEWS_TIME.test(pt)) time = pt; }
                }
                for (j = 0; j < (ti < 0 ? L.length : ti) && !source; j++) {
                    var c = L[j].split(/\s+[\u00b7\u2022]\s+/)[0];
                    if (c.length >= 2 && c.length <= 60 && !NP_NEWS_TIME.test(c)) source = c;
                }
                if (!source && ti >= 0) for (j = ti + 1; j < L.length && !source; j++) {   // basic HTML pages put the source after the title
                    var c2 = L[j].split(/\s+[\u00b7\u2022]\s+/)[0];
                    if (c2.length >= 2 && c2.length <= 60 && !NP_NEWS_TIME.test(c2) && L[j].length < 80) source = c2;
                }
                for (j = 0; j < L.length; j++) {
                    var sn = L[j];
                    if (j === ti || sn.indexOf(title) >= 0 || sn.length < 40) continue;
                    if (source && sn.indexOf(source) === 0 && sn.length < source.length + 40) continue;
                    if (sn.length > snippet.length) snippet = sn;
                }
                if (time && snippet.indexOf(time) === 0) snippet = snippet.slice(time.length).replace(/^[\s\-\u00b7\u2022.]+/, "");
                if (source && snippet.indexOf(source) === 0) snippet = snippet.slice(source.length).replace(/^[\s\-\u00b7\u2022.]+/, "");
                var img = box.querySelector("img"), src = img ? (img.getAttribute("src") || "") : "";
                if (!/^(data:image\/(jpeg|png|gif|webp);base64,|https:\/\/)/.test(src) || src.length > 15000 || (img && img.getAttribute("width") && +img.getAttribute("width") < 30)) src = "";
                seen[key] = 1;
                out.push({ href: href, title: title, source: source, time: time, snippet: snippet, imgSrc: src });
            }
            return { items: out, d: d, area: true };
        }
        function npNewsNoResults(doc) {
            var t = npNewsText(doc.querySelector("#topstuff")) + " " + npNewsText(doc.querySelector("#botstuff")) + " " + npNewsText(npNewsArea(doc)).slice(0, 600);
            return /did not match any (news )?(results|documents|articles)|No results found for/i.test(t);
        }
        function npNewsHasNext(doc) {
            if (doc.querySelector('#pnnext, a[aria-label="Next page"]')) return true;
            var navs = doc.querySelectorAll('[role="navigation"] a, #foot a, footer a'), k;
            for (k = 0; k < navs.length; k++) if (/^(Next|Next\s*>|Next\s*\u203a|>)$/.test(npNewsText(navs[k]))) return true;
            return false;
        }

        // Waits for Google's results (they can arrive after DOMContentLoaded), at most 15 s. The page is always
        // drawn: with the results found, with Google's "no results", or with a note that none could be read.
        function waitForResults(callback) {
            var attempts = 0, last = -1, steady = 0, links = -1, ex = null;
            var interval = setInterval(function() {
                attempts++;
                var area = npNewsArea(document), nl = area ? area.getElementsByTagName("a").length : -1;
                if (nl !== links || !ex) { links = nl; ex = npNewsExtract(document); }   // read again only when the page changed
                var n = ex.items.length;
                steady = n > 0 && n === last ? steady + 1 : 0;
                last = n;
                if (n >= 10 || steady >= 2 || npNewsNoResults(document) || attempts >= 30) {
                    clearInterval(interval);
                    interval = null;
                    callback(ex);
                }
            }, 500);
        }

        waitForResults(function(ex) {
            var query = params.get("q") || "";
            var start = parseInt(params.get("start") || "0", 10) || 0;

            // Google's own count line, when it shows one (never made up)
            var statsNode = document.querySelector("#result-stats");
            var resultCountText = statsNode ? npNewsText(statsNode).replace(/\(.*?\)/, "").trim() : "";
            var results = ex.items, noneReported = npNewsNoResults(document);
            var hasNext = results.length > 0 && npNewsHasNext(document);
            var none = !results.length;
            log("news: " + results.length + " results read (" + ex.d.links + " outside links, " + ex.d.ads + " ads skipped, results area " + (ex.area ? "found" : "not found") + ")" +
                (none ? (noneReported ? "; Google reports no results" : "; none could be read") : "") + (hasNext ? "; Google has a next page" : ""));

            // Kill Google's scripts to free memory before the page is replaced
            document.querySelectorAll("script").forEach(function(s) { s.remove(); });
            var topStoriesLinks = [];

            // Pagination: only around real results; Next and further page numbers only when Google has a next page
            var qEnc = encodeURIComponent(query);
            var prevLink = start >= 10 ? "<a href='/search?tbm=nws&q=" + qEnc + "&start=" + (start - 10) + "'>&lt; Previous</a>" : "";
            var nextLink = hasNext ? "<a href='/search?tbm=nws&q=" + qEnc + "&start=" + (start + 10) + "'>Next &gt;</a>" : "";
            var pageNum = Math.floor(start / 10) + 1;
            var paginationNums = "";
            if (!none) {
                var minPage = Math.max(1, pageNum - 4);
                var maxPage = hasNext ? minPage + 9 : pageNum;
                for (var p = minPage; p <= maxPage; p++) {
                    var pStart = (p - 1) * 10;
                    if (p === pageNum) paginationNums += "<b>" + p + "</b> ";
                    else paginationNums += "<a href='/search?tbm=nws&q=" + qEnc + "&start=" + pStart + "'>" + p + "</a> ";
                }
            }

            // Build results HTML
            var resultsHTML = "";
            if (none) {
                resultCountText = "";
                resultsHTML = noneReported
                    ? "<p style='font-size:13px;'>Your search - <b>" + npNewsEsc(query) + "</b> - did not match any news articles.</p>" +
                      "<p style='font-size:13px;'>Suggestions:<br>- Make sure all words are spelled correctly.<br>- Try different keywords.<br>- Try more general keywords.</p>"
                    : "<p style='font-size:13px;'>News results for <b>" + npNewsEsc(query) + "</b> could not be shown right now. " +
                      "<a href='https://news.google.com/search?q=" + qEnc + "&amp;hl=en-US&amp;gl=US&amp;ceid=US:en'>Search Google News</a></p>";
            }
            results.forEach(function(r) {
                var imgHTML = r.imgSrc ? "<img src='" + npNewsEsc(r.imgSrc) + "' width='64' height='48' style='float:right;margin:0 0 4px 8px;border:1px solid #ccc;' alt=''>" : "";
                resultsHTML +=
                    "<div class='np-nr' style='margin-bottom:16px;overflow:hidden;border-bottom:1px solid #efefef;padding-bottom:12px;'>" +
                    imgHTML +
                    "<a href='" + npNewsEsc(r.href) + "' style='font-size:15px;font-weight:bold;color:#0000cc;text-decoration:none;'>" + npNewsEsc(r.title) + "</a><br>" +
                    (r.source ? "<span style='color:#008000;font-size:12px;'>" + npNewsEsc(r.source) + "</span>" : "") +
                    (r.time ? " <span style='color:#666;font-size:12px;'>" + (r.source ? "- " : "") + npNewsEsc(r.time) + "</span>" : "") + (r.source || r.time ? "<br>" : "") +
                    (r.snippet ? "<span style='font-size:13px;'>" + npNewsEsc(r.snippet) + "</span><br>" : "") +
                    "</div>";
            });

            results = null;

            // Build sidebar - top stories + category links
            var sidebarStories = "";
            topStoriesLinks.slice(0, 6).forEach(function(s) {
                sidebarStories += "<div style='margin-bottom:5px;font-size:12px;'><a href='" + s.href + "'>" + s.text + "</a></div>";
            });

            topStoriesLinks = null;

            var topCat = [
                ["Top Stories", "rgb(102,137,203)", "https://news.google.com/home?hl=en-US&gl=US&ceid=US:en", ""],
            ];
            var restCats = [
                ["Starred",      "rgb(25,85,143)",  "https://news.google.com/home?hl=en-US&gl=US&ceid=US:en", "&#9733; "],
                ["World",        "#ffcc00",         "https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx1YlY4U0FtVnVHZ0pWVXlnQVAB?hl=en-US&gl=US&ceid=US%3Aen", ""],
                ["General New York", "#999999",     "https://news.google.com/home?hl=en-US&gl=US&ceid=US:en", ""],
                ["U.S.",         "#000088",         "https://news.google.com/topics/CAAqIggKIhxDQkFTRHdvSkwyMHZNRGxqTjNjd0VnSmxiaWdBUAE?hl=en-US&gl=US&ceid=US%3Aen", ""],
                ["Business",     "#008000",         "https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtVnVHZ0pWVXlnQVAB?hl=en-US&gl=US&ceid=US%3Aen", ""],
                ["Sci/Tech",     "#cc0000",         "https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGRqTVhZU0FtVnVHZ0pWVXlnQVAB?hl=en-US&gl=US&ceid=US%3Aen", ""],
                ["Entertainment","#663399",         "https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNREpxYW5RU0FtVnVHZ0pWVXlnQVAB?hl=en-US&gl=US&ceid=US%3Aen", ""],
                ["Health",       "#669999",         "https://news.google.com/topics/CAAqIQgKIhtDQkFTRGdvSUwyMHZNR3QwTlRZU0FtVnVLQUFQAQ?hl=en-US&gl=US&ceid=US%3Aen", ""],
            ];

            function buildCatHTML(cats) {
                var html = "";
                cats.forEach(function(c) {
                    html +=
                        "<div style='display:flex;align-items:center;margin-bottom:3px;'>" +
                        "<div style='width:6px;height:14px;background:" + c[1] + ";margin-right:4px;flex-shrink:0;'></div>" +
                        "<a href='" + c[2] + "' style='font-size:12px;color:#000;font-weight:bold;'>" + c[3] + c[0] + "</a>" +
                        "</div>";
                });
                return html;
            }
            var catTopStories = buildCatHTML(topCat);
            var catRest = buildCatHTML(restCats);
            var catHTML = catTopStories + catRest; // for nulling later

            // Write the page
            writeDocument(
                "<!DOCTYPE html><html><head><title>Google News - " + query + "</title>" +
                "<meta charset='utf-8'>" +
                "<style>" +
                "body{font-family:Arial,Helvetica,sans-serif;font-size:13px;margin:0;background:#fff;color:#000;}" +
                "a{color:#0000cc;text-decoration:none;}" +
                "a:hover{text-decoration:underline;}" +
                "a:visited{color:#551a8b;}" +
                "#topbar{background:#fff;padding:4px 8px;border-bottom:2px solid #aa0033;}" +
                "#topbar-nav{font-size:13px;padding:2px 0 2px 140px;}" +
                "#topbar-nav a{margin-right:12px;color:#000;}" +
                "#topbar-nav a.active{color:#aa0033;font-weight:bold;text-decoration:underline;}" +
                "#layout{display:flex;}" +
                "#sidebar{width:140px;min-width:140px;padding:8px;border-right:1px solid #ccc;font-size:12px;}" +
                "#main{flex:1;padding:10px 16px;max-width:680px;}" +
                ".section-hd{display:none;}" +
                "</style>" +
                "</head><body>" +

                // Top bar
                "<div id='topbar'>" +
                "<table border='0' cellpadding='0' cellspacing='0' width='100%'><tr>" +
                "<td width='140' valign='middle' rowspan='2'>" +
                "<a href='https://news.google.com/home?hl=en-US&gl=US&ceid=US:en'>" +
                "<img src='" + NEWS_LOGO + "' alt='Google News' border='0' width='140' height='58'></a></td>" +
                "<td valign='bottom' style='padding-left:10px;'>" +
                "<table border='0' cellpadding='0' cellspacing='0'><tr>" +
                "<td><a href='https://www.google.com/'>Web</a>&nbsp;&nbsp;</td>" +
                "<td><a href='/search?tbm=isch&q=" + encodeURIComponent(query) + "'>Images</a>&nbsp;&nbsp;</td>" +
                "<td><a href='https://groups.google.com/groups?q=" + encodeURIComponent(query) + "'>Groups</a>&nbsp;&nbsp;</td>" +
                "<td><b><u>News</u></b>&nbsp;&nbsp;</td>" +
                "<td><a href='https://www.google.com/search?tbm=shop&q=" + encodeURIComponent(query) + "'>Froogle</a>&nbsp;&nbsp;</td>" +
                "<td><a href='https://www.google.com/search?q=" + encodeURIComponent(query) + "&tbm=lcl'>Local</a>&nbsp;&nbsp;</td>" +
                "<td><a href='https://www.google.com/search?q=" + encodeURIComponent(query) + "&num=100'>more &raquo;</a></td>" +
                "</tr></table></td>" +
                "<td align='right' valign='bottom' style='padding-right:8px;'>" +
                "<a href='/search?tbm=nws&q=" + encodeURIComponent(query) + "&as_qdr=d'>Advanced News Search</a>" +
                "</td></tr>" +
                "<tr><td colspan='2' style='padding-left:10px;padding-top:4px;'>" +
                "<form action='/search' method='GET'>" +
                "<input type='hidden' name='tbm' value='nws'>" +
                "<input type='text' name='q' value='" + npNewsEsc(query) + "' size='40' style='font-size:13px;'>" +
                "&nbsp;<input type='submit' value='Search News' style='font-size:12px;'>" +
                "&nbsp;<input type='submit' name='btnG' value='Search the Web' style='font-size:12px;' onclick=\"this.form.tbm.value=''\">" +
                "</form></td><td></td></tr>" +
                "<tr><td colspan='3' style='padding-left:150px;'>" +
                "<font size='-1' color='#aa0033'><b>Search and browse 4,500 news sources updated continuously.</b></font>" +
                "</td></tr>" +
                "</table></div>" +

                // Layout
                "<div id='layout'>" +

                // Sidebar
                "<div id='sidebar'>" +
                catTopStories +
                "<br>" +
                sidebarStories +
                "<br>" +
                catRest +
                "<br><div style='border-top:1px solid #ccc;padding-top:6px;'>" +
                "<a href='https://news.google.com/home?hl=en-US&gl=US&ceid=US:en' style='font-size:12px;'>Google News Home</a>" +
                "</div></div>" +

                // Main results
                "<div id='main'>" +
                "<table width='100%' border='0' cellpadding='0' cellspacing='0'><tr>" +
                "<td><b style='font-size:16px;'>News results for <i>" + npNewsEsc(query) + "</i></b></td>" +
                "<td align='right' nowrap><font size='-1' color='#666'>" + npNewsEsc(resultCountText) + "</font></td>" +
                "</tr></table>" +
                "<hr size='1' color='#ccc' style='margin:4px 0 10px 0;'>" +
                resultsHTML +

                // Pagination
                "<div style='text-align:center;margin-top:16px;font-size:13px;'>" +
                prevLink + " " + paginationNums + " " + nextLink +
                "</div>" +
                "</div></div>" + // end main, layout

                "<div style='text-align:center;padding:10px;font-size:11px;color:#666;border-top:1px solid #ccc;margin-top:10px;'>" +
                "&copy;2005 Google - <a href='https://www.google.com/'>Google Home</a> - " +
                "<a href='https://www.google.com/about.html'>About Google</a> - " +
                "<a href='https://news.google.com/intl/en_us/about_google_news.html'>About Google News</a>" +
                "</div>" +
                "</body></html>"
            );
            // Free memory
            results = null;
            topStoriesLinks = null;
            resultsHTML = null;
            sidebarStories = null;
            catHTML = null;
            forceRetroFavicon();
        });
    }

    // Froogle Search Results
    function runFroogleResults() {
        var searchParams = new URLSearchParams(location.search);
        var FROOGLE_LOGO = "data:image/gif;base64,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";

        function setFaviconOnce() {
            document.querySelectorAll("link[rel*='icon']").forEach(function(el) { el.remove(); });
            var link = document.createElement("link");
            link.rel = "shortcut icon";
            link.type = "image/png";
            link.href = RETRO_ICON;
            document.head.appendChild(link);
        }

        // ---- Reading Google's Shopping results (rewritten for 1.2)
        // 1.0 read Google's old product-ad grid (div.pla-unit-container, a.plantl, span.VbBaOe ...). Google's
        // Shopping results (udm=28) no longer use those classes, so 1.0 never found a product and left Google's
        // page as it was. Products are now found by what they show: a price, with a picture and a name next to
        // it, in Google's results area. Nothing is added: price, merchant, name, picture and link are Google's.
        if (/[?&]np_modern=1(&|$)/.test(location.search)) return;   // "Google's own page" link: left alone
        function npFrText(el) { return String(el ? (el.innerText || el.textContent || "") : "").replace(/[ \t\u00a0]+/g, " ").replace(/^\s+|\s+$/g, ""); }
        function npFrEsc(t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
        var NP_FR_PRICE = /^(?:[A-Z]{1,3}\s?)?[$\u00a3\u20ac\u00a5]\s?\d[\d,]*(?:\.\d{1,2})?\+?$|^\d[\d.,]*\s?(?:\u20ac|USD|EUR|GBP)$/;
        var NP_FR_RATING = /^(\d(\.\d)?(\/5)?\s*(\(\s*\d[\d.,]*[KkMm]?\s*\))?|\(\s*\d[\d.,]*[KkMm]?\s*\)|\d(\.\d)? out of 5.*|[\d.,]+[KkMm]? (reviews?|ratings?|user reviews?))$/i;
        var NP_FR_EXTRA = /(delivery|shipping|returns?|in stock|out of stock|nearby|pick ?up|sponsored|% off|\bwas\b|typically|\bdeal\b|\bsale\b|price drop|compare prices|more stores|stores?$|^used$|^new$|^refurbished|^ad$|^·$|^\d+ (more|other) )/i;
        function npFrArea(doc) { return doc.querySelector("#rso") || doc.querySelector("#search") || doc.querySelector("#center_col") || doc.querySelector("#main") || null; }
        // Price elements: the innermost elements whose whole text is a price.
        function npFrPrices(area) {
            var out = [], els = area.getElementsByTagName("*"), i;
            for (i = 0; i < els.length; i++) {
                var e = els[i];
                if (e.children.length > 2 || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.nodeName)) continue;
                var t = (e.textContent || "").replace(/[\s\u00a0]+/g, " ").replace(/^\s+|\s+$/g, "");
                if (t.length > 16 || !NP_FR_PRICE.test(t)) continue;
                var c, inner = false;
                for (c = e.firstElementChild; c && !inner; c = c.nextElementSibling) if (NP_FR_PRICE.test((c.textContent || "").replace(/[\s\u00a0]+/g, " ").replace(/^\s+|\s+$/g, ""))) inner = true;
                if (!inner) out.push(e);
            }
            return out;
        }
        function npFrHref(a) {
            var raw = a.getAttribute("href") || "";
            var h = ugfBasicHref(a);
            if (h && !/^https?:\/\/([a-z0-9-]+\.)*google\.[a-z.]+\//i.test(h)) return h;      // the merchant's page
            if (/^(https:\/\/www\.google\.com)?\/(aclk|shopping\/product|goto|url)\b/.test(raw) || /[?&](ibp=oshop|prds=)/.test(raw))
                return raw.charAt(0) === "/" ? "https://www.google.com" + raw : raw;             // Google's own way to the product
            return "";
        }
        function npFrExtract(doc) {
            var area = npFrArea(doc), out = [], d = { prices: 0, tiles: 0 };
            if (!area) return { items: out, d: d, area: false };
            var prices = npFrPrices(area), seenTile = [], seenKey = {}, i, j;
            d.prices = prices.length;
            for (i = 0; i < prices.length && out.length < 20; i++) {
                // the tile: grow from the price while the box still holds this product only (at most 2 prices,
                // e.g. a sale price and the old one) and stays small
                var tile = prices[i], up = tile.parentNode;
                while (up && up !== area && up.nodeType === 1) {
                    var n = 0;
                    for (j = 0; j < prices.length && n < 3; j++) if (up.contains(prices[j])) n++;
                    if (n > 2 || npFrText(up).length > 700) break;
                    tile = up; up = up.parentNode;
                }
                if (seenTile.indexOf(tile) >= 0) continue;
                seenTile.push(tile); d.tiles++;
                var price = npFrText(prices[i]);
                var head = tile.querySelector('[role="heading"], h3, h4');
                var lines = npFrText(tile).split(/\n+/), L = [];
                for (j = 0; j < lines.length; j++) { var t = lines[j].replace(/^\s+|\s+$/g, ""); if (t && L.indexOf(t) < 0) L.push(t); }
                var title = npFrText(head), store = "", desc = [], pi = -1, sponsored = false;
                for (j = 0; j < L.length; j++) if (L[j] === price || L[j].indexOf(price) === 0) { pi = j; break; }
                for (j = 0; j < L.length; j++) {
                    var ln = L[j];
                    if (/^sponsored$/i.test(ln)) { sponsored = true; continue; }
                    if (!title && ln.length >= 12 && !NP_FR_PRICE.test(ln) && !NP_FR_RATING.test(ln) && !NP_FR_EXTRA.test(ln) && ln.indexOf(price) < 0) title = ln;
                }
                if (!title || title.length < 6) continue;
                // the merchant: the first short plain line after the price (Google prints "Price / Store")
                for (j = (pi < 0 ? 0 : pi + 1); j < L.length && !store; j++) {
                    var s = L[j];
                    if (s === title || s.length > 40 || NP_FR_PRICE.test(s) || NP_FR_RATING.test(s) || NP_FR_EXTRA.test(s) || /^[\d\s.,()$]+$/.test(s)) continue;
                    store = s.replace(/^(from|at|by)\s+/i, "");
                }
                for (j = 0; j < L.length && desc.length < 2; j++) {
                    var x = L[j];
                    if (x === title || x === store || x === price || NP_FR_PRICE.test(x) || /^sponsored$/i.test(x)) continue;
                    if (NP_FR_RATING.test(x) || /delivery|shipping|returns?|in stock|% off|\bwas\b|price drop/i.test(x)) desc.push(x);
                }
                var links = tile.getElementsByTagName("a"), href = "";
                for (j = 0; j < links.length && !href; j++) href = npFrHref(links[j]);
                if (!href && tile.closest("a")) href = npFrHref(tile.closest("a"));
                var img = "", imgs = tile.getElementsByTagName("img");
                for (j = 0; j < imgs.length && !img; j++) {
                    var src = imgs[j].getAttribute("src") || imgs[j].getAttribute("data-src") || "";
                    var w = +(imgs[j].getAttribute("width") || imgs[j].naturalWidth || 0);
                    if (w && w < 40) continue;                                          // merchant icons
                    if (/^data:image\/(jpeg|png|gif|webp);base64,/.test(src) ? src.length < 30000 : /^https:\/\//.test(src)) img = src;
                }
                var key = title + "|" + price + "|" + store;
                if (seenKey[key]) continue;
                seenKey[key] = 1;
                out.push({ title: title, href: href, price: price, store: store, desc: desc.join(" \u00b7 "), img: img, sponsored: sponsored });
            }
            return { items: out, d: d, area: true };
        }
        function npFrNone(doc) {
            var t = npFrText(doc.querySelector("#topstuff")) + " " + npFrText(npFrArea(doc)).slice(0, 600);
            return /did not match any (shopping |product )?(results|products|documents)|No results found for|no shopping results/i.test(t);
        }
        function npFrHasNext(doc) {
            if (doc.querySelector('#pnnext, a[aria-label="Next page"]')) return true;
            var navs = doc.querySelectorAll('[role="navigation"] a, #foot a, footer a'), k;
            for (k = 0; k < navs.length; k++) if (/^(Next|Next\s*>|Next\s*\u203a|>)$/.test(npFrText(navs[k]))) return true;
            return false;
        }

        var pollInterval = null;

        function scrapeAndRender(ex) {
            if (pollInterval !== null) {
                clearInterval(pollInterval);
                pollInterval = null;
            }

            var query = searchParams.get("q") || "";
            var currentStart = parseInt(searchParams.get("start"), 10) || 0;
            var currentPage = Math.floor(currentStart / 20) + 1;

            // Google's own count line, when it shows one
            var statsText = "";
            var statsNode = document.querySelector("#result-stats");
            if (statsNode) statsText = npFrText(statsNode);

            var products = ex.items, noneReported = npFrNone(document), hasNext = products.length > 0 && npFrHasNext(document);
            log("froogle: " + products.length + " products read (" + ex.d.prices + " prices, " + ex.d.tiles + " boxes, results area " + (ex.area ? "found" : "not found") + ")" +
                (products.length ? "" : noneReported ? "; Google reports no results" : "; none could be read") + (hasNext ? "; Google has a next page" : ""));

            // Build pagination URLs preserving all session params
            function pageLink(label, start) {
                var p = new URLSearchParams(location.search);
                p.set("start", start);
                var url = "https://www.google.com/search?" + p.toString();
                return "<a href='" + url + "'>" + label + "</a>";
            }

            var q = encodeURIComponent(query);

            function sidebarSection(label) {
                return "<table width='100%' cellspacing='0' cellpadding='2' border='0' style='margin-right:-1px;'><tbody>" +
                       "<tr><td bgcolor='#e5ecf9' width='100%'><font size='-1'><b>" + label + "</b></font></td></tr>" +
                       "</tbody></table>";
            }

            var sidebarHTML =
                sidebarSection("View") +
                "<font size='-2'>&nbsp;&gt; <b>List view</b><br>" +
                "&nbsp;&nbsp;&nbsp;<a href='https://www.google.com/search?udm=28&q=" + q + "'>Grid view</a></font><br><br>" +
                sidebarSection("Sort By") +
                "<font size='-2'>&nbsp;&gt; <b>Best match</b><br>" +
                "&nbsp;&nbsp;&nbsp;<a href='https://www.google.com/search?udm=28&q=" + q + "&tbs=p_ord:p'>Price: low to high</a><br>" +
                "&nbsp;&nbsp;&nbsp;<a href='https://www.google.com/search?udm=28&q=" + q + "&tbs=p_ord:pd'>Price: high to low</a></font><br><br>" +
                sidebarSection("Price Range") +
                "<font size='-2'>" +
                "<form action='https://www.google.com/search' method='GET' style='margin:0;padding:2px 0;' id='np-fr-price'>" +
                "<input type='hidden' name='tbs' value=''>" +
                "<input type='hidden' name='udm' value='28'>" +
                "<input type='hidden' name='q' value='" + npFrEsc(query) + "'>" +
                "$ <input type='text' name='min_price' size='5' style='width:40px;'><br>" +
                "to $ <input type='text' name='max_price' size='5' style='width:40px;'><br>" +
                "<input type='submit' value='Go' style='font-size:10px;margin-top:2px;'>" +
                "</form></font><br>" +
                sidebarSection("Group By") +
                "<font size='-2'>&nbsp;&gt; <b>Store</b><br>" +
                "&nbsp;&nbsp;&nbsp;<a href='https://www.google.com/search?udm=28&q=" + q + "'>Show All Products</a></font><br><br>" +
                sidebarSection("Search within") +
                "<font size='-2'>&nbsp;&gt; <a href='https://www.google.com/search?udm=28&q=" + q + "'>All Categories</a></font>";

            var resultsHTML = "";
            if (products.length === 0) {
                resultsHTML = noneReported
                    ? "<font size='-1'>Your search - <b>" + npFrEsc(query) + "</b> - did not match any products.<br><br>Suggestions:<br>- Make sure all words are spelled correctly.<br>- Try different keywords.<br>- Try more general keywords.</font>"
                    : "<font size='-1'>Products for <b>" + npFrEsc(query) + "</b> could not be shown right now. Google Shopping may be asking you to sign in or confirm something. " +
                      "<a href='https://www.google.com/search?udm=28&amp;q=" + q + "&amp;np_modern=1'>Open Google's own Shopping page</a>.</font>";
            } else {
                products.forEach(function(p) {
                    var safeTitle = p.title.replace(/</g,"&lt;").replace(/>/g,"&gt;");
                    var safePrice = p.price.replace(/</g,"&lt;").replace(/>/g,"&gt;");
                    var safeStore = p.store.replace(/</g,"&lt;").replace(/>/g,"&gt;");
                    var safeDesc  = p.desc.replace(/</g,"&lt;").replace(/>/g,"&gt;");
                    var safeHref  = npFrEsc(p.href || ("https://www.google.com/search?udm=28&q=" + encodeURIComponent(p.title)));

                    var imgCell = p.img
                        ? "<td width='70' valign='top' style='padding-right:8px;'>" +
                          "<img src='" + npFrEsc(p.img) + "' width='60' style='border:1px solid #cccccc;max-height:60px;'></td>"
                        : "<td width='70' valign='top' style='padding-right:8px;'>" +
                          "<table width='60' height='60' cellspacing='0' cellpadding='0' border='1' bordercolor='#cccccc'>" +
                          "<tbody><tr><td align='center' valign='middle'><font size='-2' color='#999999'>image<br>not<br>available</font></td></tr>" +
                          "</tbody></table></td>";

                    resultsHTML +=
                        "<table width='100%' cellspacing='0' cellpadding='4' border='0'><tbody><tr>" +
                        imgCell +
                        "<td valign='top'>" +
                        "<a href='" + safeHref + "' style='color:#0000cc;'><b>" + safeTitle + "</b></a>" + (p.sponsored ? " <font size='-2' color='#666666'>Sponsored</font>" : "") + "<br>" +
                        (safePrice ? "<font color='#009933'><b>" + safePrice + "</b></font>" : "") +
                        (safeStore ? " - <font size='-1' color='#000000'>" + safeStore + "</font>" : "") + "<br>" +
                        (safeDesc  ? "<font size='-1'>" + safeDesc + "</font><br>" : "") +
                        (safeStore ? "<font size='-2'>[ <a href='https://www.google.com/search?udm=28&q=" + encodeURIComponent(p.store) + "&seller=" + encodeURIComponent(p.store) + "' style='color:#008000;'>More from " + safeStore + "</a> ]</font>" : "") +
                        "</td></tr></tbody></table>" +
                        "<hr size='1' color='#eeeeee' style='margin:0;'>";
                });
            }

            // Pages: only around real products; later pages and Next only when Google has a next page.
            var paginationHTML = "";
            if (products.length) {
                paginationHTML = "<center><font size='-1'>";
                if (currentPage > 1) paginationHTML += pageLink("&lt; Previous", (currentPage - 2) * 20) + " &nbsp;";
                var lastPage = hasNext ? Math.max(currentPage + 1, 10) : currentPage;
                for (var i = Math.max(1, currentPage - 9); i <= lastPage && i <= currentPage + 9; i++) {
                    if (i === currentPage) paginationHTML += "<b>" + i + "</b> ";
                    else paginationHTML += pageLink(i, (i - 1) * 20) + " ";
                }
                if (hasNext) paginationHTML += "&nbsp;" + pageLink("Next &gt;", currentPage * 20);
                paginationHTML += "</font></center>";
            }

            var pageHTML =
                "<!DOCTYPE html><html><head>" +
                "<meta http-equiv='content-type' content='text/html; charset=UTF-8'>" +
                "<title>" + query.replace(/</g,"&lt;") + " - Froogle Search</title>" +
                "<style>" +
                "body,td,div,a,p,font{font-family:arial,sans-serif;}" +
                "body{background:#ffffff;color:#000000;margin:0;font-size:13px;}" +
                "a{color:#0000cc;text-decoration:none;}" +
                "a:visited{color:#551a8b;}" +
                "a:hover{text-decoration:underline;}" +
                "input{font-family:arial,sans-serif;font-size:11px;}" +
                "</style>" +
                "</head><body>" +

                "<table width='100%' cellspacing='0' cellpadding='4' bgcolor='#ffffff' border='0'><tbody><tr>" +
                "<td valign='middle' nowrap>" +
                "<a href='https://www.google.com/shopping'>" +
                "<img src='" + FROOGLE_LOGO + "' width='138' height='55' border='0' alt='Froogle'>" +
                "</a></td>" +
                "<td valign='middle'>" +
                "<form action='https://www.google.com/search' method='GET' style='margin:0;'>" +
                "<input type='hidden' name='udm' value='28'>" +
                "<input name='q' value='" + query.replace(/'/g,"&#39;") + "' size='40' maxlength='256'>" +
                " <input type='submit' value='Search Froogle'>" +
                " <input type='submit' name='btnWeb' value='Search the Web' onclick=\"this.form.elements['udm'].value='';\">" +
                "</form></td>" +
                "<td align='right' valign='top' nowrap>" +
                "<font size='-2'><a href='https://www.google.com/shopping?advanced_search'>Advanced Froogle Search</a><br>" +
                "<a href='https://www.google.com/preferences?hl=en'>Preferences</a></font>" +
                "</td></tr></tbody></table>" +

                "<table width='100%' cellspacing='0' cellpadding='0' border='0'><tbody><tr>" +
                "<td><table cellspacing='0' cellpadding='4' border='0'><tbody><tr>" +
                "<td><font size='-1'><a href='https://www.google.com/search?q=" + q + "'>Web</a></font></td>" +
                "<td><font size='-1'><a href='https://www.google.com/search?tbm=isch&q=" + q + "'>Images</a></font></td>" +
                "<td><font size='-1'><a href='https://groups.google.com/groups?q=" + q + "'>Groups</a></font></td>" +
                "<td><font size='-1'><a href='https://www.google.com/search?tbm=nws&q=" + q + "'>News</a></font></td>" +
                "<td style='border-top:2px solid #3366cc;padding:4px;'><font size='-1'><b>Froogle</b></font></td>" +
                "<td><font size='-1'><a href='https://www.google.com/local?hl=en&q=" + q + "'>Local</a></font></td>" +
                "</tr></tbody></table></td>" +
                "</tr></tbody></table>" +

                "<table width='100%' height='3' cellspacing='0' cellpadding='0' border='0'>" +
                "<tbody><tr><td bgcolor='#8cb254'></td></tr></tbody></table>" +

                "<table width='100%' cellspacing='0' cellpadding='3' border='0'>" +
                "<tbody><tr><td bgcolor='#daf6cb'><font size='-1'><b>&nbsp;Froogle</b></font></td></tr></tbody></table>" +

                "<table width='100%' cellspacing='0' cellpadding='0' border='0'><tbody><tr>" +
                "<td width='150' valign='top' style='padding:8px 0 8px 8px;border-right:2px solid #b7f394;'>" +
                sidebarHTML + "</td>" +
                "<td valign='top' style='padding:10px;'>" +
                (function() {
                    var startNum = currentStart + 1;
                    var endNum = currentStart + products.length;
                    // Extract just the number from statsText e.g. "About 50,000 results" -> "50,000"
                    var totalStr = "";
                    if (statsText) {
                        var m = statsText.match(/([\d,]+)/);
                        if (m) totalStr = m[1];
                    }
                    if (!products.length) return "";
                    return "<font size='-1'>Results <b>" + startNum + "</b> - <b>" + endNum + "</b>" +
                        (totalStr ? " of about <b>" + totalStr + "</b>" : "") +
                        " for <b>" + npFrEsc(query) + "</b>.</font><br><br>";
                })() +
                resultsHTML +
                "<br>" + paginationHTML + "</td>" +
                "<td width='200' valign='top' style='padding:8px;border-left:1px solid #dddddd;padding-top:0;'>" +
                "<table width='100%' cellspacing='0' cellpadding='2' border='0'><tbody>" +
                "<tr><td height='28'></td></tr>" +
                "<tr><td bgcolor='#e5ecf9'><font size='-2'><b>Sponsored Links</b></font></td></tr>" +
                "<tr><td><font size='-2'><br>" +
                "<a href='https://www.google.com/search?udm=28&q=" + q + "'><b>Shop for " + query.replace(/</g,"&lt;") + "</b></a><br>" +
                "Compare prices from hundreds<br>of stores in one place.<br>" +
                "<font color='#008000'>www.google.com/shopping</font>" +
                "</font></td></tr></tbody></table></td>" +
                "</tr></tbody></table>" +

                "<center><br><font size='-2'>" +
                "<a href='https://www.google.com/'>Google Home</a> - " +
                "<a href='https://www.google.com/shopping/merchants/'>Information for Merchants</a> - " +
                "<a href='https://www.google.com/about.html'>About Google</a><br>" +
                "&copy;2005 Google</font></center>" +
                "</body></html>";

            products = null;
            resultsHTML = null;
            sidebarHTML = null;

            setInner(document.documentElement, pageHTML);
            pageHTML = null;
            setFaviconOnce();
            // Price range: Google's own price filter (tbs=mr:1,price:1,ppr_min:..,ppr_max:..); the two boxes are not sent
            try {
                var pf = document.getElementById("np-fr-price");
                if (pf) pf.addEventListener("submit", function () {
                    var lo = String(pf.querySelector("[name='min_price']").value).replace(/[^\d.]/g, ""), hi = String(pf.querySelector("[name='max_price']").value).replace(/[^\d.]/g, "");
                    pf.querySelector("[name='tbs']").value = "mr:1,price:1" + (lo ? ",ppr_min:" + lo : "") + (hi ? ",ppr_max:" + hi : "");
                    pf.querySelector("[name='min_price']").disabled = true; pf.querySelector("[name='max_price']").disabled = true;
                }, false);
            } catch (e) {}
            npWatchLocalLinks(document);
        }

        // Waits for Google's products (they can arrive after the page loads), at most 15 s; reads again only when
        // the results area changed. The 2005 page is always drawn: products, Google's "no results", or a note.
        var pollCount = 0, lastN = -1, steady = 0, lastSize = -1, ex = null;
        pollInterval = setInterval(function() {
            pollCount++;
            var area = npFrArea(document), size = area ? area.getElementsByTagName("*").length : -1;
            if (size !== lastSize || !ex) { lastSize = size; ex = npFrExtract(document); }
            var n = ex.items.length;
            steady = n > 0 && n === lastN ? steady + 1 : 0;
            lastN = n;
            if (n >= 20 || steady >= 2 || npFrNone(document) || pollCount >= 30) scrapeAndRender(ex);
        }, 500);
    }

    // =====================================================================
    // /local requests that arrive on /maps
    //
    // /local is Local search results and belongs to this script. Google now
    // sends /local on to /maps before any userscript runs, so a Local search
    // reaches the browser as a /maps address, which the Homepages script
    // (Google Maps) would otherwise take. A /maps address is treated as a
    // Local search request when:
    //   1. it still carries the 2005 Local form's own fields (sc=1, near=,
    //      btnG=Google Search), or
    //   2. a NaviPage Local search was started less than 20 s ago: the
    //      Local forms and Local links note the search words (q, near) and the
    //      time in localStorage (NaviPage_LocalReq); the note is deleted once
    //      the results page is built.
    // Place and directions addresses (/maps/place/, /maps/dir/) are never
    // Local requests. The Homepages script uses the same rule (npLocalRequest)
    // and steps aside for these addresses; keep the two copies alike.
    // =====================================================================
    function npReadLocalNote() {
        try {
            var n = JSON.parse(window.localStorage.getItem("NaviPage_LocalReq") || "null");
            var age = n ? new Date().getTime() - (n.t || 0) : -1;
            if (n && age >= 0 && age < 20000) return { q: String(n.q || ""), near: String(n.near || "") };
        } catch (e) {}
        return null;
    }

    function npNoteLocalRequest(q, near) {
        try {
            window.localStorage.setItem("NaviPage_LocalReq",
                JSON.stringify({ t: new Date().getTime(), q: q || "", near: near || "" }));
        } catch (e) {}
    }

    function npClearLocalNote() {
        try { window.localStorage.removeItem("NaviPage_LocalReq"); } catch (e) {}
    }

    function npLocalRequest() {
        var p = window.location.pathname;
        if (window.location.hostname !== "www.google.com") return false;
        if (p !== "/maps" && p.indexOf("/maps/") !== 0) return false;
        if (/^\/maps\/(place|dir)\//.test(p)) return false;
        var s = new URLSearchParams(window.location.search);
        if (s.get("sc") === "1" || s.get("near") !== null || s.get("btnG") === "Google Search") return true;
        return !!npReadLocalNote();
    }

    // A short record of routing decisions (newest last, at most 12), shared
    // with the Homepages script; the Maps diagnostics page (#np-diag) shows it.
    function npRouteLog(text) {
        try {
            var list = JSON.parse(window.localStorage.getItem("NaviPage_RouteLog") || "[]");
            list.push(new Date().toTimeString().slice(0, 8) + " S " + text + " @ " +
                window.location.pathname + window.location.search.slice(0, 120));
            window.localStorage.setItem("NaviPage_RouteLog", JSON.stringify(list.slice(-12)));
        } catch (e) {}
    }

    // Notes a click on a link to /local (left, middle or keyboard), with the
    // words it searches for, before the browser follows it.
    function npWatchLocalLinks(doc) {
        function note(e) {
            var a = e.target;
            while (a && a.nodeName !== "A") a = a.parentNode;
            if (!a || !a.href) return;
            if (!/(^|\.)google\.com$/.test(a.hostname || "") || (a.pathname || "").indexOf("/local") !== 0) return;
            var s = new URLSearchParams(a.search || "");
            npNoteLocalRequest(s.get("q") || "", s.get("near") || "");
        }
        doc.addEventListener("click", note, true);
        doc.addEventListener("auxclick", note, true);
    }

    // Local Search Results
    function runLocalResults() {
    // The Google Local logo from the archived Local homepage (the old
    // local_res_logo3.gif address did not exist, so no logo showed).
    var LOCAL_LOGO = "https://retrogooglemobile.neocities.org/Google%20Local_files/Google%20Local_files/local_hp_logo_JtbU.gif";
        // Small map pin for "See these results on a map of this region", drawn by
        // NaviPage (the same pin as the Maps app's marker), in place of today's
        // Google Maps icon.
        var MAP_ICON   = "data:image/svg+xml," + encodeURIComponent(
            "<svg xmlns='http://www.w3.org/2000/svg' width='10' height='17' viewBox='0 0 20 34'>" +
            "<path d='M10 33C10 33 1.5 19.5 1.5 10.5A8.5 8.5 0 0 1 18.5 10.5C18.5 19.5 10 33 10 33Z' fill='#f76d57' stroke='#8c2a1c' stroke-width='1.5'/>" +
            "<circle cx='10' cy='10.5' r='3.5' fill='#6e1a10'/></svg>").replace(/'/g, "%27");

        function setFaviconOnce() {
            document.querySelectorAll("link[rel*='icon']").forEach(function(el) { el.remove(); });
            var link = document.createElement("link");
            link.rel = "shortcut icon";
            link.type = "image/png";
            link.href = RETRO_ICON;
            document.head.appendChild(link);
        }

        var path = window.location.pathname;
        var isPlace = path.indexOf('/maps/place/') !== -1;
        var isDir   = path.indexOf('/maps/dir/')   !== -1;
        var isQParam = !isPlace && !isDir && path === '/maps';
        var query   = "";
        var note    = npReadLocalNote();

        // ?q= param URLs (e.g. google.com/maps?q=Springfield, or /local redirected to /maps?q=...)
        if (isQParam) {
            var urlParamsQ = new URLSearchParams(window.location.search);
            query = urlParamsQ.get("q") || "";
            var nearQ = (urlParamsQ.get("near") || "").replace(/^\s+|\s+$/g, "");
            if (nearQ) query = query ? query + " near " + nearQ : nearQ;
        }

        if (isPlace) {
            var placeMatch = path.match(/\/maps\/place\/([^@\/]+)/);
            if (placeMatch) {
                query = decodeURIComponent(placeMatch[1]).replace(/\+/g, ' ');
            }
        } else if (isDir) {
            var dirMatch = path.match(/\/maps\/dir\/([^\/]*)\/?(.*)/);
            if (dirMatch) {
                var fromStr = decodeURIComponent(dirMatch[1] || '').replace(/\+/g, ' ').trim();
                var toStr   = decodeURIComponent((dirMatch[2] || '').split('/')[0] || '').replace(/\+/g, ' ').trim();
                query = (fromStr && toStr) ? fromStr + ' to ' + toStr : (toStr || fromStr);
            }
        } else if (!isQParam) {
            var searchMatch = path.match(/\/maps\/search\/([^\/@]+)/);
            if (searchMatch) {
                query = decodeURIComponent(searchMatch[1]).replace(/\+/g, ' ');
            } else {
                var urlParamsFb = new URLSearchParams(window.location.search);
                query = urlParamsFb.get("q") || urlParamsFb.get("query") || "";
                // The 2005 Local form sends What as q and Where as near; buildPage
                // splits "what near where" back into its two boxes.
                var nearFb = (urlParamsFb.get("near") || "").replace(/^\s+|\s+$/g, "");
                if (nearFb) query = query ? query + " near " + nearFb : nearFb;
            }
        }

        // Google's redirect to /maps may drop the search words: take them from
        // the note the Local form or link left.
        if (!query && note) {
            query = note.q;
            if (note.near) query = query ? query + " near " + note.near : note.near;
        }

        npRouteLog("Local results" + (query ? " for \"" + query + "\"" : " with no search words"));

        // The note has done its job once this script has taken the request.
        // On /maps it is removed a little later, so the Homepages script (which
        // runs on the same page) still sees it and keeps Maps out of the way.
        if (note) setTimeout(npClearLocalNote, path.indexOf('/local') === 0 ? 0 : 3000);

        if (!query) {
            // /local with nothing to search for: the Local results page with
            // empty boxes (not Google's own page, and not Maps).
            if (path.indexOf('/local') === 0) buildPage(null);
            else npShow();
            return;
        }

        if (isPlace) {
            var placeSegMatch = path.match(/\/maps\/place\/([^@\/]+)/);
            var placeRaw = placeSegMatch ? decodeURIComponent(placeSegMatch[1]).replace(/\+/g, ' ') : query;
            var parts = placeRaw.split(',');
            var placeName = parts[0].trim();
            var placeAddr = parts.slice(1).join(',').trim();
            query = placeRaw;
            buildPage([{
                label: 'A',
                name: placeName,
                addr: placeAddr,
                phone: '',
                category: '',
                href: window.location.href,
                searchQ: query
            }]);
            return;
        }

        // ---- Collecting the businesses -------------------
        // Google's modern results list shows only the first few businesses and
        // loads the rest as its list is scrolled, which is why only about five
        // appeared before. Two ways to get a full page, in this order:
        //   1. Google's own list request (www.google.com/search?tbm=map), the
        //      same one the Maps app uses: one request returns up to 20
        //      businesses with their addresses, so nothing has to be scrolled
        //      and Google's page can be stopped (less memory).
        //   2. If that request fails: the result cards on Google's page, with
        //      the list scrolled at most 5 times, 1.5 s apart, stopping as soon
        //      as two scrolls add nothing, the end of the list shows, or enough
        //      cards are there.
        // Either way: sponsored cards are skipped, the same business is kept
        // once, and at most LIMIT are shown (a 2005 Local results page held 10).
        var LIMIT    = 10;
        var POLL_MS  = 300;
        var POLL_MAX = 120; // 36s — Mypal is slow
        var pollCount = 0;
        var pollInterval = null;
        var finished = false;
        var listState = "pending";       // Google's list request: pending, ok, failed
        var resultCenter = null;         // middle of the results, for the map link
        var distTargets = [];            // positions of the businesses shown

        function detectResults(doc) {
            return !!doc && doc.querySelectorAll('div.Nv2PK').length > 0;
        }

        function safeText(s) {
            return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
        }

        function textOf(el) {
            return el ? (el.textContent || el.innerText || '').trim() : '';
        }

        function cleanText(t) {
            return String(t || '').replace(/[-]/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
        }

        // Keeps a business once: by Google's place id when there is one,
        // otherwise by name and address.
        function makeKeeper() {
            var seen = {};
            return function(id, name, addr) {
                var key = id || (name + '|' + addr).toLowerCase().replace(/[^a-z0-9|]/g, '');
                if (seen[key]) return false;
                seen[key] = true;
                return true;
            };
        }

        function labelAll(results) {
            var labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            for (var i = 0; i < results.length; i++) results[i].label = labels[i] || String(i + 1);
            return results;
        }

        // -- 1. Google's list request.
        // Adapted from ugfMapsFetch, ugfMapsJson, ugfMapsIsPlace and
        // ugfMapsParseSearch (Gplex Extended v9.1.3, lines 90193-90417).
        // Changed: ES5, one XMLHttpRequest, a fixed view over the United States
        // (the words, e.g. "pizza near Springfield, IL", say where to look), and
        // only the fields the 2005 page shows (name, address, phone, category).
        function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
        function isListPlace(a) {
            return isArr(a) && a.length > 18 && isArr(a[9]) && typeof a[9][2] === 'number' &&
                typeof a[9][3] === 'number' && typeof a[11] === 'string' && a[11] !== '';
        }
        function listUrl(words) {
            var lat = 39.5, lng = -98.35, z = 4, w = 1024, h = 768;
            var mpp = 156543.03392 * Math.cos(lat * Math.PI / 180) / Math.pow(2, z);
            var pb = '!4m8!1m3!1d' + (mpp * h * 4.35).toFixed(2) + '!2d' + lng.toFixed(6) + '!3d' + lat.toFixed(6) +
                '!3m2!1i' + w + '!2i' + h + '!4f13.1!7i20!10b1';
            return 'https://www.google.com/search?tbm=map&authuser=0&hl=en&q=' + encodeURIComponent(words || query) +
                '&pb=' + encodeURIComponent(pb);
        }
        function readList(text) {
            var i = text.indexOf('[');
            if (i < 0) throw new Error('no data in the reply');
            var d = JSON.parse(text.slice(i));
            var list = d && d[0] && isArr(d[0][1]) ? d[0][1] : [];
            var keep = makeKeeper(), results = [], sumLat = 0, sumLng = 0;
            for (i = 0; i < list.length && results.length < LIMIT; i++) {
                var a = isArr(list[i]) ? list[i][14] : null;
                if (!isListPlace(a)) continue;
                var name = cleanText(a[11]);
                var addr = '';
                if (isArr(a[2])) addr = cleanText(a[2].filter(function(x) { return typeof x === 'string'; }).join(', '));
                if (!addr && typeof a[39] === 'string') addr = cleanText(a[39]);
                if (!keep(a[10] ? String(a[10]) : '', name, addr)) continue;
                var phone = '';
                try { phone = cleanText(a[178][0][0] || ''); } catch (e) {}
                var lat = a[9][2], lng = a[9][3];
                sumLat += lat; sumLng += lng;
                results.push({
                    name: name, addr: addr, phone: phone,
                    category: isArr(a[13]) && typeof a[13][0] === 'string' ? cleanText(a[13][0]) : '',
                    href: 'https://www.google.com/maps/place/' + encodeURIComponent(name).replace(/%20/g, '+') +
                        '/@' + lat.toFixed(7) + ',' + lng.toFixed(7) + ',17z',
                    searchQ: name + (addr ? ' ' + addr : ''),
                    lat: lat, lng: lng
                });
            }
            if (results.length) resultCenter = { lat: sumLat / results.length, lng: sumLng / results.length };
            return labelAll(results);
        }
        function requestList(done) {
            if (window.location.hostname !== 'www.google.com') { done(null, 'not on www.google.com'); return; }
            var x = null, over = false;
            function end(results, why) {
                if (over) return;
                over = true;
                clearTimeout(timer);
                done(results, why);
            }
            var timer = setTimeout(function() { try { x.abort(); } catch (e) {} end(null, 'no answer after 12 s'); }, 12000);
            try {
                x = new XMLHttpRequest();
                x.open('GET', listUrl(), true);
                x.onload = function() {
                    if (x.status < 200 || x.status >= 300) { end(null, 'HTTP ' + x.status); return; }
                    var results = null, why = '';
                    try { results = readList(x.responseText); } catch (e) { why = 'unexpected reply (' + e.message + ')'; }
                    x = null;
                    end(results, why || (results && results.length ? '' : 'no businesses in the reply'));
                };
                x.onerror = function() { end(null, 'network error'); };
                x.send();
            } catch (e) {
                end(null, (e && e.message) || 'request failed');
            }
        }

        // -- 2. The result cards on Google's page (fallback).
        // Reads the name, address, phone and category of each card. The address
        // is the first part of a card's detail lines that looks like a street
        // address: not the rating ("3.1(582)"), opening hours, a phone number
        // or a distance (an earlier version showed ratings as addresses).
        function cardParts(card) {
            var parts = [], rows = card.querySelectorAll('div.W4Efsd');
            for (var i = 0; i < rows.length; i++) {
                if (rows[i].querySelector('div.W4Efsd')) continue;          // only the innermost rows
                var bits = textOf(rows[i]).split(/\s*[·⋅]\s*/);
                for (var j = 0; j < bits.length; j++) {
                    var b = cleanText(bits[j]);
                    if (b) parts.push(b);
                }
            }
            return parts;
        }
        function looksLikePhone(t) { return /^(\+1\s*)?\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]\d{4}$/.test(t); }
        function looksLikeAddress(t) {
            return /\d/.test(t) && /[A-Za-z]{2,}/.test(t) && !looksLikePhone(t) &&
                !/^\d(\.\d)?\s*\(/.test(t) && !/^\d\.\d$/.test(t) &&
                !/^\d+(\.\d+)?\s*(mi|km|ft|m)$/i.test(t) &&
                !/\b(open|opens|closed|closes|hours|am|pm|reviews?|stars?)\b/i.test(t);
        }
        function scrapeListPage(doc) {
            var results = [], keep = makeKeeper();
            var cards = doc.querySelectorAll('div.Nv2PK');
            for (var idx = 0; idx < cards.length && results.length < LIMIT; idx++) {
                var card = cards[idx];
                if (/\bSponsored\b/.test(textOf(card))) continue;            // adverts repeat real results

                var name = '';
                var nameEl = card.querySelector('div.qBF1Pd') ||
                             card.querySelector('span.fontHeadlineSmall') ||
                             card.querySelector('div.fontHeadlineSmall');
                if (nameEl) name = textOf(nameEl);
                if (!name) {
                    var spans = card.querySelectorAll('span');
                    for (var si = 0; si < spans.length; si++) {
                        var st = textOf(spans[si]);
                        if (st.length > 2 && st.length < 80) { name = st; break; }
                    }
                }
                if (!name) continue;

                var parts = cardParts(card), addr = '', phone = '';
                for (var pi = 0; pi < parts.length; pi++) {
                    if (!addr && looksLikeAddress(parts[pi])) addr = parts[pi];
                    if (!phone && looksLikePhone(parts[pi])) phone = parts[pi];
                }
                var telEl = card.querySelector('a[href^="tel:"]');
                if (telEl && !phone) phone = textOf(telEl);

                var category = '';
                var catEl = card.querySelector('span.DkEaL');
                if (catEl) category = textOf(catEl);

                var href = '';
                var linkEl = card.querySelector('a[href*="maps/place"]') || card.querySelector('a');
                if (linkEl) href = linkEl.href || '';
                var idMatch = /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i.exec(href);
                // Google's place links carry the position (!3d lat !4d lng);
                // used only for the distance shown beside Directions.
                var posMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(href);

                if (!keep(idMatch ? idMatch[1] : '', name, addr)) continue;

                results.push({
                    name: name,
                    addr: addr,
                    phone: phone,
                    category: category,
                    href: href,
                    // Build a plausible "Related Web Pages" search query
                    searchQ: name + (addr ? ' ' + addr : ''),
                    lat: posMatch ? parseFloat(posMatch[1]) : null,
                    lng: posMatch ? parseFloat(posMatch[2]) : null
                });
            }
            return labelAll(results);
        }

        // Scrolls Google's result list a few times to make it load more cards;
        // done(results, cardsAtStart, cardsAtEnd, scrolls).
        function collectCards(doc, done) {
            var feed = doc.querySelector('div[role="feed"]');
            var first = doc.querySelectorAll('div.Nv2PK').length;
            var last = first, still = 0, scrolls = 0;
            function step() {
                var n = doc.querySelectorAll('div.Nv2PK').length;
                if (scrolls) { if (n > last) { still = 0; last = n; } else { still++; } }
                var atEnd = feed && /reached the end of the list/i.test(textOf(feed).slice(-400));
                if (!feed || n >= LIMIT + 4 || scrolls >= 5 || still >= 2 || atEnd) {
                    done(scrapeListPage(doc), first, n, scrolls);
                    return;
                }
                scrolls++;
                try { feed.scrollTop = feed.scrollHeight; } catch (e) {}
                setTimeout(step, 1500);
            }
            step();
        }

        // ---- Local results helpers ---------------------------------------
        // The 2004-2005 Local page bolded the searched words in each business name ("Ramona's <b>Pizza</b>").
        var NP_STOP = { a: 1, an: 1, and: 1, at: 1, 'for': 1, 'in': 1, of: 1, on: 1, or: 1, the: 1, to: 1 };
        function queryWords(s) {
            var out = [], w = String(s || '').toLowerCase().split(/[^a-z0-9']+/);
            for (var i = 0; i < w.length; i++) {
                var x = w[i].replace(/^'+|'+$/g, '');
                if (x.length > 1 && !(NP_STOP && NP_STOP[x])) out.push(x);
            }
            return out;
        }
        function boldWords(name, words) {
            if (!words.length) return safeText(name);
            var parts = String(name).split(/([A-Za-z0-9']+)/), html = '';
            for (var i = 0; i < parts.length; i++) {
                var bare = parts[i].toLowerCase().replace(/^'+|'+$/g, '');
                var hit = false;
                for (var j = 0; j < words.length && i % 2 === 1; j++) {
                    if (bare === words[j] || bare === words[j] + "'s" || bare + 's' === words[j] || bare === words[j] + 's') { hit = true; break; }
                }
                html += hit ? '<b>' + safeText(parts[i]) + '</b>' : safeText(parts[i]);
            }
            return html;
        }
        // "0.3 mi S": straight-line distance and
        // 8-point direction from the place searched for (the Where box), as the
        // 2005 page measured it. That place is looked up once: Google's own
        // place search first (the same tbm=map request as the list, asking for
        // the Where words), OpenStreetMap's Nominatim geocoder if Google fails.
        // The answer is the point the source puts the town or address at: a
        // mapped point, not a verified downtown or municipal centre, and the
        // page says so in each distance's tooltip. Answers are kept in
        // localStorage (NaviPage_WhereCache, 20 places, 30 days), so repeating
        // a search sends no request. No answer: no distances, nothing guessed.
        function hasPos(r) { return typeof r.lat === 'number' && typeof r.lng === 'number' && !isNaN(r.lat) && !isNaN(r.lng); }
        var WHERE_KEY = 'NaviPage_WhereCache', WHERE_MAX = 20, WHERE_DAYS = 30;
        function whereKey(w) { return String(w || '').toLowerCase().replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); }
        function whereCacheRead() {
            try { var c = JSON.parse(window.localStorage.getItem(WHERE_KEY) || '{}'); return c && typeof c === 'object' ? c : {}; }
            catch (e) { return {}; }
        }
        function whereCached(w) {
            var c = whereCacheRead()[whereKey(w)];
            if (!c || typeof c.lat !== 'number' || typeof c.lng !== 'number') return null;
            if (new Date().getTime() - (c.t || 0) > WHERE_DAYS * 86400000) return null;
            return c;
        }
        function whereRemember(w, spot) {
            try {
                var c = whereCacheRead(), keys, i;
                c[whereKey(w)] = { lat: spot.lat, lng: spot.lng, src: spot.src, name: spot.name || '', t: new Date().getTime() };
                keys = Object.keys(c).sort(function(x, y) { return (c[y].t || 0) - (c[x].t || 0); });
                for (i = WHERE_MAX; i < keys.length; i++) delete c[keys[i]];
                window.localStorage.setItem(WHERE_KEY, JSON.stringify(c));
            } catch (e) {}
        }
        function whereGet(url, done) {
            var x = null, over = false;
            function end(err, text) { if (over) return; over = true; clearTimeout(timer); done(err, text); }
            var timer = setTimeout(function() { try { x.abort(); } catch (e) {} end('no answer after 10 s'); }, 10000);
            try {
                x = new XMLHttpRequest();
                x.open('GET', url, true);
                x.onload = function() {
                    if (x.status >= 200 && x.status < 300) end(null, x.responseText); else end('HTTP ' + x.status);
                };
                x.onerror = function() { end('network error'); };
                x.send();
            } catch (e) { end((e && e.message) || 'request failed'); }
        }
        // The first place (not a business) in Google's answer.
        function readWherePlace(text) {
            var i = text.indexOf('[');
            if (i < 0) return null;
            var d = JSON.parse(text.slice(i)), found = null;
            function walk(a, depth) {
                if (found || !isArr(a) || depth > 14) return;
                if (isListPlace(a) && !isArr(a[13])) { found = a; return; }
                for (var k = 0; k < a.length; k++) walk(a[k], depth + 1);
            }
            var list = d && d[0] && isArr(d[0][1]) ? d[0][1] : [];
            for (i = 0; i < list.length && !found; i++) {
                var a = isArr(list[i]) ? list[i][14] : null;
                if (isListPlace(a) && !isArr(a[13])) found = a;
            }
            if (!found) walk(d, 0);
            return found ? { lat: found[9][2], lng: found[9][3], name: cleanText(found[11]) } : null;
        }
        // done(spot or null, how)
        function resolveWhere(w, done) {
            var c = whereCached(w);
            if (c) { done(c, 'saved from an earlier search'); return; }
            function osm(why) {
                whereGet('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&accept-language=en&q=' + encodeURIComponent(w), function(err, text) {
                    var spot = null;
                    if (!err) {
                        try {
                            var list = JSON.parse(text);
                            for (var i = 0; isArr(list) && i < list.length && !spot; i++) {
                                var kind = list[i].category || list[i]['class'];
                                if (kind === 'place' || kind === 'boundary') {
                                    spot = { lat: parseFloat(list[i].lat), lng: parseFloat(list[i].lon), src: 'osm', name: cleanText(list[i].name || '') };
                                }
                            }
                        } catch (e) { err = 'unexpected reply'; }
                    }
                    if (spot && hasPos(spot)) { whereRemember(w, spot); done(spot, 'looked up with OpenStreetMap (Google: ' + why + ')'); }
                    else done(null, 'Google: ' + why + '; OpenStreetMap: ' + (err || 'no place found'));
                });
            }
            if (window.location.hostname !== 'www.google.com') { osm('not on www.google.com'); return; }
            whereGet(listUrl(w), function(err, text) {
                var spot = null;
                if (!err) { try { spot = readWherePlace(text); } catch (e) { err = 'unexpected reply'; } }
                if (spot && hasPos(spot)) { spot.src = 'google'; whereRemember(w, spot); done(spot, 'looked up with Google'); }
                else osm(err || 'no place found');
            });
        }
        // Fills the distance in front of each Directions link once the place
        // searched for is known (at once when it was saved before).
        function fillDistances(targets, spot, w) {
            var tip = 'Straight-line distance from the point ' + (spot.src === 'osm' ? 'OpenStreetMap' : 'Google') +
                ' gives for \u201c' + w + '\u201d (a mapped point, not a verified town centre)';
            var shown = 0;
            for (var i = 0; i < targets.length; i++) {
                var el = document.getElementById('np-dist-' + i), d = distanceText(spot, targets[i]);
                if (!el || !d) continue;
                el.textContent = d + ' - ';
                el.title = tip;
                shown++;
            }
            return shown;
        }
        function distanceText(from, r) {
            if (!from || !hasPos(r)) return '';
            var R = 3958.8, rad = Math.PI / 180;
            var dLat = (r.lat - from.lat) * rad, dLng = (r.lng - from.lng) * rad;
            var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(from.lat * rad) * Math.cos(r.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
            var mi = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
            var y = Math.sin(dLng) * Math.cos(r.lat * rad);
            var x = Math.cos(from.lat * rad) * Math.sin(r.lat * rad) - Math.sin(from.lat * rad) * Math.cos(r.lat * rad) * Math.cos(dLng);
            var deg = (Math.atan2(y, x) / rad + 360) % 360;
            var dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
            var n = mi < 10 ? String(Math.round(mi * 10) / 10) : String(Math.round(mi));
            return n + ' mi' + (mi >= 0.05 ? ' ' + dir : '');
        }

        // A business's name and its "How to find"
        // link open NaviPage's Maps with a marker on the business: the 2005
        // marker address q=lat,lng (Name), with its address, phone and category
        // for the panel. No position known: the address (or name) is searched
        // instead, and Maps marks what that search finds. Never Google's own
        // modern Maps or web pages.
        function mapsPinUrl(r) {
            var u;
            if (hasPos(r)) {
                var ll = r.lat.toFixed(6) + ',' + r.lng.toFixed(6);
                u = 'https://www.google.com/maps?q=' + encodeURIComponent(ll + ' (' + r.name + ')') + '&ll=' + ll + '&z=16' +
                    (r.addr ? '&np_addr=' + encodeURIComponent(r.addr) : '') +
                    (r.phone ? '&np_phone=' + encodeURIComponent(r.phone) : '') +
                    (r.category ? '&np_cat=' + encodeURIComponent(r.category) : '') + '&np_src=local';
            } else {
                u = 'https://www.google.com/maps?q=' + encodeURIComponent(r.addr || r.name);
            }
            return u.replace(/'/g, '%27');
        }
        // The words for "more related
        // pages": the business name and its town and state, read from the
        // result's own address ("100 Main St, Springfield, IL 62701" gives
        // "Springfield Illinois"), not the full street address, which mostly found
        // only the business's own Maps listing. Nothing is looked up or added:
        // a town or state the address does not clearly give is left out, and
        // the name alone is used when neither can be read.
        var US_STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
            CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii',
            ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
            ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
            MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
            NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
            OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
            TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
            WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico' };
        function hasWords(hay, words) {
            var h = ' ' + String(hay).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
            return h.indexOf(' ' + String(words).toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, '') + ' ') !== -1;
        }
        function relatedQuery(r) {
            var name = String(r.name || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
            var parts = String(r.addr || '').split(',');
            var i, city = '', state = '', m;
            for (i = 0; i < parts.length; i++) parts[i] = parts[i].replace(/^\s+|\s+$/g, '');
            while (parts.length && /^(united states|usa|us)$/i.test(parts[parts.length - 1])) parts.pop();
            // the state: a last part like "IL" or "IL 62701", a known US state code
            if (parts.length && (m = /^([A-Za-z]{2})(?:\s+\d{5}(?:-\d{4})?)?$/.exec(parts[parts.length - 1])) &&
                    US_STATES && US_STATES.hasOwnProperty(m[1].toUpperCase())) {
                state = US_STATES[m[1].toUpperCase()];
                // the town: the part just before it, when it is a plain name
                // (no digits, so not a street line) and not the only other part
                // when that part could be a street ("1000 W Antelope Dr")
                var c = parts.length >= 2 ? parts[parts.length - 2] : '';
                if (c && !/\d/.test(c) && c.length <= 40 && /^[A-Za-z][A-Za-z .'\-]*$/.test(c)) city = c;
            }
            var words = [name];
            if (city && !hasWords(name, city)) words.push(city);
            if (state && !hasWords(name, state) && !(city && hasWords(city, state))) words.push(state);
            r.relName = name;                                     // for the broader searches
            r.relTown = city && !hasWords(name, city) ? city : '';
            return words.join(' ');
        }

        function nearOf(q) {
            var m = String(q || '').match(/^(.+?)\s+near\s+(.+)$/i);
            return m ? m[2].replace(/^\s+|\s+$/g, '') : '';
        }
        function startDistances() {
            var w = nearOf(query), any = false;
            for (var i = 0; i < distTargets.length; i++) if (hasPos(distTargets[i])) any = true;
            if (!w || !any) return;
            resolveWhere(w, function(spot, how) {
                if (!spot) { npRouteLog('Local results: no distances (' + how + ')'); return; }
                var n = fillDistances(distTargets, spot, w);
                npRouteLog('Local results: distances from the point for "' + w + '", ' + how + ' (' +
                    spot.lat.toFixed(4) + ', ' + spot.lng.toFixed(4) + '); ' + n + ' shown');
            });
        }

        // The rows on their own, so they can be filled in after the
        // page is shown (moved unchanged out of buildPage).
        var NP_LOADING = {};
        function loadingRow() {
            return "<tr><td colspan='4' style='padding:10px 4px;font-size:small;color:#666666;'>Searching for businesses&hellip;</td></tr>";
        }
        // The map links open NaviPage's Google Maps with this search: its
        // Local Search tab (What / Where) when there is a Where, centred on
        // the businesses found when their positions are known.
        function mapsLinkFor(empty) {
            var nearMatch = query.match(/^(.+?)\s+near\s+(.+)$/i);
            var whatPart = nearMatch ? nearMatch[1].trim() : query;
            var nearPart = nearMatch ? nearMatch[2].trim() : '';
            return empty ? "https://www.google.com/maps"
                : nearPart
                ? "https://www.google.com/maps?what=" + encodeURIComponent(whatPart) + "&where=" + encodeURIComponent(nearPart) +
                  (resultCenter ? "&ll=" + resultCenter.lat.toFixed(6) + "," + resultCenter.lng.toFixed(6) + "&z=13" : "")
                : "https://www.google.com/maps?q=" + encodeURIComponent(query);
        }
        function makeRows(results) {
            var q = safeText(query);
            var nearMatch = query.match(/^(.+?)\s+near\s+(.+)$/i);
            var whatPart = nearMatch ? nearMatch[1].trim() : query;
            var rowsHTML = '';
            if (results.length === 0) {
                rowsHTML =
                    "<tr><td colspan='3' style='padding:8px 4px;font-size:small;'>" +
                    "<p>Your search &mdash; <b>" + q + "</b> &mdash; did not match any local results.</p>" +
                    "<p><b>Suggestions:</b><br>" +
                    "&bull; Make sure all words are spelled correctly.<br>" +
                    "&bull; Try different keywords.<br>" +
                    "&bull; Try a more general search.</p>" +
                    "</td></tr>";
            } else {
                var words = queryWords(whatPart);
                distTargets = [];
                results.forEach(function(r, i) {
                    distTargets.push({ lat: r.lat, lng: r.lng });
                    var pinUrl = mapsPinUrl(r);
                    var nameCell =
                        "<a href='" + pinUrl + "' class='res-name'>" +
                        boldWords(r.name, words) + "</a>";
                    if (r.phone) nameCell += "<br>" + safeText(r.phone);
                    if (r.category) nameCell += "<br><span style='color:#666;font-size:x-small;'>" + safeText(r.category) + "</span>";

                    var addrCell = safeText(r.addr);
                    if (r.addr) {
                        // the distance is filled in once the place searched for is known
                        addrCell += "<br><span class='res-dist' id='np-dist-" + i + "'></span>" +
                            "<a href='https://www.google.com/maps/dir//" +
                            encodeURIComponent(r.name + (r.addr ? ', ' + r.addr : '')).replace(/'/g, '%27') +
                            "' style='color:#0000cc;font-size:x-small;'>Directions</a>";
                    }

                    // Related Web Pages: "How to find" opens NaviPage's Maps (above);
                    // "more related pages" is a web search for the business
                    // np_rel marks the search as "related pages": it is
                    // answered by runRelatedResults, which can broaden it step by step
                    var relEnc = (encodeURIComponent(relatedQuery(r)) + '&np_rel=1&np_name=' + encodeURIComponent(r.relName) +
                        (r.relTown ? '&np_town=' + encodeURIComponent(r.relTown) : '')).replace(/'/g, '%27');
                    var relCell =
                        "<a href='" + pinUrl + "'>" +
                        "How to find <b>" + safeText(r.name) + "</b></a><br>" +
                        "<span style='color:#666;font-size:x-small;'>" +
                        "... find info about <b>" + safeText(r.name) + "</b> " +
                        "and <a href='https://www.google.com/search?q=" + relEnc + "' style='color:#0000cc;'>more related pages &raquo;</a>" +
                        "</span>";

                    rowsHTML +=
                        "<tr valign='top'>" +
                        // Marker letter
                        "<td width='18' align='center' style='padding:5px 3px 5px 4px;border-bottom:1px solid #e5e5e5;'>" +
                        "<table width='16' height='16' cellpadding='0' cellspacing='0' " +
                        "style='border:1px solid #666;background:#c53929;'>" +
                        "<tr><td align='center' valign='middle'>" +
                        "<font color='#fff' size='-2'><b>" + r.label + "</b></font>" +
                        "</td></tr></table>" +
                        "</td>" +
                        "<td style='padding:5px 12px 8px 2px;border-bottom:1px solid #e5e5e5;' width='200'>" +
                        nameCell +
                        "</td>" +
                        "<td style='padding:5px 12px 8px 2px;border-bottom:1px solid #e5e5e5;' width='200'>" +
                        addrCell +
                        "</td>" +
                        "<td style='padding:5px 8px 8px 2px;border-bottom:1px solid #e5e5e5;'>" +
                        relCell +
                        "</td>" +
                        "</tr>";
                });
            }
            return rowsHTML;
        }

        // results: an array (possibly empty) of results, or null for a page
        // with no search yet (bare /local), or NP_LOADING for the page before
        // the businesses are known.
        function buildPage(results) {
            npClearLocalNote();
            var empty = results === null;
            if (empty) results = [];
            var loading = results === NP_LOADING;       // Page first, rows later
            if (loading) results = [];
            var q    = safeText(query);
            var qEnc = encodeURIComponent(query);

            // Parse "WHAT near WHERE" for display in the yellow bar
            var nearMatch = query.match(/^(.+?)\s+near\s+(.+)$/i);
            var whatPart = nearMatch ? nearMatch[1].trim() : query;
            var nearPart = nearMatch ? nearMatch[2].trim() : '';
            var qDisplay = empty
                ? "Enter what you are looking for and where, then click <b>Google Search</b>."
                : nearPart
                ? "Searched the web for <b>" + safeText(whatPart) + "</b> near <b>" + safeText(nearPart) + "</b>."
                : "Searched the web for <b>" + q + "</b>.";

            // Results rows — 3-column layout: Name+phone, Address, Related Web Pages
            var rowsHTML = empty ? "" : loading ? loadingRow() : makeRows(results);

            // The map links open NaviPage's Google Maps with this search: its
            // Local Search tab (What / Where) when there is a Where, centred on
            // the businesses found when their positions are known.
            var mapsLink = mapsLinkFor(empty);

            var pageHTML =
                "<!DOCTYPE html><html><head>" +
                "<meta http-equiv='content-type' content='text/html; charset=UTF-8'>" +
                "<title>" + (empty ? "Google Local" : q + " - Google Local") + "</title>" +
                "<style>" +
                "body,td,a,p,div,input{font-family:Arial,sans-serif;font-size:small;}" +
                "body{background:#fff;color:#000;margin:0;padding:0;}" +
                "a:link{color:#0000cc;}" +
                "a:visited{color:#551a8b;}" +
                "a:active{color:red;}" +
                "a:hover{text-decoration:underline;}" +
                "form{margin:0;padding:0;}" +
                "input{font-size:small;}" +

                // Top nav bar
                "#topnav{background:#fff;padding:2px 4px;border-bottom:1px solid #6f6f6f;" +
                "  font-size:x-small;text-align:right;}" +
                "#topnav a{color:#0000cc;margin-left:6px;}" +

                // Logo + search bar row
                "#searchbar{padding:4px 8px;border-bottom:1px solid #cccccc;background:#fff;}" +
                "#searchbar table{border-collapse:collapse;}" +

                // Tab bar (Web Images Groups News Froogle Local more)
                "#tabbar{border-bottom:1px solid #cccccc;padding:0 8px;background:#fff;}" +
                ".gtab{display:inline-block;padding:3px 8px 4px 8px;font-size:small;" +
                "  border:1px solid transparent;vertical-align:bottom;margin-bottom:-1px;" +
                "  white-space:nowrap;}" +
                ".gtab-sel{border-color:#cccccc;border-bottom-color:#fff;background:#fff;font-weight:bold;color:#000;}" +
                ".gtab-unsel a{color:#0000cc;text-decoration:none;}" +
                ".gtab-unsel a:hover{text-decoration:underline;}" +

                // Yellow titlebar
                "#titlebar{border-top:2px solid #ff9900;background:#ffeac0;" +
                "  padding:3px 8px;font-size:small;}" +
                "#titlebar a{color:#0000cc;}" +
                "#rad-links,#rad-links a{color:#0000cc;font-size:small;white-space:nowrap;}" +
                "#rad-links{color:#000;}" +

                // Map link row
                "#maprow{padding:5px 8px;font-size:small;border-bottom:1px solid #e0e0e0;" +
                "  background:#fff;}" +
                "#maprow a{color:#0000cc;font-size:medium;}" +

                // Results table header
                ".res-hdr{font-size:medium;font-weight:bold;color:#000;padding:6px 12px 4px 2px;" +
                "  background:#fff;}" +
                "a.res-name{font-size:medium;}" +
                ".res-dist{color:#666;font-size:x-small;}" +

                // Footer
                "#footer{margin-top:16px;padding:4px 8px;font-size:x-small;color:#666;" +
                "  border-top:1px solid #e0e0e0;text-align:center;}" +
                "#footer a{color:#0000cc;}" +
                "</style>" +
                "</head><body>" +

                "<div id='topnav'>" +
                "<a href='https://www.google.com/help/maps/'>Local Search Help</a>" +
                "</div>" +

                "<div id='searchbar'>" +
                "<table cellpadding='0' cellspacing='0'><tbody><tr valign='middle'>" +
                // Logo
                "<td style='padding-right:12px;'>" +
                "<a href='https://www.google.com/lochp?hl=en'>" +
                "<img src='" + LOCAL_LOGO + "' width='150' height='60' alt='Google Local' border='0'></a>" +
                "</td>" +
                // Search inputs: an ordinary form sending the 2005 /local fields
                // (an inline doSearch() script never ran: scripts written through
                // innerHTML do not run).
                "<td>" +
                "<form id='np-local-results-form' action='https://www.google.com/local' method='get'>" +
                "<input type='hidden' name='sc' value='1'><input type='hidden' name='hl' value='en'>" +
                "<table cellpadding='0' cellspacing='0'><tbody>" +
                "<tr valign='bottom'>" +
                "<td><input name='q' type='text' size='20' value='" + safeText(whatPart).replace(/'/g,'&#39;') + "' maxlength='2048'></td>" +
                "<td width='4'></td>" +
                "<td><input name='near' type='text' size='16' value='" + safeText(nearPart).replace(/'/g,'&#39;') + "' maxlength='2048'></td>" +
                "<td width='4'></td>" +
                "<td><input type='submit' name='btnG' value='Google Search'></td>" +
                "<td style='padding-left:10px;font-size:x-small;'>" +
                "<a class='np-maplink' href='" + mapsLink + "'>See this on Google Maps</a>" +
                "</td>" +
                "</tr>" +
                "<tr>" +
                "<td><span style='font-size:x-small;color:#666;'>Search terms</span></td>" +
                "<td></td>" +
                "<td><span style='font-size:x-small;color:#666;'>US address, city &amp; state, or zip</span></td>" +
                "<td></td><td></td>" +
                "<td><label style='font-size:x-small;'><input type='checkbox' name='saveloc'> Save location</label></td>" +
                "</tr>" +
                "</tbody></table>" +
                "</form>" +
                "</td>" +
                "</tr></tbody></table>" +
                "</div>" +

                "<div id='tabbar'>" +
                "<span class='gtab gtab-unsel'><a href='https://www.google.com/search?q=" + qEnc + "'>Web</a></span>" +
                "<span class='gtab gtab-unsel'><a href='https://www.google.com/search?tbm=isch&q=" + qEnc + "'>Images</a></span>" +
                "<span class='gtab gtab-unsel'><a href='https://groups.google.com/groups?q=" + qEnc + "'>Groups</a></span>" +
                "<span class='gtab gtab-unsel'><a href='https://www.google.com/search?tbm=nws&q=" + qEnc + "'>News</a></span>" +
                "<span class='gtab gtab-unsel'><a href='https://www.google.com/search?tbm=shop&q=" + qEnc + "'>Froogle</a></span>" +
                "<span class='gtab gtab-sel'>Local</span>" +
                "<span class='gtab gtab-unsel'><a href='https://www.google.com/search?q=" + qEnc + "'>more &raquo;</a></span>" +
                "</div>" +

                "<div id='titlebar'>" +
                "<table width='100%' cellpadding='0' cellspacing='0'><tr>" +
                "<td>" + qDisplay + "</td>" +
                (empty ? "" :
                "<td align='right' style='padding-left:12px;'>" +
                "<span id='rad-links'>Search within: " +
                "<a class='np-maplink' href='" + mapsLink + "'>1 mile</a> - " +
                "<a class='np-maplink' href='" + mapsLink + "'>5 miles</a> - " +
                "<a class='np-maplink' href='" + mapsLink + "'>15 miles</a> - " +
                "<a class='np-maplink' href='" + mapsLink + "'>45 miles</a>" +
                "</span></td>") +
                "</tr></table>" +
                "</div>" +

                (!empty
                    ? "<div id='maprow'" + (results.length ? "" : " style='display:none'") + ">" +
                      "<a class='np-maplink' href='" + mapsLink + "'>" +
                      "<img src='" + MAP_ICON + "' " +
                      "width='10' height='17' border='0' alt='' style='vertical-align:middle;margin-right:5px;'>" +
                      "See these results on a map of this region</a>" +
                      "</div>"
                    : "") +

                (empty ? "" :
                "<div style='padding:0 8px;'>" +
                "<table width='100%' cellpadding='0' cellspacing='0' border='0'>" +
                "<thead><tr>" +
                "<td class='res-hdr' width='18'></td>" +
                "<td class='res-hdr' width='200'>Name</td>" +
                "<td class='res-hdr' width='200'>Address</td>" +
                "<td class='res-hdr'>Related Web Pages</td>" +
                "</tr></thead>" +
                "<tbody id='np-local-rows'>" + rowsHTML + "</tbody>" +
                "</table>" +
                "</div>") +

                "<div id='footer'>" +
                "&copy;2005 Google &ndash; " +
                "<a href='https://www.google.com/lochp?hl=en'>Google Local</a> &ndash; " +
                "<a href='https://www.google.com/intl/en_us/help/terms_local.html'>Terms of Use</a> &ndash; " +
                "<a href='https://www.google.com/privacy.html'>Privacy Policy</a>" +
                "</div>" +
                "</body></html>";

            results = null;
            rowsHTML = null;

            // Google's page is stopped and replaced as early as
            // possible (this now runs at document-start); the rest below runs
            // once the page is in place.
            npEarlyPage(pageHTML, function() {
            pageReady = true;
            document.title = empty ? "Google Local" : query + " - Google Local";
            setFaviconOnce();

            // Reached through Google's redirect to /maps: show the /local address
            // this search was made with, as the Local homepage does for /lochp.
            if (!empty && path.indexOf('/maps') === 0 && !isPlace && !isDir) {
                try {
                    history.replaceState(null, "", "/local?hl=en&sc=1&q=" + encodeURIComponent(whatPart) +
                        (nearPart ? "&near=" + encodeURIComponent(nearPart) : "") + "&btnG=Google+Search");
                } catch (e) {}
            }

            // The search box notes its words before the browser goes to /local,
            // so they survive Google's redirect to /maps (see npLocalRequest).
            var form = document.getElementById("np-local-results-form");
            if (form) {
                form.addEventListener("submit", function(e) {
                    var w = form.elements.q.value.replace(/^\s+|\s+$/g, "");
                    var n = form.elements.near.value.replace(/^\s+|\s+$/g, "");
                    if (!w && !n) { e.preventDefault(); return; }
                    npNoteLocalRequest(w, n);
                });
            }
            if (pendingRows) { var pr = pendingRows; pendingRows = null; fillRows(pr); startDistances(); }
            if (loading) startLocalData();
            });
        }

        function stopPoll() {
            if (pollInterval !== null) { clearInterval(pollInterval); pollInterval = null; }
        }
        // The businesses go into the page that is already shown;
        // only the rows, the map links and the map row change.
        var pageReady = false, pendingRows = null;
        function fillRows(results) {
            if (!pageReady) { pendingRows = results; return; }   // filled when the page is in place
            var tb = document.getElementById('np-local-rows');
            if (!tb) return;
            setInner(tb, makeRows(results));
            var link = mapsLinkFor(false), ls = document.querySelectorAll('a.np-maplink'), i;
            for (i = 0; i < ls.length; i++) ls[i].href = link;
            var mr = document.getElementById('maprow');
            if (mr) mr.style.display = results.length ? '' : 'none';
        }
        var cardFrame = null;
        function dropCardFrame() {
            if (cardFrame) {
                try { cardFrame.src = 'about:blank'; } catch (e) {}
                if (cardFrame.parentNode) cardFrame.parentNode.removeChild(cardFrame);
                cardFrame = null;
            }
        }
        function finish(results, how) {
            if (finished) return;
            finished = true;
            stopPoll();
            dropCardFrame();
            npRouteLog("Local results: " + results.length + " business(es), " + how);
            fillRows(results);
            if (pageReady) startDistances();
        }

        // Google's page is stopped at document-start and the 2005 Local page is written at once with "Searching
        // for businesses..." in the results area, and the list request goes out right away (waiting for Google's
        // modern Maps page to finish loading was slow in MyPal).
        // The requests go out once our page is in place, because window.stop would cancel a request already
        // sent.
        var started = 0;
        buildPage(NP_LOADING);

        // 1. Google's list request, sent as soon as the page is shown.
        function startLocalData() {
        started = new Date().getTime();
        requestList(function(results, why) {
            if (finished) return;
            if (results && results.length) {
                listState = "ok";
                finish(results, "from Google's list request (" + (new Date().getTime() - started) + " ms)");
            } else {
                listState = "failed";
                npRouteLog("Local results: list request failed (" + why + "), reading Google's page in a hidden frame instead");
                readCardsInFrame();
            }
        });
        }

        // 2. Fallback: the cards of Google's own Maps search page. That page is
        // no longer the one on screen, so it is opened in a hidden frame (only
        // when the list request has failed), read, and removed; "did not
        // match" when no cards appear within the limit.
        function readCardsInFrame() {
            if (finished) return;
            cardFrame = document.createElement('iframe');
            cardFrame.style.cssText = 'position:absolute;left:-12000px;top:0;width:1024px;height:768px;border:0;';
            cardFrame.src = 'https://www.google.com/maps/search/' + encodeURIComponent(query) + '?hl=en';
            document.body.appendChild(cardFrame);
            pollInterval = setInterval(function() {
                if (finished) { stopPoll(); return; }
                pollCount++;
                var d = null;
                try { d = cardFrame && cardFrame.contentDocument; } catch (e) { d = null; }
                if (detectResults(d)) {
                    stopPoll();
                    collectCards(d, function(results, first, last, scrolls) {
                        finish(results, "from the page's cards (" + first + " cards at first, " + last + " after " + scrolls + " scroll(s))");
                    });
                } else if (pollCount > POLL_MAX) {
                    finish([], "no cards appeared");
                }
            }, POLL_MS);
        }
    }
})();
