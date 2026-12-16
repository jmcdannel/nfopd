# YouTube live streams in the app (design)

Date: 2026-12-16 · Branch: `feat/youtube-player` (from `main`) · Size: small change · Approved by Josh ("go on the youtube work").

## Why
Josh wants to see Tamarack's live cams moving without leaving NFOPD. Today a YouTube cam thumbnail opens a still image, and the "live stream" links open YouTube in a new tab.

## Approaches
1. **Play the stream in the existing pop-up viewer (chosen).** It reuses the viewer, works for every resort whose cams are YouTube streams (about 20), and needs no new dependency.
2. Play the stream inline in the cam grid. Rejected: several autoplaying players on one page is heavy on phones and data.
3. Keep linking out. This is today's behavior, and it's what Josh asked to change.

## Design
- Tapping a YouTube cam's thumbnail opens the viewer with the live stream instead of the still.
  - It uses the privacy-enhanced player (`youtube-nocookie.com/embed/<id>`), starts muted, and plays in place on phones (`playsinline`).
  - Closing the viewer removes the player, which stops playback.
- The viewer bar shows a small "Open on YouTube" link as a backup.
- In the "Live video and panoramas" list, YouTube stream links open in the viewer too, each with a small "on YouTube" link beside it.
- Other cams keep opening the still image as today.
- Desktop app: it may block embedded players, so there YouTube links keep opening YouTube.
- Accessibility: cam images become buttons (today they're click-only images), labelled "Play <cam> live stream" or "Enlarge <cam>". The player iframe gets a title.

## Left to the builder
- The play badge's look on YouTube thumbnails, in the style of the page.
