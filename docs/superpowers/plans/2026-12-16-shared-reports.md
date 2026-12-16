# Same report for everyone: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People looking at the same resort see the same numbers (within minutes), can see how fresh they are, and are told when a backup or old copy is in use.

**Architecture:**
- The server adds `X-Fetched-At` to proxied and snow responses.
- On the website the browser keeps copies for at most 5 minutes, and the build gives each release its own cache version.
- The resort page shows "as of" from the server's fetch time and labels the daily fallback.
- Stale fallbacks raise a visible banner.

**Tech Stack:** plain JS in `nfopd.html`, Vercel Node functions, `node:test`, Python build script.

**Spec:** `docs/superpowers/specs/2026-12-16-shared-reports-design.md`

## Global Constraints
- No new dependencies. Edit `nfopd.html`, then run `python3 build.py`. Never hand-edit `index.html`.
- Header name: `X-Fetched-At`, epoch milliseconds.
- Browser cap: 5 minutes, proxy mode only, for TTLs under one day.
- Copy:
  - As-of line: "Forecast as of 2:40 PM · updates about every 30 min"
  - Fallback label: "Backup forecast method (the main one is unavailable); numbers may differ"
  - Stale banner: "Couldn't reach the forecast servers. Showing data from <ago>."
- `CACHE_V` in `index.html` = `'b' + sha1(nfopd.html)[:8] + ':'`. In `nfopd.html` it stays `'v6:'` (the local server).

## Review Focus
1. The stale banner must not overwrite an existing banner (install prompt, desktop notice). It only shows when the banner is empty. Owned by Task 3 (manual check).
2. Old-version IndexedDB entries must be deleted without blocking startup or failing when IndexedDB is unavailable (private windows). Owned by Task 2 (manual check with IndexedDB off).
3. A missing or bad `X-Fetched-At` (local server, preview hosts calling prod through the proxy) falls back to now and never shows "Invalid Date". Owned by Task 4 (manual check).
4. Snapshot and desktop modes are untouched: the cap applies only when `Net.mode === 'proxy'`. Owned by Task 3.
5. A stale response from the server cache gets an older `X-Fetched-At`, so "as of" tells the truth about it. Owned by Task 1 (test).

### Task 1: `X-Fetched-At` on server responses
**Files:** `api/_cache.js` (export `fetchedAt(hit) → number`), `api/proxy.js`, `api/snow.js`, `tests/cache.test.mjs`.
- [ ] Test `fetchedAt`: `{age: 0}` → within 50 ms of now; `{age: 120, stale: true}` → now − 120000 ± 50.
- [ ] Implement, then set the header on both proxy paths (runtime-cached: `fetchedAt(hit)`; plain: `Date.now()`) and on `/api/snow`. Run tests, then commit.

### Task 2: Per-release cache version
**Files:** `build.py`, `nfopd.html` (startup cleanup), `tests/build.test.mjs`.
- [ ] Test: run `python3 build.py`. `index.html` contains `const CACHE_V = 'b<sha1(nfopd.html)[:8]>:'` and no `'v6:'`.
- [ ] Implement the replacement in `build.py` (assert the source marker exists). In `nfopd.html`, add `Disk.prune()`: open a cursor on `kv`, delete keys not starting with `CACHE_V`, swallow errors, and call it after startup on a 3 s timer. Run tests, then commit.

### Task 3: Brief browser copies and a visible stale notice
**Files:** `nfopd.html` (`memo`, `staleNote`).
- [ ] `memo`: `const fresh = Net.mode === 'proxy' && ttl < DAY ? Math.min(ttl, 5 * MIN) : ttl`, used for both the MEM and Disk freshness checks. The 3-day fallback is unchanged.
- [ ] `staleNote(t)`: also `if ($('#banner').hidden) banner(`<p>Couldn't reach the forecast servers. Showing data from ${ago(t)}.</p>`)`.
- [ ] Manual check: force a failure (block `/proxy` in the browser after the data has loaded once) and confirm the banner shows at 375px. Commit.

### Task 4: As-of line and backup label on the resort page
**Files:** `nfopd.html` (`snowApi`, `getModels`, `getModelsDaily`, `renderResort`).
- [ ] `snowApi(q, meta = {})`: on the `/api/snow` path, `meta.asOf = +r.headers.get('X-Fetched-At') || undefined`.
- [ ] `getModels`: `asOf: meta.asOf || Date.now()`. `getModelsDaily`: `asOf: Date.now()`.
- [ ] `renderResort`: add an empty `<p class="asof" id="r-asof">` under `.meta`. When `PR.models` resolves, fill it using the resort-agnostic local time format (`toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})`). When `method === 'daily'`, put the label in the snowfall forecast section.
- [ ] Manual check locally (the local server has no `/api/snow`, so it shows the daily path and its label). Commit.

### Task 5: Verify and ship
- [ ] `node --test tests/*.test.mjs` and `python3 build.py`. Second local server from the worktree on port 8766. axe on a resort page at desktop and 375px.
- [ ] Push, then open the PR against `feat/near-me`.
