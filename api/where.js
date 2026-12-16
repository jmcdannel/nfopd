// GET /api/where — the visitor's approximate location, from the IP-location headers Vercel adds to every request.
// Used only to list the nearest resorts without a permission prompt. Nothing is stored or logged, and the answer
// is per-visitor, so it must never be cached at the edge.
module.exports = (req, res) => {
  const h = k => { const v = req.headers['x-vercel-ip-' + k]; return typeof v === 'string' && v ? v : null; };
  const lat = Number(h('latitude')), lon = Number(h('longitude'));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!h('latitude') || !h('longitude') || !Number.isFinite(lat) || !Number.isFinite(lon)) return res.end('{}');
  const out = { lat, lon };
  const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
  if (h('city')) out.city = dec(h('city'));
  if (h('country-region')) out.region = h('country-region');
  if (h('country')) out.country = h('country');
  res.end(JSON.stringify(out));
};
