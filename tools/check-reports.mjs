// Opens NFOPD in headless Chrome, runs NFOPD.checkReports(), and prints a Markdown report.
// Writes the number of broken readers, plus run lists that went missing, to $GITHUB_OUTPUT (as `broken`) when run in GitHub Actions.
//   npm i --no-save playwright && npx playwright install chromium
//   NFOPD_URL=http://localhost:8765/ node tools/check-reports.mjs
import { chromium } from 'playwright';
import { appendFileSync } from 'node:fs';

const url = process.env.NFOPD_URL || 'https://nfopd.vercel.app/';
const browser = await chromium.launch();
let res;
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.NFOPD?.checkReports && NFOPD.Net?.mode && NFOPD.Net.mode !== 'starting', null, { timeout: 60000 });
  const mode = await page.evaluate(() => NFOPD.Net.mode);
  if (mode !== 'proxy') throw new Error(`The page is in ${mode} mode, so resort reports can't load`);
  res = await page.evaluate(() => NFOPD.checkReports());
} finally { await browser.close(); }

const bad = res.filter(x => x.status !== 'ok');
const lists = res.filter(x => x.runs || x.listsRuns), noList = lists.filter(x => !x.runs && x.status === 'ok');
const cell = t => String(t).replace(/\|/g, '/').replace(/\n/g, ' ');
const runRow = x => x.runs ? `| ${x.name} | ${x.runs.total} | ${x.runs.open} | ${x.runs.groomed} | ${x.runs.noLevel || ''} | ${cell(x.runs.at)}${x.runs.old ? ' (over a day old)' : ''} | ${cell(x.runs.sample.join(', '))} |` : `| ${x.name} | **none** | | | | | |`;
const row = x => `| [${x.name}](${x.source}) | ${x.kind} | ${x.status === 'error' ? 'fails: ' + x.error.replace(/\|/g, '/').replace(/\n/g, ' ') : 'loads but has no snow numbers'} |`;
const md = [
  `Checked ${res.length} resort snow report readers on ${url} at ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
  '',
  bad.length ? `**${bad.length} not working** (${bad.filter(x => x.kind === 'resort site').length} read resort websites directly, which usually means the site changed):` : '**All working.**',
  ...(bad.length ? ['', '| Resort | Reader | Problem |', '|---|---|---|', ...bad.map(row)] : []),
  '',
  ...(lists.length ? [`Run lists: ${lists.length - lists.filter(x => !x.runs).length} of ${lists.length} resorts.`, '', '| Resort | Runs | Open | Groomed | No difficulty | Updated | First runs |', '|---|---|---|---|---|---|---|', ...lists.map(runRow), ''] : []),
  `${res.length - bad.length} working. Resorts can be closed or between seasons, so an empty report isn't always a bug.`,
].join('\n');
console.log(md);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `broken=${bad.length + noList.length}\n`);
