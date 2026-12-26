#!/usr/bin/env node
// Adds (or refreshes) the Steve-maintained "Cyber attacks" section in a Markets Monitor page.
//
// Usage: node add-cyber.mjs <page.html> [--newest N] [--sources-from <older-page.html>]
// --newest N carries only the N newest briefs and the sources they cite (for the
// claude.ai artifact, which has to stay small; the site carries them all).
// --sources-from fills in a source the briefs still cite but cyber-brief.json no longer
// lists, from an older copy of the page (an update can rewrite that file without it).
// Data comes from cyber-brief.json beside this script (driver object + SRC entries).
// Panel renderer comes from cyber-panel.txt beside this script.
//
// Idempotent. The claude.ai artifact carries the section too (since Dec 22, 2026), but
// only as a copy: cyber-brief.json and cyber-panel.txt stay the source. A page that
// already has the section, whichever way its keys are quoted, gets its data and
// renderer refreshed from here, so a sync can never bring back an older copy.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { sources } from '../page-data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { values: opt, positionals: [pagePath] } = parseArgs({
  allowPositionals: true,
  options: { newest: { type: 'string' }, 'sources-from': { type: 'string' } },
});
const newest = opt.newest === undefined ? Infinity : Number(opt.newest);
if (!pagePath || !(newest >= 1)) { console.error('usage: node add-cyber.mjs <page.html> [--newest N] [--sources-from <older-page.html>]'); process.exit(2); }
const data = JSON.parse(fs.readFileSync(join(here, 'cyber-brief.json'), 'utf8'));
if (data.driver.briefs.length > newest) {
  data.driver.briefs = data.driver.briefs.slice(0, newest);
  const used = JSON.stringify(data.driver);
  data.src = Object.fromEntries(Object.entries(data.src).filter(([k]) => used.includes(`"${k}"`)));
}
const panelCode = fs.readFileSync(join(here, 'cyber-panel.txt'), 'utf8').trim();
let html = fs.readFileSync(pagePath, 'utf8');
const orig = html;
const done = [];

// String-aware bracket scanner: returns the index just past the bracket matching s[start].
function scanEnd(s, start) {
  const open = s[start];
  const close = open === '[' ? ']' : '}';
  let depth = 0, brace = 0, i = start, mode = null;
  const tpl = [];
  let esc = false;
  while (i < s.length) {
    const c = s[i];
    if (mode === '`') {
      if (esc) { esc = false; i++; continue; }
      if (c === '\\') { esc = true; i++; continue; }
      if (c === '`') { mode = null; i++; continue; }
      if (c === '$' && s[i + 1] === '{') { brace++; tpl.push(brace); mode = null; i += 2; continue; }
      i++; continue;
    }
    if (mode === "'" || mode === '"') {
      if (esc) { esc = false; i++; continue; }
      if (c === '\\') { esc = true; i++; continue; }
      if (c === mode) mode = null;
      i++; continue;
    }
    if (c === "'" || c === '"' || c === '`') { mode = c; i++; continue; }
    if (c === '{') { brace++; if (open === '{') depth++; i++; continue; }
    if (c === '}') {
      if (tpl.length && brace === tpl[tpl.length - 1]) { tpl.pop(); brace--; mode = '`'; i++; continue; }
      brace--;
      if (open === '{') { depth--; if (depth === 0) return i + 1; }
      i++; continue;
    }
    if (open === '[' && c === '[') { depth++; i++; continue; }
    if (open === '[' && c === ']') { depth--; if (depth === 0) return i + 1; i++; continue; }
    i++;
  }
  return -1;
}

// 1) SRC entries (skip any already present)
const fresh = Object.entries(data.src).filter(([k]) => !html.includes(`${k}:`) && !html.includes(`"${k}":`));
if (fresh.length) {
  const at = html.indexOf('const SRC={');
  if (at < 0) { console.error('cyber: SRC anchor not found'); process.exit(1); }
  const ins = fresh.map(([k, v]) => `${k}:${JSON.stringify(v)}`).join(',') + ',';
  html = html.slice(0, at + 'const SRC={'.length) + ins + html.slice(at + 'const SRC={'.length);
  done.push(`SRC +${fresh.length}`);
}

