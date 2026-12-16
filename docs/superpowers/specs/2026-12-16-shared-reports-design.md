# Same report for everyone (design)

Date: 2026-12-16 · Branch: `feat/shared-reports` (on top of `feat/near-me`) · Size: small change

## Why
Josh: "we need to ensure that users see the same reports on the same resorts." Agreed target: **two people looking at the same resort see the same numbers, give or take one server refresh (about 30 minutes)**, and anyone can tell how fresh a page is.

## What causes differences today
On the website every input already comes through the shared server cache (`/api/snow`, `/api/proxy`, Vercel Runtime Cache plus edge). The differences come from the browser layer on top:
1. **Browser copies outlive the server's.** `memo()` TTLs are often longer than the server's. Models: 60 min vs 30. Track record: 3 h vs 1 h. Resort report: 20 min vs 10. Ensemble: 2 h vs 1. Each device's clock also starts when *it* fetched, not when the server did, so two devices can be up to two windows apart.
2. **Browser copies survive releases.** `CACHE_V = 'v6:'` is only bumped by hand, so a calculation fix (like today's track-record fix) takes hours to reach some people.
3. **Silent fallbacks.**
   - When a fetch fails, the browser shows its own copy, up to 3 days old. The only sign is the status label, which is hidden on phones.
   - When `/api/snow` can't be reached, the page switches to `getModelsDaily`, a different calculation, with no sign at all.

## Approaches
1. **Line the browser up with the server (chosen).** The server says when it fetched each input. Browser copies expire on the server's schedule and are dropped on every release. Pages show "as of", and fallbacks are labeled.
2. **Build each report on the server.** Identical for everyone, but most of the page's math would move to the server. Rejected as too big and risky for the target.
3. **Turn the browser cache off.** Simple, but every visit refetches and reloads more slowly, and old copies would still be served when the server can't be reached. Rejected.

## Design
- **Server tells the fetch time.** `/api/proxy` and `/api/snow` add `X-Fetched-At: <epoch ms>` (now − `hit.age`) to every response, stale or fresh. Their Cache-Control stays as is.
- **Browser uses it.**
  - `Net.text` (proxy mode) and `snowApi` read the header.
  - `memo()` stores the entry with `t` = the oldest fetch time among that entry's inputs (falling back to "now" when there's no header), so copies expire on the server's schedule.
  - Browser TTLs are lowered to match the server: models, hourly and mgrid 30 min; verify and ens 1 h; report and alerts 10 min; avy 15 min. The rest are already at or below the server's.
- **Dropped on release.** `build.py` sets `CACHE_V` to a short hash of `nfopd.html`. On startup, IndexedDB entries with any other prefix are deleted.
- **"As of" on resort pages.** A line under the resort title: "Forecast as of 2:40 PM · updates about every 30 min". It shows the oldest input on the page.
- **Fallbacks are visible.**
  - A browser copy older than its TTL (served because a fetch failed) shows a notice on the page, phones included: "Couldn't reach the forecast servers. Showing data from 3 h ago."
  - The daily fallback shows "Backup forecast method (the main one is unavailable); numbers may differ" next to the snowfall forecast.

## Non-goals
- Browser and desktop modes (local only), the snapshot copy, and the server cache TTLs themselves.

## Left to the builder
- The exact "as of" wording and placement, in the style of the page.
- Whether the home page cards also get an "as of" (default: no; the resort page is where numbers get compared).

## How we'll check it
- Unit tests: `memo` expires on the fetch time, and `CACHE_V` changes when the page changes.
- Local server: the header appears on `/proxy` responses (serve.py gets the same header), "as of" shows on a resort page, and the forced fallbacks show their labels.
- Two browser profiles opened 10 minutes apart on the same resort show the same numbers and the same "as of".
