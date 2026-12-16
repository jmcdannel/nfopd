# YouTube player Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Play YouTube cam streams in NFOPD's viewer instead of showing a still or leaving the app.
**Architecture:** A pure `ytId(url)` helper (tested by extracting it from the page), plus changes to `openViewer` and `tabCams` in `nfopd.html`.
**Tech Stack:** Plain JS in one HTML page, `node:test`.
**Spec:** `docs/superpowers/specs/2026-12-16-youtube-player-design.md`

## Global Constraints
- No new dependencies. Edit `nfopd.html`, then run `python3 build.py`. Never edit `index.html` by hand.
- Embed host `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&mute=1&playsinline=1&rel=0`.

## Review Focus
1. A thumbnail URL that isn't YouTube (Brundage's .jpg): `ytId` returns null and the still opens as before. Owned by Task 1 (test).
2. Closing the viewer while a stream plays: the iframe is removed and the audio stops. Owned by Task 2 (manual).
3. Desktop app mode: no embed; links open YouTube. Owned by Task 2.
4. Keyboard: Tab reaches each cam, Enter opens it, Escape closes it, and focus returns to the cam. Owned by Task 2 (manual and axe).
5. A YouTube id with `-` or `_` (`-U--7tKsSQU`, `t-kCPs2Epms`) parses. Owned by Task 1 (test).

### Task 1: `ytId(url) → string|null`
**Files:** `nfopd.html` (between `// yt:pure-start` and `// yt:pure-end`, next to `yt`/`ytw`), `tests/youtube.test.mjs`.
- [ ] Tests: `i.ytimg.com/vi/3fJt-3O3bec/maxresdefault_live.jpg` → `'3fJt-3O3bec'`; `youtube.com/watch?v=-U--7tKsSQU` → `'-U--7tKsSQU'`; `youtu.be/t-kCPs2Epms` → `'t-kCPs2Epms'`; `youtube.com/live/AjWJk4x5mGw` → `'AjWJk4x5mGw'`; `https://brundage.com/webcam/snowcam.jpg`, `youtube.com/@SteamboatResort/streams`, `''`, `undefined` → `null`.
- [ ] Fail, implement, pass, commit.

### Task 2: Viewer plays streams; cams and links use it
**Files:** `nfopd.html` (`openViewer`, `tabCams`, viewer CSS and markup).
- [ ] `openViewer(src, cap, id?)`: with `id` and not desktop mode, put a titled iframe in `#vbody` and a "Open on YouTube" link in the bar. On the viewer's `close` event, empty `#vbody` and return focus to the element that opened it.
- [ ] Cams render as `<button class="cam-open">` around the image. YouTube cams get a play badge and pass `ytId(c.image)`.
- [ ] YouTube rows in the videos list become buttons that open the viewer, with an "on YouTube" link beside them. In desktop mode they stay links.
- [ ] Check locally at desktop and 375px (Tamarack Cams tab): the stream plays, Close stops it, keyboard works, axe is clean. `python3 build.py`, commit.

### Task 3: Ship
- [ ] Push and open the PR against `main`.
