// The powder alert job. vercel.json runs it every half hour as a private scheduled function: it has no public URL.
// The rules are in _alerts.js.
const store = require('./_store');
const { run } = require('./_alerts');
const { send, gone } = require('./_push');
const { cached } = require('./_cache');
const { computeNow } = require('./_snow');

module.exports = async (req, res) => {
  if (req.headers['ce-type'] !== 'com.vercel.schedule.v1beta') { res.statusCode = 404; return res.end(); }
  if (!store.configured()) return res.end('No database connected');
  const count = await run({ store, send, gone, cached, computeNow });
  console.log('alerts', JSON.stringify(count));
  if (count.failed) res.statusCode = 500; // shows as a failed run in Vercel; the next run retries
  res.end(JSON.stringify(count));
};
