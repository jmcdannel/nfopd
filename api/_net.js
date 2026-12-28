// Fetching for the resort report readers when they run on the server (api/_resorts.js).
// The same two calls the page's own Net offers them.
const UA = 'NFOPD/1.0 (No Friends On Powder Days snow app; https://github.com/jmcdannel/nfopd)';
const Net = {
  async text(url, opt = {}) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: opt.accept || '*/*' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
    return r.text();
  },
  async json(url, opt) { return JSON.parse(await Net.text(url, opt)); },
};
module.exports = { Net };
