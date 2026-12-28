// Powder alert signups, kept in Redis over its REST API (Upstash, added from the Vercel Marketplace, which sets the
// two variables below). With no database connected, configured() is false and the page doesn't offer alerts.
//
//   <prefix>:subs          hash: id -> { sub: { endpoint, keys }, favs, min, tz }
//   <prefix>:vapid         the key pair that signs this site's pushes, made on first use
//   <prefix>:sent:<day>:<id>   set once a device has had its alert for that day; expires after two days
// The prefix holds the Vercel environment, so a preview deployment never messages the live site's subscribers.
const crypto = require('crypto');

const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const configured = () => !!(url() && token());
const key = k => `nfopd:${process.env.VERCEL_ENV || 'development'}:${k}`;

async function redis(...cmd) {
  const r = await fetch(url(), { method: 'POST', headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd.map(String)), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Redis ${cmd[0]}: ${j.error || r.status}`);
  return j.result;
}

// A subscription is known by the hash of its push address; the address itself is the secret.
const idOf = endpoint => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
const parse = s => { try { return JSON.parse(s); } catch { return null; } };

const getSub = async id => parse(await redis('HGET', key('subs'), id));
const saveSub = (id, v) => redis('HSET', key('subs'), id, JSON.stringify(v));
const dropSub = id => redis('HDEL', key('subs'), id);
const countSubs = () => redis('HLEN', key('subs'));
async function allSubs() {
  const flat = await redis('HGETALL', key('subs')) || [], out = [];
  for (let i = 0; i < flat.length; i += 2) { const v = parse(flat[i + 1]); if (v) out.push({ id: flat[i], ...v }); }
  return out;
}
// True for the first caller only, so overlapping or repeated runs can't send twice. release() lets a failed send try again.
const claim = async (day, id) => await redis('SET', key(`sent:${day}:${id}`), 1, 'NX', 'EX', 172800) === 'OK';
const release = (day, id) => redis('DEL', key(`sent:${day}:${id}`));

let vapid = null;
async function vapidKeys() {
  if (vapid) return vapid;
  let saved = await redis('GET', key('vapid'));
  if (!saved) {
    const webpush = await import('web-push');
    await redis('SET', key('vapid'), JSON.stringify(webpush.generateVAPIDKeys()), 'NX'); // NX: two first visitors agree on one pair
    saved = await redis('GET', key('vapid'));
  }
  return (vapid = JSON.parse(saved));
}

module.exports = { configured, idOf, getSub, saveSub, dropSub, countSubs, allSubs, claim, release, vapidKeys };
