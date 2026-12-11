#!/usr/bin/env node
// Refreshes the Cyber attacks map data in cyber-brief.json from live OSINT feeds:
//   - Blocklist.de "all" list: servers reported for attacking others (last ~48h)
//   - Emerging Threats compromised-IP list (Proofpoint): known compromised hosts
// IPs are sampled evenly, geolocated via the ip-api batch endpoint, aggregated by
// country, and written into driver.briefs[0].map. Campaign arcs already in the JSON
// are preserved (they come from the brief's own incident reporting, not the feeds).
//
// Usage: node refresh-map.mjs [path-to-cyber-brief.json]
// Exits non-zero without touching the file if the feeds or geolocation fail, so a
// failed refresh never wipes the previous map.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const jsonPath = process.argv[2] || join(here, 'cyber-brief.json');
const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const brief = data.driver.briefs[0];

const FEEDS = [
  { key: 'atk', url: 'https://lists.blocklist.de/lists/all.txt', take: 150 },
  { key: 'cmp', url: 'https://rules.emergingthreats.net/blockrules/compromised-ips.txt', take: 70 },
];
const ipRe = /^\d{1,3}(\.\d{1,3}){3}$/;

async function getText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'markets-monitor-cyber-map/1.0' } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

const seen = new Set();
const jobs = []; // {ip, kind}
const listed = {};
for (const feed of FEEDS) {
  const txt = await getText(feed.url);
  const ips = txt.split(/\r?\n/).map(s => s.trim()).filter(s => ipRe.test(s) && !seen.has(s));
  ips.forEach(ip => seen.add(ip));
  listed[feed.key] = ips.length;
  const step = Math.max(1, Math.floor(ips.length / feed.take));
  for (let i = 0; i < ips.length && jobs.filter(j => j.k === feed.key).length < feed.take; i += step) {
    jobs.push({ ip: ips[i], k: feed.key });
  }
}
if (jobs.length < 40) { console.error('refresh-map: too few IPs sampled:', jobs.length); process.exit(1); }

const sightings = [];
for (let i = 0; i < jobs.length; i += 100) {
  const batch = jobs.slice(i, i + 100);
  const r = await fetch('http://ip-api.com/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batch.map(j => ({ query: j.ip, fields: 'status,lat,lon,country,countryCode' }))),
  });
  if (!r.ok) { console.error('refresh-map: ip-api HTTP', r.status); process.exit(1); }
  const res = await r.json();
  res.forEach((g, k) => {
    if (g.status === 'success') sightings.push({ a: +g.lat.toFixed(1), o: +g.lon.toFixed(1), k: batch[k].k, c: g.countryCode, n: g.country });
  });
}
if (sightings.length < 40) { console.error('refresh-map: too few geolocated:', sightings.length); process.exit(1); }

const byCountry = {};
for (const s of sightings) byCountry[s.n] = (byCountry[s.n] || 0) + 1;
const origins = Object.entries(byCountry).sort((a, b) => b[1] - a[1]).slice(0, 6);

const now = new Date();
const asOf = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }).format(now)
  + ', ' + new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }).format(now).toLowerCase() + ' CT';

const campaigns = (brief.map && brief.map.campaigns) || [
  { f: [31, 104], t: [39.5, -98.5], l: 'Storm-0940 (China-aligned) → US M365 tenants, via ConnectWise' },
  { f: [32, 54], t: [39.5, -98.5], l: 'STRUVITE / TURNTAG (Iran) → US water & industry controllers' },
  { f: [40, 127], t: [39.5, -98.5], l: 'Graphalgo (DPRK) → Terraform Registry users' },
  { f: [32, 54], t: [26.5, 52], l: 'Suspected Iran → energy tankers, Gulf' },
];

brief.map = {
  asOf,
  take: 'Each point is a server currently reported for attacking others, or a known compromised host — open-source sightings, geolocated by IP. Arcs are the state campaigns tracked in this brief. Suspected activity, not confirmed attacks; points refresh with every update.',
  src: ['cyber_blocklist', 'cyber_et'],
  listed,
  plotted: sightings.length,
  origins,
  campaigns,
  sightings: sightings.map(({ a, o, k, c }) => ({ a, o, k, c })),
};
fs.writeFileSync(jsonPath, JSON.stringify(data));
console.log(`refresh-map: ${sightings.length} sightings plotted (blocklist.de ${listed.atk} listed, ET ${listed.cmp} listed) as of ${asOf}; top origins: ${origins.map(([n, c]) => `${n} ${c}`).join(', ')}`);
