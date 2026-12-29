// The signup store over a plain Redis connection (REDIS_URL), against a small stand-in server that speaks its protocol.
// To run it against a real, empty server instead: TEST_REDIS_URL=redis://127.0.0.1:6379 node --test tests/store.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { createRequire } from 'node:module';
const store = createRequire(import.meta.url)('../api/_store.js');

const REAL = process.env.TEST_REDIS_URL;
const subs = new Map(), keys = new Map(), sockets = new Set();
let connections = 0;
const bulk = v => (v == null ? '$-1\r\n' : `$${Buffer.byteLength(v)}\r\n${v}\r\n`), int = n => `:${n}\r\n`;
const list = a => `*${a.length}\r\n${a.map(bulk).join('')}`;
function answer([cmd, k, ...a]) {
  switch (cmd.toUpperCase()) {
    case 'HSET': { const n = subs.has(a[0]) ? 0 : 1; subs.set(a[0], a[1]); return int(n); }
    case 'HGET': return bulk(subs.get(a[0]));
    case 'HDEL': return int(+subs.delete(a[0]));
    case 'HLEN': return int(subs.size);
    case 'HGETALL': return list([...subs].flat());
    case 'GET': return bulk(keys.get(k));
    case 'DEL': return int(+keys.delete(k));
    case 'SET': if (a.includes('NX') && keys.has(k)) return bulk(null); keys.set(k, a[0]); return '+OK\r\n';
    default: return '+OK\r\n'; // the client's own greeting
  }
}
// The first whole command in buf as [args, rest], or null. A command is *<count>, then $<length> and the text for each part.
function next(buf) {
  const head = buf.match(/^\*(\d+)\r\n/); if (!head) return null;
  let i = head[0].length; const args = [];
  while (args.length < +head[1]) {
    const m = buf.slice(i).match(/^\$(\d+)\r\n/); if (!m) return null;
    const from = i + m[0].length, to = from + Number(m[1]); if (buf.length < to + 2) return null;
    args.push(buf.slice(from, to)); i = to + 2;
  }
  return [args, buf.slice(i)];
}
const server = net.createServer(s => {
  let buf = '';
  connections++; sockets.add(s);
  s.on('close', () => sockets.delete(s)); s.on('error', () => {});
  s.on('data', d => { buf += d; for (let c = next(buf); c; c = next(buf)) { buf = c[1]; s.write(answer(c[0])); } });
}).listen(0, '127.0.0.1');
await once(server, 'listening');
for (const k of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) process.env[k] = '';
process.env.REDIS_URL = REAL || `redis://127.0.0.1:${server.address().port}`;
test.after(() => { store.disconnect(); server.close(); });

test('REDIS_URL alone is enough', () => assert.equal(store.configured(), true));
test('signups are saved, listed and dropped', async () => {
  const v = { sub: { endpoint: 'https://fcm.googleapis.com/x' }, favs: ['tamarack'], min: 6, tz: 'America/Boise' };
  await store.saveSub('a', v);
  await store.saveSub('b', { ...v, min: 9 });
  assert.deepEqual(await store.getSub('a'), v);
  assert.equal(await store.getSub('zzz'), null);
  assert.equal(await store.countSubs(), 2);
  assert.deepEqual((await store.allSubs()).map(s => [s.id, s.min]).sort(), [['a', 6], ['b', 9]]);
  await store.dropSub('a');
  await store.dropSub('b');
  assert.deepEqual(await store.allSubs(), []);
});
test('one alert a day: only one of several claims wins, and a release frees it', async () => {
  const got = await Promise.all([1, 2, 3].map(() => store.claim('2027-01-10', 'a')));
  assert.equal(got.filter(Boolean).length, 1);
  await store.release('2027-01-10', 'a');
  assert.equal(await store.claim('2027-01-10', 'a'), true);
});
test('the signing key is kept in the database', async () => {
  assert.equal(Buffer.from((await store.vapidKeys()).publicKey, 'base64url').length, 65);
});
test('one connection is shared, and replaced after sitting idle or dropping', { skip: !!REAL }, async t => {
  assert.equal(connections, 1);
  t.mock.method(Date, 'now', () => 9e12);
  assert.equal(await store.countSubs(), 0);
  assert.equal(connections, 2);
  for (const s of sockets) s.destroy();
  await new Promise(r => setTimeout(r, 100));
  assert.equal(await store.countSubs(), 0);
  assert.equal(connections, 3);
});
