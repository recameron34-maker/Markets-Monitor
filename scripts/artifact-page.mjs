#!/usr/bin/env node
// Builds the next version of the claude.ai artifact from its current page.
//
//   node scripts/artifact-page.mjs <saved-artifact.html> <out.html>
//
// - refreshes the Cyber attacks tab with the newest CYBER briefs from scripts/cyber/,
//   and the page-fix styles from scripts/page-polish.mjs;
// - keeps the newest KEEP briefs of the other tabs, dropping an older one only if
//   public/index.html has it, so nothing leaves claude.ai before the site holds it;
// - drops source entries nothing on the page cites any more.
//
// It changes nothing else: the briefs it keeps, TODAY, SERIES, TAPE and the rest of
// the page's design stay as they are. Exit 0: <out.html> is written and should be published.
// Exit 3: the artifact is already up to date, nothing written. Anything else: failed.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cites, sources, tabs } from "./page-data.mjs";
import { refreshStyles } from "./page-polish.mjs";

const KEEP = 6;
const CYBER = 2;
const LIMIT = 1_000_000; // claude.ai serves a page whole up to about 1 MiB
const here = dirname(fileURLToPath(import.meta.url));
const [src, out] = process.argv.slice(2);
if (!src || !out || src === out) {
  console.error("usage: node scripts/artifact-page.mjs <saved-artifact.html> <out.html>");
  process.exit(2);
}
const fail = (msg) => {
  if (existsSync(out)) rmSync(out);
  console.error(`artifact-page: ${msg}`);
  process.exit(1);
};

const before = readFileSync(src, "utf8");
const was = tabs(before);
if (!was.some((t) => t.key === "cyber")) fail("the artifact has no Cyber attacks tab, so it was left alone");

copyFileSync(src, out);
const sitePage = join(here, "../public/index.html");
const log = execFileSync(process.execPath, [join(here, "cyber/add-cyber.mjs"), out, "--newest", String(CYBER), "--sources-from", sitePage], { encoding: "utf8" });
let html = readFileSync(out, "utf8");
const done = html === before ? [] : [log.trim().replace(/ \(\d+ bytes\)$/, "")];

const styled = refreshStyles(html);
if (styled !== html) {
  html = styled;
  done.push("page-fix styles refreshed");
}

const site = new Map(tabs(readFileSync(sitePage, "utf8")).map((t) => [t.key, new Set(t.briefs.items.map((b) => b.time))]));
for (const t of tabs(html).reverse()) {
  const list = t.briefs.items;
  if (t.key === "cyber" || list.length <= KEEP) continue;
  let n = list.length;
  while (n > KEEP && site.get(t.key)?.has(list[n - 1].time)) n--;
  if (n > KEEP) console.warn(`artifact-page: ${t.key} keeps ${n} briefs; the site does not have the one of ${list[n - 1].label}`);
  if (n === list.length) continue;
  html = html.slice(0, list[n - 1].at[1]) + html.slice(list.at(-1).at[1]);
  done.push(`${t.key} ${list.length} -> ${n} briefs`);
}

// Only tidy sources when something else changed: on its own it is not worth a new version.
if (done.length) {
  const { start, entries } = sources(html);
  const all = [...entries];
  const end = all.at(-1)[1].at[1];
  const rest = html.slice(0, start) + html.slice(end);
  const keep = all.filter(([k]) => cites(rest, k));
  if (keep.length < all.length) {
    html = `${html.slice(0, start + 1)}\n${keep.map(([, e]) => html.slice(...e.at)).join(",\n")}${html.slice(end)}`;
    done.push(`sources ${all.length} -> ${keep.length}`);
  }
}

if (!done.length) {
  rmSync(out);
  console.log("artifact-page: already up to date");
  process.exit(3);
}

// The newest brief of every other tab must come through untouched.
const now = new Map(tabs(html).map((t) => [t.key, t.briefs.items]));
for (const t of was) {
  if (t.key === "cyber") continue;
  if (now.get(t.key)?.[0]?.raw !== t.briefs.items[0]?.raw) fail(`the newest ${t.key} brief changed`);
}
const size = Buffer.byteLength(html);
if (size < 102400) fail(`only ${size} bytes`);
if (size > LIMIT) fail(`${size} bytes is over ${LIMIT}; keep fewer briefs (KEEP)`);
writeFileSync(out, html);
console.log(`artifact-page: ${done.join("; ")}; ${size} bytes`);
