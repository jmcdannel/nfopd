// Powder alerts: who gets one, what it says, signups, and the scheduled job end to end against a stand-in Redis.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
const require = createRequire(import.meta.url);

// A stand-in for Upstash's REST API with the handful of commands _store.js uses.
const H = new Map(), KV = new Map();
const redis = http.createServer(async (req, res) => {
  let s = ''; for await (const c of req) s += c;
  const [cmd, k, ...a] = JSON.parse(s), h = H.get(k) || H.set(k, new Map()).get(k);
  const result = { HGET: () => h.get(a[0]) ?? null, HSET: () => { const n = h.has(a[0]) ? 0 : 1; h.set(a[0], a[1]); return n; }, HDEL: () => +h.delete(a[0]), HLEN: () => h.size, HGETALL: () => [...h].flat(),
    GET: () => KV.get(k) ?? null, DEL: () => +KV.delete(k), SET: () => (a.includes('NX') && KV.has(k) ? null : (KV.set(k, a[0]), 'OK')) }[cmd]();
  res.end(JSON.stringify(req.headers.authorization === 'Bearer t' ? { result } : { error: 'unauthorized' }));
}).listen(0, '127.0.0.1');
await once(redis, 'listening');
test.after(() => redis.close());
const REDIS = `http://127.0.0.1:${redis.address().port}`;

const store = require('../api/_store.js'), pusher = require('../api/_push.js');
let sent = [], sendFails = null;
pusher.send = async (sub, msg) => { if (sendFails) throw sendFails; sent.push({ to: sub.endpoint, ...msg }); }; // before push.js picks it up
const push = require('../api/push.js');
const { run, message, facts, due, localTime } = require('../api/_alerts.js');
const { computeNow } = require('../api/_snow.js');
const { RBYID, readReport, REPORTS } = require('../api/_resorts.js');

