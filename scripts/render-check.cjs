#!/usr/bin/env node
// Opens a copy of the page in Chromium and checks that every tab renders.
//
//   node scripts/render-check.cjs <page.html>
//
// Each tab, on a phone and a desktop, in light and dark, then every brief in every
// tab's picker. Fails on a script error, "undefined" or "NaN" on screen, or a tab
// with no real content. Text that runs off the side is only a warning: it should be
// fixed, but it is no reason to hold back a brief. Needs Playwright.
const { readFileSync } = require("node:fs");
const { chromium } = require("playwright");

const ROUTES = ["today", "private-markets", "data-centers", "ai", "oil", "public-markets", "cyber-attacks"];
const VIEWS = [[390, "light"], [390, "dark"], [1280, "light"], [1280, "dark"]];
const URL = "https://page.test/";
const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/render-check.cjs <page.html>");
  process.exit(2);
}
const body = readFileSync(file);
const bad = new Set();
const warn = new Set();
let views = 0;
let briefs = 0;

function look() {
  const panel = document.querySelector("#panel");
  panel.querySelectorAll("details").forEach((d) => (d.open = true));
  const W = document.documentElement.clientWidth;
  const t = panel.innerText;
  const off = [...panel.querySelectorAll("h2,h3,.why,.tile .big,.drf dd")].find((e) => e.getBoundingClientRect().right > W + 1);
  return {
    bad: [
      t.length < 500 && `only ${t.length} characters`,
      /\bundefined\b|\bNaN\b/.test(t) && `"${/.{0,30}(?:\bundefined\b|\bNaN\b).{0,30}/.exec(t)[0]}"`,
    ].filter(Boolean),
    warn: [
      document.documentElement.scrollWidth > W + 1 && "scrolls sideways",
      off && `runs off the side: "${off.textContent.slice(0, 40)}"`,
    ].filter(Boolean),
  };
}

async function view(browser, width, colorScheme) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme });
  await ctx.route("**/*", (r) => (r.request().url().split("#")[0] === URL ? r.fulfill({ body, contentType: "text/html" }) : r.abort()));
  for (const route of ROUTES) {
    const page = await ctx.newPage();
    const at = `#${route} ${width}px ${colorScheme}: `;
    const note = (r, which = "") => {
      r.bad.forEach((x) => bad.add(at + which + x));
      r.warn.forEach((x) => warn.add(at + which + x));
    };
    page.on("pageerror", (e) => bad.add(at + e.message));
    await page.goto(`${URL}#${route}`);
    await page.waitForTimeout(500);
    note(await page.evaluate(look));
    const where = await page.evaluate(() => location.hash.slice(1));
    if (where && where !== route) bad.add(`${at}opened #${where} instead`);
    views++;
    if (width === 390 && colorScheme === "light" && route !== "today") {
      const n = await page.evaluate(() => document.querySelector("#arch-s")?.options.length ?? 0);
      if (!n) bad.add(`${at}no brief picker`);
      for (let i = 0; i < n; i++) {
        await page.selectOption("#arch-s", { index: i });
        await page.waitForTimeout(120);
        briefs++;
        note(await page.evaluate(look), `brief ${i + 1}: `);
      }
    }
    await page.close();
  }
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(VIEWS.map(([w, c]) => view(browser, w, c)));
  await browser.close();
  warn.forEach((w) => console.warn(`render-check: layout warning, ${w}`));
  bad.forEach((b) => console.error(`render-check: FAILED, ${b}`));
  console.log(`render-check: ${views} views and ${briefs} briefs checked, ${bad.size} failure(s), ${warn.size} layout warning(s)`);
  process.exit(bad.size ? 1 : 0);
})().catch((e) => {
  console.error(`render-check: ${e.message}`);
  process.exit(1);
});
