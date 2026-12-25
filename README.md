# NaviPage

A Tampermonkey userscript project inspired by Google's 2005-era web interfaces, built and tested on MyPal running on Windows XP.

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown.png" alt="Google Homepage running on Windows XP">

## Overview

NaviPage is part of NetEpoch, a project dedicated to reviving the web browsing experience of 2005. The main historical reference date is June 24, 2005.

NaviPage rebuilds supported webpages as they load, using archived webpages, screenshots, textbooks and Wayback Machine captures as historical references while retaining access to modern information and services.

This is more than a CSS theme. NaviPage builds its own page layouts while continuing to use modern search results, maps, email and other available services.

NaviPage is an unofficial project and is not affiliated with or endorsed by Google.

## Features

- 2005-inspired layouts based on archived references.
- Functional modern Google Search, Images and News.
- Froogle using modern Google Shopping results.
- Google Local business search.
- Interactive Google Maps with satellite imagery and driving directions.
- Gmail with functional mailbox controls.
- Google Groups with discussions, group browsing, search and directory navigation.
- Classic Home, Personalized Home and Plain Home.
- Twelve customizable Personalized Home modules.
- Optional Gmail inbox previews.
- Modern news, weather, stocks and local movie information.
- Graphical search result pagination.
- Seasonal and holiday logos corresponding to their original dates.
- Designed around the memory and rendering constraints of older computers.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser.
2. Install both userscripts:
   - [NaviPage - 2005 Google - Homepages](https://greasyfork.org/en/scripts/569686-navipage-2005-google-homepages)
   - [NaviPage - 2005 Google - Search Results](https://greasyfork.org/en/scripts/569687-navipage-2005-google-search-results)
3. Navigate to any supported Google page.

Both scripts are currently at version 1.2.

If you previously installed any standalone NaviPage development scripts, including the Gmail, Google Accounts or My Account trials, remove them to prevent conflicts. Their accepted functionality is now included in Homepages.

## Supported Pages

### Google Search

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown1.png" alt="Google Search Results">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown17.png" alt="Google Advanced Search">

| Page | URL |
| --- | --- |
| Google Homepage | `google.com/` |
| Google Search Results | `google.com/search` |
| Google Advanced Search | `google.com/advanced_search` |

Google Search supports modern search results, green URL lines, Cached links to archived pages, spelling suggestions and graphical result pagination.

### Google Images

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown2.png" alt="Google Image Search Homepage">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown3.png" alt="Google Image Search Results">

| Page | URL |
| --- | --- |
| Google Images Homepage | `images.google.com / google.com/imghp` |
| Google Images Search Results | `google.com/search?udm=2` |

### Google News

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown7.png" alt="Google News Homepage">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown9.png" alt="Google News Search Results">

| Page | URL |
| --- | --- |
| Google News Homepage | `news.google.com` |
| Google News Search Results | `google.com/search?tbm=nws` |

The News homepage displays modern headlines and links to their original sources.

### Froogle

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown10.png" alt="Froogle Homepage">

| Page | URL |
| --- | --- |
| Froogle Homepage | `google.com/shopping` |
| Froogle Search Results | `google.com/search?tbm=shop` |

Froogle uses modern Google Shopping results. Google's own account and sign-in requirements still apply.

### Google Local

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown11.png" alt="Google Local Homepage">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown12.png" alt="Google Local Search Results">

| Page | URL |
| --- | --- |
| Google Local Homepage | `google.com/lochp` |
| Google Local Search Results | `google.com/local` |

Local results include available business names, addresses, telephone numbers, categories and related webpages.

### Google Maps

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown13.png" alt="Google Maps Homepage">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown14.png" alt="Google Maps Business Search">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown15.png" alt="Google Maps Driving Directions">

Google Maps now supports:

- Interactive map navigation.
- Zoom controls.
- Map and Satellite views.
- Business searches.
- Lettered business markers and information bubbles.
- Driving directions.
- Step-by-step directions and expanded views of individual steps.

Map imagery comes from Google. Place searches and driving directions also use OpenStreetMap-based services, including Nominatim and Valhalla.

### Gmail

Gmail supports the modern mailbox through NaviPage's period-inspired interface.

Features include:

- Inbox, Starred, Sent Mail, Drafts, All Mail, Spam and Trash.
- Email conversations.
- Mail search and pagination.
- Compose, reply and forward.
- Draft saving.
- Archive and delete.
- Read/unread controls.
- Starred messages.
- Labels and additional mailbox actions.

Mail actions continue to use Google's own Gmail functionality.

The historical Gmail Settings and Invite a Friend features are not yet implemented.

### Google Groups

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown4.png" alt="Google Groups Homepage">

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown5.png" alt="Google Groups Directory">

Google Groups supports:

- Group browsing.
- Group directories and categories.
- Usenet archives.
- Discussion views.
- Individual messages.
- Search within supported groups.
- Pagination and supported sorting options.

Posting is not currently implemented through NaviPage's interface. Some Group features open Google's native pages, and Usenet discussions remain read-only.

### Google Accounts and My Account

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown20.png" alt="Google My Account Homepage">

Supported Google Accounts pages receive presentation adjustments inspired by the early Google Accounts interface.

Google's genuine sign-in forms, authentication, security warnings and verification methods remain under Google's control. NaviPage does not collect or submit authentication credentials.

Unsupported authentication steps remain native.

The My Account homepage provides account-management navigation, including links to personal information, security, password settings and Google services. Other account-management pages retain Google's native interfaces.

### More Products

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown16.png" alt="Google More Products Page">

The More Products page provides links to supported Google services. Retired services are identified where appropriate, and current equivalents are linked when available.

## Homepage Modes

When signed in to Google, three homepage modes are available:

- Classic Home: The standard homepage with account navigation.
- Personalized Home: A configurable homepage with news, weather, stocks and other modules.
- Plain Home: The standard homepage without the account navigation toolbar. You remain signed in.

Your preferred homepage mode is remembered in your browser.

Signed-out users receive the standard homepage.

## Personalized Home

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown22.png" alt="Personalized Home with configurable information modules">

Open Personalized Home from the signed-in homepage, or visit google.com/webhp?np=ig.

Select Further personalize your Google homepage, or use an individual module's edit link, to access the customization page.

<img src="https://retrogooglemobile.neocities.org/NaviPgae%20Screenshots/unknown21.png" alt="Personalized Home Customization Settings">

Choose the modules you want, adjust their settings and press Save Personalization.

| Module | Data source |
| --- | --- |
| Gmail | Your own open Gmail tab |
| Stock Market | Yahoo Finance and Nasdaq |
| New York Times | New York Times RSS |
| BBC News | BBC RSS |
| Google News | Google News RSS |
| Weather | Open-Meteo and Zippopotam.us |
| Wired News | Wired RSS |
| Slashdot | Slashdot RSS |
| Movies | Fandango and optional movie data providers |
| Driving Directions | Google Maps interface |
| Quote of the Day | Wikiquote |
| Word of the Day | Wiktionary |

Each module handles unavailable information independently. A provider failure should not prevent the rest of the homepage from loading.

Settings are kept in your browser. Manual drag-and-drop rearrangement is not currently supported.

### Gmail on Personalized Home

The Gmail module can display your unread Inbox count and recent Inbox conversations.

To enable it:

1. Open the Personalized Home customization page.
2. Enable Show unread Inbox count.
3. Optionally enable Show Inbox message previews.
4. Select the number of messages to display.
5. Press Save Personalization.

Gmail sharing is disabled by default and configured separately for each Google account.

Live updates require Gmail to be open in another tab. NaviPage reads the information already displayed in Gmail instead of making additional mailbox requests.

Message previews are displayed using an isolated, sandboxed frame.

### Keeping the last preview

The optional Keep last preview setting allows an already-open Personalized Home page to display its last-known Gmail preview for up to 15 minutes after Gmail closes.

Retained information is marked with its last-updated time. Reloading or closing the homepage removes the retained preview.

This feature is disabled by default.

Privacy limitations:

- While Gmail is open, its shared summary is held in Tampermonkey's tab storage. Whether this storage is ever written to disk has not been verified.
- Unexpected sign-outs that do not load Google's sign-out pages may leave an already-open preview visible until it expires.
- Clear retained information removes retained previews.
- These are NaviPage's local preferences, not Google account settings.

## Movies

### Without an API key

Enter a ZIP code in the Movies settings.

The module displays a local showtimes link that opens Fandango. No listing API key is required for this functionality.

### Local listings with Showtimes API

1. Create an account at [showtimes-api.com](https://showtimes-api.com/).
2. Review its terms and request an API token.
3. Open the Movies customization settings.
4. Select set up next to Local listings.
5. Enter your token and save.

The free plan is intended for personal, noncommercial use. Its documented allowance at the time of development was 200 requests per rolling seven days.

Each fresh listing retrieval uses two requests. NaviPage also applies its own request limits and waits when the provider's allowance is exhausted.

Caching: The optional six-hour movie-listing cache must only be enabled when your subscription or written provider permission permits caching.

Live verification of the enhanced movie-listing functionality remains pending.

### Ratings and certifications

Optional TMDB integration has been developed to supplement movie listings with runtimes, content certifications, aggregate audience ratings and vote counts.

TMDB vote counts are not written review counts.

Public availability of this integration depends on completion of its attribution, licensing and live-data verification requirements.

This product uses the TMDB API but is not endorsed or certified by TMDB.

### API credentials

- Supply your own API credentials.
- Never publish or share your tokens.
- Never include tokens in screenshots or bug reports.
- Credentials are stored in your userscript manager, not inside the distributed scripts.
- Anyone with access to your browser profile may be able to access stored credentials.
- Use the corresponding removal controls to delete credentials you no longer wish to use.

## Permissions and Privacy

NaviPage 1.2 requires additional Tampermonkey permissions to support its expanded functionality.

| Permission | Purpose |
| --- | --- |
| `GM_xmlhttpRequest` | Retrieve information from module data providers |
| `GM_getValue` | Read locally stored userscript preferences |
| `GM_setValue` | Save preferences and locally managed settings |
| `GM_deleteValue` | Remove stored settings and API credentials |
| `GM_getTab` | Access the current tab's userscript data |
| `GM_saveTab` | Share authorized Gmail information through tab storage |
| `GM_getTabs` | Retrieve matching authorized Gmail summaries |
| `GM_addValueChangeListener` | Synchronize sharing preferences and module updates |

The Homepages script also requires connections to its supported third-party data providers.

NaviPage does not operate a proxy or its own backend server. Personalized Home settings and user-supplied credentials are handled in your browser. Requests for module information go to the corresponding provider.

The Search Results script does not require these additional userscript-manager permissions.

## Compatibility

NaviPage is primarily developed and tested on:

| Component | Configuration |
| --- | --- |
| Operating system | Windows XP SP3 |
| Browser | MyPal 74.1.4 (32-bit) |
| Userscript manager | Tampermonkey 5.3.3 |
| System memory | Approximately 2.5 GB |
| Display resolution | 1024×768 |

The scripts target ES5-compatible JavaScript to support older browsers.

Development simulations have also been conducted in Chromium, but these should not be considered complete real-browser compatibility tests.

Compatibility with other browsers and userscript managers is not guaranteed. Certain Personalized Home functions, including Gmail previews, require Tampermonkey-specific capabilities.

## Known Issues and Limitations

- Google News search may occasionally display empty results. Reloading can resolve this.
- Froogle uses modern Google Shopping and remains subject to Google's sign-in requirements.
- Some Google Groups actions are unavailable or open the native website.
- Google Accounts presentation adjustments are limited to supported authentication steps.
- My Account support is limited to its homepage and navigation.
- Personalized Home requires working browser storage to save customization.
- Third-party data providers may temporarily become unavailable or enforce request limits.
- Gmail previews require an open Gmail tab for live updates.
- Movie API configuration is optional, and enhanced movie data remains subject to live verification.
- My Search History has not yet been implemented.
- The historical Gmail Settings and Invite a Friend features are planned for a later update.
- Google frequently changes its services, which may temporarily break NaviPage functionality.

## Credits and Third-Party Services

NaviPage uses or adapts code and information from:

- Gplex by lightbeam24.
- Gplex Extended by Ziptino9098.
- Internet Archive Wayback Machine references.
- Google.
- Yahoo Finance.
- Nasdaq.
- Open-Meteo.
- Zippopotam.us.
- OpenStreetMap contributors.
- Nominatim.
- Valhalla.
- New York Times.
- BBC News.
- Wired.
- Slashdot.
- Wikiquote.
- Wiktionary.
- Fandango.
- Showtimes API.
- TMDB.

Third-party data, trademarks and assets remain the property of their respective owners. Provider-specific requirements and source attribution apply.

## Feedback and Issues

For bugs, suggestions or compatibility reports, use the GitHub Issues page or contact:

navipageproject@gmail.com

When reporting an issue, please include your browser version, operating system and the affected page.

Do not include passwords, API tokens, session information or private email content in bug reports.

## License

MIT License

Copyright (c) 2026 Solarity991

NaviPage's original code is distributed under the MIT License. The complete license and applicable third-party notices are included in the project files.

Google's trademarks, logos, third-party imagery and provider data are not covered by NaviPage's MIT license.
