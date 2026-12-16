# Near me: find resorts by location (design)

Date: 2026-12-16 · Branch: `feat/near-me` (on top of `feat/text-size`, which also changes the header)

## Why
Finding a resort is hard, above all on phones. At 820px and under, the search box and resort list are hidden, so the only way in is one `<select>` holding every resort in North America. New visitors also see Tamarack and Brundage as hard-coded favorites, which means little to anyone outside Idaho. Josh wants visitors to see the resorts closest to them, and to find any resort quickly.

## Goals
- A first-time visitor sees the 2–3 resorts closest to them on the home page, with no prompt and no setup.
- Anyone can ask for "near me" from the header search, on any screen size.
- On phones, search is as easy to reach as it is on desktop.

## Non-goals
- Storing anyone's location: not on the server, and not between visits in the browser.
- Changing the map, rankings or resort pages.
- Making reports the same for everyone (server-side reports). That's a separate piece of work.

## Anti-goals (failure even if it works)
- A location permission prompt as soon as the page loads.
- Returning visitors losing what they see today (Tamarack and Brundage pinned) without having chosen that.
- The header getting more crowded on phones.

## Approaches considered
1. **Approximate location plus a Near me button (chosen by Josh).** Vercel adds the visitor's approximate location (from their IP) to every function request, free and with no prompt. A first visit gets nearby resorts straight away. The button uses the device's precise location when the visitor asks for it.
2. **Near me button only.** Nothing is shown until the visitor taps and allows location access. First visits stay empty, which misses the goal.
3. **A third-party IP lookup service.** Rejected: it sends visitor IPs to another company and adds a dependency, when Vercel already provides the same data.

## Design

### Server: `GET /api/where`
- Returns `{ lat, lon, city, region, country }` read from Vercel's `x-vercel-ip-latitude`, `-longitude`, `-city` (URL-decoded), `-country-region` and `x-vercel-ip-country` headers.
- Returns `{}` when they're missing (local server, desktop app).
- `Cache-Control: private, no-store`. It must never be cached at the edge, or one visitor's location would be served to others. No logging.

### Client: where the visitor is
- `whereAmI()` resolves to the best location it has: **precise** (device location, when the visitor allowed it), else **approximate** (`/api/where`), else nothing.
- It's kept in memory only, for the session, and never written to localStorage or IndexedDB.
- **Precise location:** `navigator.geolocation.getCurrentPosition` with low accuracy, a 10-minute maximum age and a 10-second timeout. It's only requested when the visitor taps "Use my location". On later visits, if the Permissions API says location is already `granted`, it's used without a prompt (the browser remembers the permission; NFOPD doesn't).
- **Approximate location** is only fetched where `/api/where` exists (the site and its previews), not on the local server, desktop app or snapshot.
- **Nearest resorts:** `RESORTS` (excluding map-pin spots), sorted with the existing `km()` function.
- **Distance units:** miles when the visitor is in the US (or, for a precise location with no country, when the browser language is `en-US`), otherwise km.

### Home page
- **With favorites:** unchanged.
- **With no favorites:** the section is titled **"Closest to you"** and shows the 3 nearest resorts as the same cards favorites use, with forecasts.
  - A line under the cards reads: "Near Boise, ID (approximate) · Use my precise location", or "Near your location" once precise.
  - With no location yet, it shows a **Use my location** button and "or star a resort to pin it here".
- **Default favorites:**
  - Brand-new visitors get none.
  - Returning visitors who never saved favorites but have any other saved setting (such as their last resort) keep Tamarack and Brundage. They're saved once, so nothing changes for them.

### Header search
- **Desktop (over 820px):** the existing search box. When it's focused and empty, the dropdown shows **Near you**: the 6 closest resorts with distances, plus "Use my precise location" when that isn't in use yet. Typing filters the same way it does today.
- **Phones and tablets (820px and under):**
  - The resort `<select>` is replaced by a button styled like a field, showing the current resort name (or "Find a resort").
  - Tapping it opens a full-width search panel under the header with a focused search field, **Near you**, then **Favorites**, then results as you type.
  - A "Browse by region" `<select>` at the bottom keeps the current all-resorts list as a fallback.
  - This keeps the same number of header items as today.
- **Keyboard and screen readers:**
  - The panel is a dialog: Escape closes it, focus returns to the button, and arrow keys move through results as they do today.
  - The result list is labelled and the "Near you" heading is announced.

## Constraints
- One page file (`nfopd.html`, then `python3 build.py`) and one new small function (`api/where.js`). No new dependencies.
- Must work at 320px with the largest text size (see the text-size PR).
- axe: no new violations.

## Left to the builder
- Exact copy and spacing, matching the existing home and search styles.
- Whether "Near you" in search also lists resorts with no snow data yet (default: all resorts).

## How we'll check it
- Local server: the button path works, and denying permission leaves a clear message. A brand-new profile shows "Use my location", and a returning profile keeps Tamarack and Brundage.
- Vercel preview (Josh, signed in): a first visit shows the 3 nearest resorts by approximate location. `/api/where` sends `Cache-Control: private, no-store`.
- 320px at the largest text size, and axe on the home page and the open search panel.
