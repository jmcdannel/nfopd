// Sends one notification to one device. sw.js shows it.
const store = require('./_store');

async function send(sub, msg) {
  const webpush = await import('web-push');
  const { publicKey, privateKey } = await store.vapidKeys();
  await webpush.sendNotification(sub, JSON.stringify(msg), {
    vapidDetails: { subject: 'https://nfopd.vercel.app', publicKey, privateKey }, // Apple refuses a made-up contact address
    TTL: 6 * 3600, // a phone that stays off past midday doesn't get this morning's alert
    urgency: 'high', timeout: 10000,
  });
}
// The push service says this device unsubscribed or removed the app.
const gone = e => e?.statusCode === 404 || e?.statusCode === 410;

module.exports = { send, gone };
