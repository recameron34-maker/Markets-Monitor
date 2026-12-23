#!/usr/bin/env node
// Keeps the site's older briefs when the artifact no longer carries them.
//
//   node scripts/keep-history.mjs <page.html> <previous.html>
//
// The claude.ai artifact holds only the newest briefs of each tab, so it stays
// under the size claude.ai serves in one piece. The site has no such limit: this
// appends to each tab of <page.html> the briefs in <previous.html> that are older
// than the oldest one the page has, up to KEEP in all, with the sources they cite.
// Cyber attacks is left out: its history lives in scripts/cyber/cyber-brief.json.
import { readFileSync, writeFileSync } from "node:fs";
import { cites, sources, tabs } from "./page-data.mjs";

const KEEP = 14;
const [page, previous] = process.argv.slice(2);
if (!page || !previous) {
  console.error("usage: node scripts/keep-history.mjs <page.html> <previous.html>");
  process.exit(2);
}
let html = readFileSync(page, "utf8");
const old = readFileSync(previous, "utf8");
const oldTabs = new Map(tabs(old).map((t) => [t.key, t.briefs.items]));

const done = [];
let carried = "";
// Last tab first, so the positions of the tabs still to do stay right.
for (const t of tabs(html).reverse()) {
  const have = t.briefs.items;
  if (t.key === "cyber" || !have.length) continue;
  const oldest = have.map((b) => b.time).sort()[0];
  const add = (oldTabs.get(t.key) ?? [])
    .filter((b) => b.time < oldest)
    .sort((a, b) => (a.time < b.time ? 1 : -1))
    .slice(0, Math.max(0, KEEP - have.length));
  if (!add.length) continue;
  const at = have.at(-1).at[1];
  const txt = add.map((b) => `,\n${b.raw}`).join("");
  html = html.slice(0, at) + txt + html.slice(at);
  carried += txt;
  done.unshift(`${t.key} +${add.length}`);
}

if (carried) {
  const from = sources(old).entries;
  const { start, entries } = sources(html);
  const add = [...from].filter(([k]) => !entries.has(k) && cites(carried, k)).map(([, e]) => old.slice(...e.at));
  if (add.length) {
    html = `${html.slice(0, start + 1)}${add.join(",")},${html.slice(start + 1)}`;
    done.push(`sources +${add.length}`);
  }
  writeFileSync(page, html);
}
console.log(`keep-history: ${done.length ? done.join(", ") : "nothing to carry over"}`);
