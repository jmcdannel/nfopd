// Tests ytId() in nfopd.html: the block between `// yt:pure-start` and `// yt:pure-end`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../nfopd.html', import.meta.url), 'utf8');
const block = page.match(/\/\/ yt:pure-start\n([\s\S]*?)\/\/ yt:pure-end/)?.[1];
const { ytId } = new Function(`${block}\nreturn { ytId };`)();

test('ytId reads thumbnail, watch, short and live URLs', () => {
  assert.equal(ytId('https://i.ytimg.com/vi/3fJt-3O3bec/maxresdefault_live.jpg'), '3fJt-3O3bec');
  assert.equal(ytId('https://www.youtube.com/watch?v=-U--7tKsSQU'), '-U--7tKsSQU');
  assert.equal(ytId('https://youtu.be/t-kCPs2Epms'), 't-kCPs2Epms');
  assert.equal(ytId('https://www.youtube.com/live/AjWJk4x5mGw'), 'AjWJk4x5mGw');
});
test('ytId is null for anything else', () => {
  for (const u of ['https://brundage.com/webcam/snowcam.jpg', 'https://www.youtube.com/@SteamboatResort/streams', '', undefined, 'https://evil.example/vi/3fJt-3O3bec/x.jpg'])
    assert.equal(ytId(u), null, String(u));
});