const on = () => { process.env.KV_REST_API_URL = REDIS; process.env.KV_REST_API_TOKEN = 't'; };
const reset = () => { H.clear(); KV.clear(); sent = []; sendFails = null; on(); };
const b64 = n => crypto.randomBytes(n).toString('base64url');
const signup = (o = {}) => ({ sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/' + b64(12), keys: { p256dh: b64(65), auth: b64(16) } }, favs: ['tamarack'], min: 6, tz: 'America/Boise', ...o });
async function call(method, b) {
  const req = Object.assign(Readable.from(b === undefined ? [] : [Buffer.from(JSON.stringify(b))]), { method, headers: {}, url: '/api/push' });
  const res = { statusCode: 200, setHeader() {}, end(x) { this.text = x; } };
  await push(req, res); return { status: res.statusCode, json: JSON.parse(res.text) };
}
const subs = () => H.get('nfopd:development:subs') || new Map();

test('no database: alerts are not offered and signups are refused', async () => {
  delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
  assert.deepEqual((await call('GET')).json, { key: null });
  assert.equal((await call('POST', signup())).status, 503);
});
test('the signing key is made once and stays the same', async () => {
  reset();
  const a = (await call('GET')).json.key;
  assert.equal(Buffer.from(a, 'base64url').length, 65);
  assert.equal((await call('GET')).json.key, a);
});
test('signup: welcome once, update without another, then forget', async () => {
  reset();
  const s = signup({ favs: ['tamarack', 'tamarack', 'nope', 'constructor', 7] });
  assert.equal((await call('POST', s)).status, 200);
  assert.equal(sent.length, 1);
  assert.deepEqual(JSON.parse([...subs().values()][0]).favs, ['tamarack']);
  assert.equal((await call('POST', { ...s, min: 9 })).status, 200);
  assert.equal(sent.length, 1);
  assert.equal(subs().size, 1);
  assert.equal(JSON.parse([...subs().values()][0]).min, 9);
  assert.equal((await call('DELETE', { endpoint: s.sub.endpoint })).status, 200);
  assert.equal(subs().size, 0);
});
test('signup: refused addresses and bad values never reach the database', async () => {
  reset();
  const at = endpoint => signup({ sub: { ...signup().sub, endpoint } });
  for (const b of [undefined, {}, at('http://fcm.googleapis.com/x'), at('https://169.254.169.254/x'), at('https://evil.com/fcm.googleapis.com'), at('https://fcm.googleapis.com.evil.com/x'), at('https://evilpush.apple.com/x'),
    at('https://fcm.googleapis.com:8080/x'), at('https://a@fcm.googleapis.com/x'), signup({ min: 0 }), signup({ min: '6' }), signup({ tz: 'Mars/Base' }), signup({ tz: 5 }), signup({ favs: 'tamarack' })]) assert.equal((await call('POST', b)).status, 400, JSON.stringify(b)?.slice(0, 90));
  for (const h of ['web.push.apple.com', 'updates.push.services.mozilla.com', 'wns2-by3p.notify.windows.com']) assert.ok(push.clean(at(`https://${h}/x`)), h);
  sendFails = Object.assign(new Error('gone'), { statusCode: 410 });
  assert.equal((await call('POST', signup())).status, 410);
  assert.equal(subs().size, 0);
});

test('devices are checked from 6 to 9 am where they are', () => {
  const at = (utc, tz) => due({ tz }, Date.parse(utc));
  assert.equal(at('2027-01-10T12:59:00Z', 'America/Boise'), false);
  assert.equal(at('2027-01-10T13:00:00Z', 'America/Boise'), true);
  assert.equal(at('2027-01-10T15:59:00Z', 'America/Boise'), true);
  assert.equal(at('2027-01-10T16:00:00Z', 'America/Boise'), false);
  assert.deepEqual(localTime(Date.parse('2027-01-10T21:30:00Z'), 'Asia/Tokyo'), { day: '2027-01-11', hour: 6 });
  assert.equal(localTime(Date.parse('2027-01-10T07:10:00Z'), 'America/Boise').hour, 0);
});
test('a reported total needs some support from the models', () => {
  const next = { gfs: 1 };
  assert.equal(facts({ new24: 8 }, { past: { gfs: 0, nbm: 2 }, next }).fell, 8);
  assert.equal(facts({ new24: 8 }, { past: { gfs: 0, nbm: 0.4 }, next }).fell, null);
  assert.equal(facts({ new24: 8 }, { past: {}, next }).fell, null);
  assert.deepEqual(facts(null, { past: { gfs: 9 }, next: {} }), { fell: null, coming: null });
});
test('the forecast is the page blend: highest and lowest dropped, trial models ignored', () => {
  assert.equal(facts(null, { past: {}, next: { gfs: 40, gem: 0, ecmwf: 6, icon: 6, rrfs: 90 } }).coming, 6);
});
test('what the notification says', () => {
  const sub = { favs: ['tamarack', 'brundage', 'schweitzer'], min: 6 };
  assert.equal(message(sub, { tamarack: { fell: 5, coming: 5.9 } }, 'd'), null);
  const one = message(sub, { tamarack: { fell: 8, coming: 3 }, brundage: { fell: null, coming: null } }, 'd');
  assert.deepEqual(one, { title: 'Powder day', body: 'Tamarack Resort: 8" new, 3" more expected in the next 24 hours', url: '/#tamarack', tag: 'powder-d' });
  const two = message(sub, { tamarack: { fell: 6, coming: 0 }, schweitzer: { fell: null, coming: 11.4 } }, 'd');
  assert.equal(two.title, 'Powder on the way');
  assert.equal(two.body, `${RBYID.schweitzer.name}: 11" expected in the next 24 hours\nTamarack Resort: 6" new`);
  assert.equal(two.url, '/#home');
  const old = message({ favs: ['kelly-canyon-ski-resort', 'kelly-canyon'], min: 6 }, { 'kelly-canyon': { fell: 7, coming: 0 } }, 'd');
  assert.deepEqual([old.body, old.url], ['Kelly Canyon: 7" new', '/#kelly-canyon'], 'a device signed up with an old id still hears, once');
});
test('last and next 24 hours come from the clock, in inches of snow', async t => {
  const now = Date.parse('2027-01-10T13:00:00Z'), time = Array.from({ length: 120 }, (_, i) => new Date(Date.parse('2027-01-08T00:00:00Z') + i * 36e5).toISOString().slice(0, 16));
  const hourly = { time, precipitation_gfs_seamless: time.map(x => (Date.parse(x + 'Z') > now ? 0.05 : 0.01)), temperature_2m_gfs_seamless: time.map(() => 20), wet_bulb_temperature_2m_gfs_seamless: time.map(() => 18),
    precipitation_ncep_hrrr_conus: time.map((x, i) => (i < 65 ? 0.01 : null)), temperature_2m_ncep_hrrr_conus: time.map(() => 20) };
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ hourly })));
  const [r] = await computeNow({ lat: [44], lon: [-116], elev: [2300] }, now);
  assert.deepEqual(r, { past: { gfs: 2.4, hrrr: 2.4 }, next: { gfs: 12 } });
});

