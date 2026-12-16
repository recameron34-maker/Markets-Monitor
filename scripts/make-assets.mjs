#!/usr/bin/env node
// Builds the site's PNG images from public/favicon.svg and a template for the
// link-preview card. Run it only after changing the icon or the card; the PNGs
// are committed, so deploys don't need it.
//
//   node scripts/make-assets.mjs
//
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const svg = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
// Home-screen icons are square: iOS and Android round the corners themselves.
const square = svg.replace(/<rect width="64" height="64" rx="14"/, '<rect width="64" height="64"');
const out = (f) => new URL(`../public/${f}`, import.meta.url).pathname;

const DRIVERS = [
  ["Private markets", "#5c068c"],
  ["Data centers", "#008578"],
  ["AI", "#004f59"],
  ["Oil", "#25282a"],
  ["Public markets", "#46545f"],
  ["Cyber attacks", "#b45309"],
];

const card = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600;700&display=swap">
<style>
*{box-sizing:border-box}
body{margin:0;width:1200px;height:630px;background:#f4f4f4;color:#25282a;font-family:"Instrument Sans",Inter,system-ui,sans-serif;position:relative;overflow:hidden}
.band{height:18px;background:#25282a}
.main{padding:70px 72px 0}
.brand{display:flex;align-items:center;gap:30px}
.brand svg{width:112px;height:112px;flex:none}
h1{margin:0;font-size:112px;font-weight:700;letter-spacing:-.02em;line-height:1}
.rule{height:8px;background:#5bc2e7;margin:34px 0 30px}
p{margin:0;font-size:40px;line-height:1.3;color:#3d4245}
.tabs{position:absolute;left:72px;right:72px;bottom:72px;display:flex;gap:9px;flex-wrap:nowrap}
.tabs span{display:inline-flex;align-items:center;gap:9px;padding:11px 16px;border-radius:999px;background:#fff;font-size:22px;font-weight:600;border:2px solid #dcdfe1;white-space:nowrap}
.tabs i{width:16px;height:16px;border-radius:3px}
</style></head><body>
<div class="band"></div>
<div class="main">
  <div class="brand">${svg}<h1>Markets Monitor</h1></div>
  <div class="rule"></div>
  <p>A read on what is moving markets, updated through the day, with sources for every figure.</p>
</div>
<div class="tabs">${DRIVERS.map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [file, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${square}`);
  await page.screenshot({ path: out(file), omitBackground: true });
  console.log(`wrote public/${file}`);
}
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(card, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out("og.png") });
console.log("wrote public/og.png");
await browser.close();
