// Draws one year of contributions from several GitHub accounts as assets/season.svg.
// Reads the public profile pages only: no token, and no repository names.
//   node season.mjs 2026 login another-login
import { writeFileSync } from 'node:fs';

const [year, ...LOGINS] = [Number(process.argv[2]), ...process.argv.slice(3)];
if (!year || !LOGINS.length) throw new Error('usage: node season.mjs <year> <login> [login...]');
const RAMP = ['#1c1c20', '#54121c', '#8c1826', '#c91f32', '#ff2438'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Counts by date, checked against the total GitHub prints above the graph. */
async function days(login) {
  const res = await fetch(`https://github.com/users/${login}/contributions?from=${year}-01-01&to=${year}-12-31`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${login}: HTTP ${res.status}`);
  const html = await res.text();
  const dates = new Map();
  for (const [td] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) dates.set(/\bid="([^"]+)"/.exec(td)[1], /data-date="([^"]+)"/.exec(td)[1]);
  const counts = new Map();
  for (const [, id, label] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)</g)) {
    const date = dates.get(id);
    if (date?.startsWith(`${year}-`)) counts.set(date, parseInt(label.replace(/,/g, ''), 10) || 0);
  }
  const total = Number(/<h2\b[^>]*>\s*([\d,]+)\s+contributions?/.exec(html)?.[1].replace(/,/g, ''));
  const sum = [...counts.values()].reduce((a, b) => a + b, 0);
  if (sum !== total) throw new Error(`${login}: days add up to ${sum}, GitHub says ${total}`);
  return { counts, total };
}

const accounts = await Promise.all(LOGINS.map(days));
const first = new Date(Date.UTC(year, 0, 1)), today = new Date().toISOString().slice(0, 10);
const STEP = 21, SIZE = 17, LEFT = 44, TOP = 72;
let cells = '', labels = '', busiest = { n: 0 };
for (let d = new Date(first); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate() + 1)) {
  const date = d.toISOString().slice(0, 10);
  const index = Math.round((d - first) / 864e5) + first.getUTCDay();
  const x = LEFT + Math.floor(index / 7) * STEP, y = TOP + (index % 7) * STEP;
  if (d.getUTCDate() === 1) labels += `<text x="${x}" y="${TOP - 20}">${MONTHS[d.getUTCMonth()]}</text>`;
  if (date > today) continue;
  const n = accounts.reduce((sum, a) => sum + (a.counts.get(date) ?? 0), 0);
  if (n > busiest.n) busiest = { n, date };
  const level = n === 0 ? 0 : n < 5 ? 1 : n < 12 ? 2 : n < 25 ? 3 : 4;
  cells += `<rect x="${x}" y="${y}" width="${SIZE}" height="${SIZE}" rx="3" fill="${RAMP[level]}"/>`;
}
const total = accounts.reduce((sum, a) => sum + a.total, 0);
writeFileSync(new URL('assets/season.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="250" viewBox="0 0 1200 250" role="img" aria-label="${total} contributions in ${year}"><rect width="1200" height="250" rx="16" fill="#0b0b0c"/><g fill="#a3a39c" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="18">${labels}</g>${cells}</svg>\n`);
console.log({ year, total, ...Object.fromEntries(LOGINS.map((l, i) => [l, accounts[i].total])), busiest });