const NOW = Date.parse('2027-01-10T13:05:00Z');
const sources = o => ({ now: NOW, store, send: pusher.send, gone: pusher.gone, log() {}, cached: async (k, ttl, fn) => ({ value: await fn(), stale: false }), read: async () => ({ new24: 8 }),
  computeNow: async q => q.lat.map(() => ({ past: { gfs: 7 }, next: { gfs: 2 } })), ...o });
test('the job: one alert a day, only where it is morning, and dead devices are dropped', async () => {
  reset();
  const boise = signup(), tokyo = signup({ tz: 'Asia/Tokyo' }), high = signup({ min: 12 }), none = signup({ favs: [] });
  for (const s of [boise, tokyo, high, none]) await call('POST', s);
  sent = [];
  assert.deepEqual(await run(sources()), { due: 2, sent: 1, removed: 0, failed: 0 });
  assert.equal(sent[0].to, boise.sub.endpoint);
  await Promise.all([run(sources()), run(sources({ now: NOW + 18e5 }))]);
  assert.equal(sent.length, 1);
  sendFails = Object.assign(new Error('gone'), { statusCode: 410 });
  assert.equal((await run(sources({ now: NOW + 864e5 }))).removed, 1);
  assert.equal(subs().size, 3);
});
test('the job: a failed send or missing models is tried again on the next run', async () => {
  reset(); await call('POST', signup()); sent = [];
  assert.equal((await run(sources({ computeNow: async () => { throw new Error('429'); } }))).sent, 0);
  sendFails = Object.assign(new Error('busy'), { statusCode: 503 });
  assert.equal((await run(sources())).failed, 1);
  sendFails = null;
  assert.equal((await run(sources())).sent, 1);
});
test('the job: a report that will not load leaves the forecast to decide', async () => {
  reset(); await call('POST', signup()); sent = [];
  await run(sources({ read: async () => { throw new Error('500'); }, computeNow: async q => q.lat.map(() => ({ past: { gfs: 0 }, next: { gfs: 7 } })) }));
  assert.match(sent[0].body, /^Tamarack Resort: 7" expected/);
});
test("the job: yesterday's report, still up this morning, is not new snow", async () => {
  reset(); await call('POST', signup()); sent = [];
  const at = (h, v) => run(sources({ now: NOW + h * 36e5, read: async () => ({ new24: 8, ...v }) }));
  assert.equal((await at(0, { season: 100, updated: 'Jan 10, 5:45 AM' })).sent, 1);
  assert.equal((await at(24, { season: 100, base: 61, updated: 'Jan 10, 6:59 PM' })).sent, 0); // only the time and the settled base changed
  assert.equal((await at(24.5, { season: 108, updated: 'Jan 11, 6:30 AM' })).sent, 1); // the new report arrives
  assert.equal((await at(48, { updated: 'Jan 12' })).sent, 1); // no season total: the timestamp decides
  assert.equal((await at(72, { updated: 'Jan 12' })).sent, 0);
  assert.equal((await at(72.5, {})).sent, 1); // nothing to tell it apart by: believed
});
test('the job: a report posted after the alerts end is known the next morning', async () => {
  reset(); await call('POST', signup()); sent = [];
  const at = (h, season) => run(sources({ now: NOW + h * 36e5, read: async () => ({ new24: 8, season }) }));
  assert.deepEqual(await at(5, 100), { due: 0, sent: 0, removed: 0, failed: 0 }); // 11 am: noted, nobody is alerted
  assert.equal((await at(24, 100)).sent, 0);
  assert.equal((await at(24.5, 108)).sent, 1);
});
test('the job answers only the scheduler', async () => {
  const res = { statusCode: 200, end() {} };
  await require('../api/alerts.js')({ headers: {} }, res);
  assert.equal(res.statusCode, 404);
});
test("the page's report readers run on the server", async t => {
  const html = '<!doctype html><html><head></head><body><div class="sr-summary"><ul><li class="sr-stat"><span class="sr-stat__label">24 hrs summit</span><b class="sr-stat__value">9"</b></li></ul></div></body></html>';
  t.mock.method(globalThis, 'fetch', async () => new Response(html));
  assert.equal((await readReport(REPORTS.tamarack)).new24, 9);
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ snow: { last24: 25.4 }, status: { openFlag: 1 } })));
  assert.equal((await readReport(REPORTS['magic-mountain'])).new24, 10);
});