// 2) Driver object: insert into DRIVERS, or replace the one already there
const driverJson = JSON.stringify(data.driver);
const dAt = html.indexOf('const DRIVERS=[');
if (dAt < 0) { console.error('cyber: DRIVERS anchor not found'); process.exit(1); }
const arrStart = dAt + 'const DRIVERS='.length;
const arrEnd = scanEnd(html, arrStart);
if (arrEnd < 0) { console.error('cyber: DRIVERS array scan failed'); process.exit(1); }
// Walk the array's top-level elements (key order in the stored JSON is not stable,
// so locate the cyber element by scanning each object, not by key position).
let cyberSpan = null;
{
  let i = arrStart + 1;
  while (i < arrEnd - 1) {
    while (i < arrEnd - 1 && /[\s,]/.test(html[i])) i++;
    if (html[i] !== '{') break;
    const end = scanEnd(html, i);
    if (end < 0) { console.error('cyber: driver element scan failed'); process.exit(1); }
    if (/[{,\s]"?key"?\s*:\s*"cyber"/.test(html.slice(i, end))) { cyberSpan = [i, end]; break; }
    i = end;
  }
}
if (cyberSpan) {
  if (html.slice(...cyberSpan) !== driverJson) {
    html = html.slice(0, cyberSpan[0]) + driverJson + html.slice(cyberSpan[1]);
    done.push('driver refreshed');
  }
} else {
  html = html.slice(0, arrEnd - 1) + ',' + driverJson + html.slice(arrEnd - 1);
  done.push('driver added');
}

// 2b) Tab order: cyber goes last
if (!html.includes('"pub","cyber"')) {
  if (!html.includes('DRIVER_ORDER=["pm","dc","ai","oil","pub"]')) { console.error('cyber: DRIVER_ORDER anchor not found'); process.exit(1); }
  html = html.replace('DRIVER_ORDER=["pm","dc","ai","oil","pub"]', 'DRIVER_ORDER=["pm","dc","ai","oil","pub","cyber"]');
  done.push('DRIVER_ORDER');
}

// 3) COL entry
if (!html.includes('cyber:"var(--cyber)"')) {
  if (!html.includes('dc:"var(--dc)"}')) { console.error('cyber: COL anchor not found'); process.exit(1); }
  html = html.replace('dc:"var(--dc)"}', 'dc:"var(--dc)",cyber:"var(--cyber)"}');
  done.push('COL');
}

// 4) CSS variable in every theme block that defines --pm
if (!html.includes('--cyber:')) {
  html = html.replace(/(--pm:#[0-9a-fA-F]{3,6};)/g, '$1 --cyber:#b45309;');
  done.push('CSS var');
}

// 5) ART illustration
if (!html.includes('cyber:`<svg')) {
  const anchor = '\n};\nconst CAT_ART=';
  const at = html.indexOf(anchor);
  if (at < 0 || html[at - 1] !== '`') { console.error('cyber: ART anchor not found'); process.exit(1); }
  const svg = '<svg viewBox="0 0 320 180" role="img" aria-label="Illustration: a radar sweep crossing a network, with a shield"><g fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="105" cy="92" r="26" opacity=".45"/><circle cx="105" cy="92" r="52" opacity=".3"/><circle cx="105" cy="92" r="78" opacity=".18"/></g><path d="M105 92 L178 32 A78 78 0 0 1 183 92 Z" fill="currentColor" opacity=".16"/><g fill="currentColor"><circle cx="82" cy="66" r="4"/><circle cx="138" cy="112" r="4" opacity=".8"/><circle cx="66" cy="118" r="3.5" opacity=".6"/><circle cx="150" cy="58" r="3.5" opacity=".7"/><circle cx="105" cy="92" r="4.5"/></g><g transform="translate(216 44)"><path d="M32 0 L58 10 V34 C58 58 48 74 32 84 C16 74 6 58 6 34 V10 Z" fill="none" stroke="currentColor" stroke-width="3" opacity=".9"/><path d="M21 34 l8 8 l15 -16" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></g><path d="M14 168h292" stroke="currentColor" opacity=".5"/></svg>';
  html = html.slice(0, at) + ',\n cyber:`' + svg + '`' + html.slice(at);
  done.push('ART');
}

// 6) PANELS renderer
if (!html.includes('cyber(b){')) {
  if (!html.includes('const PANELS={')) { console.error('cyber: PANELS anchor not found'); process.exit(1); }
  html = html.replace('const PANELS={', () => 'const PANELS={\n' + panelCode + ',\n');
  done.push('PANELS');
} else if (!html.includes(panelCode)) {
  const at = html.indexOf('cyber(b){', html.indexOf('const PANELS={'));
  const end = at < 0 ? -1 : scanEnd(html, at + 'cyber(b)'.length);
  if (end < 0) { console.error('cyber: PANELS renderer scan failed'); process.exit(1); }
  html = html.slice(0, at) + panelCode + html.slice(end);
  done.push('PANELS refreshed');
}

// 7) Copy touch-ups (guarded)
const copies = [
  ['across all five tabs, soonest first', 'across all six tabs, soonest first'],
  ['could move any of the five', 'could move any of the six'],
  ['">All five<', '">All six<'],
  ['AI, oil, and public markets.', 'AI, oil, public markets, and cyber attacks.'],
  ['Keyboard: 1–6 switch views', 'Keyboard: 1–7 switch views'],
];
for (const [a, b] of copies) if (html.includes(a)) { html = html.split(a).join(b); done.push('copy'); }

// 8) Every source a cyber story cites needs an entry in the page's SRC: the page
// leaves out a link it cannot resolve. Entries belong in cyber-brief.json's "src";
// one missing there is carried over from the older page, and if that has not got it
// either, say so here.
const cited = new Set();
(function walk(v, k) {
  if (Array.isArray(v)) v.forEach((x) => (typeof x === 'string' ? (k === 's' || k === 'src') && cited.add(x) : walk(x, k)));
  else if (v && typeof v === 'object') for (const q in v) walk(v[q], q);
})(data.driver.briefs);
const have = sources(html);
let lost = [...cited].filter((k) => !have.entries.has(k));
if (lost.length && opt['sources-from']) {
  const older = fs.readFileSync(opt['sources-from'], 'utf8');
  const from = sources(older).entries;
  const found = lost.filter((k) => from.has(k));
  if (found.length) {
    const ins = found.map((k) => older.slice(...from.get(k).at)).join(',') + ',';
    html = html.slice(0, have.start + 1) + ins + html.slice(have.start + 1);
    lost = lost.filter((k) => !from.has(k));
    done.push(`SRC +${found.length} from the older page`);
  }
}
if (lost.length) console.warn(`cyber: WARNING, ${lost.length} cited source(s) have no entry: ${lost.join(', ')}`);

if (html !== orig) fs.writeFileSync(pagePath, html);
console.log('cyber: ' + (done.length ? done.join(', ') : 'no changes') + ` (${html.length} bytes)`);
