// /api/push — powder alert signups.
//   GET     { key }: the public key a browser subscribes with, or null when no database is connected (alerts are then hidden)
//   POST    { sub, favs, min, tz }: save or update this device. A new device is sent a welcome message first, and is
//           saved only if its push service accepts it, so made-up signups never reach the database.
//   DELETE  { endpoint }: forget this device
// There are no accounts: the push address, which only the browser and its push service know, is the only identity.
const store = require('./_store');
const { send, gone } = require('./_push');
const { RBYID } = require('./_resorts');

const MAX_FAVS = 60, MAX_SUBS = 10000;
// Only the browsers' own push services, so a signup can't point this server at another address.
const PUSH_HOST = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)+push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/;

function pushUrl(s) {
  try { const u = new URL(s); return typeof s === 'string' && s.length < 2000 && u.protocol === 'https:' && !u.port && !u.username && PUSH_HOST.test(u.hostname) ? s : null; } catch { return null; }
}
const b64 = (s, bytes) => typeof s === 'string' && s.length < 200 && Buffer.from(s, 'base64url').length === bytes;
const zone = tz => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return typeof tz === 'string'; } catch { return false; } };

// The checked signup, or null.
function clean(b) {
  const endpoint = pushUrl(b?.sub?.endpoint), k = b?.sub?.keys, min = b?.min;
  if (!endpoint || !b64(k?.p256dh, 65) || !b64(k?.auth, 16) || !Array.isArray(b.favs) || b.favs.length > 500 || !Number.isInteger(min) || min < 1 || min > 24 || !zone(b.tz)) return null;
  return { sub: { endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }, favs: [...new Set(b.favs)].filter(id => typeof id === 'string' && Object.hasOwn(RBYID, id)).slice(0, MAX_FAVS), min, tz: b.tz };
}
async function body(req) {
  let s = '';
  for await (const c of req) { s += c; if (s.length > 40000) return null; }
  try { return JSON.parse(s); } catch { return null; }
}

module.exports = async (req, res) => {
  const reply = (status, v) => { res.statusCode = status; res.end(JSON.stringify(v)); };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!store.configured()) return req.method === 'GET' ? reply(200, { key: null }) : reply(503, { error: 'Alerts are not set up' });
  try {
    if (req.method === 'GET') return reply(200, { key: (await store.vapidKeys()).publicKey });
    if (req.method !== 'POST' && req.method !== 'DELETE') return reply(405, { error: 'Method not allowed' });
    const b = req.body && typeof req.body === 'object' ? req.body : await body(req); // Vercel parses JSON bodies; a plain Node server doesn't
    if (req.method === 'DELETE') {
      if (!pushUrl(b?.endpoint)) return reply(400, { error: 'Bad request' });
      await store.dropSub(store.idOf(b.endpoint));
      return reply(200, { ok: true });
    }
    const v = clean(b);
    if (!v) return reply(400, { error: 'Bad request' });
    const id = store.idOf(v.sub.endpoint);
    if (!(await store.getSub(id))) {
      if (await store.countSubs() >= MAX_SUBS) return reply(503, { error: 'Alerts are full right now' });
      try {
        await send(v.sub, { title: 'Powder alerts are on', body: `You'll hear from us on mornings when a favorite has ${v.min}" or more.`, url: '/#home', tag: 'powder-welcome' });
      } catch (e) {
        console.error('push welcome', e.statusCode || '', e.message);
        return reply(gone(e) ? 410 : 502, { error: "This device's push service refused the signup" });
      }
    }
    await store.saveSub(id, v);
    reply(200, { ok: true });
  } catch (e) {
    console.error('push', e.message);
    reply(502, { error: 'Alerts are unavailable right now' });
  }
};
module.exports.clean = clean;
