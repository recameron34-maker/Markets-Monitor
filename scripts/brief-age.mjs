#!/usr/bin/env node
// Says whether one copy of the page carries a newer brief than another, by the
// date and time in each page's TODAY object (Chicago time).
//
//   node scripts/brief-age.mjs <candidate.html> <live.html>
//
// Exit 0: the candidate is newer. Exit 3: the candidate is the same age or
// older. Exit 2: the candidate has no readable brief time. Exit 4: the live page
// has none, so nothing should replace it until someone looks. Prints both times.
//
// publish.sh uses it so that a stale artifact never replaces newer content on
// main, such as the gap updates committed there directly.
import { readFileSync } from "node:fs";

function briefTime(file) {
  const html = readFileSync(file, "utf8");
  const at = html.search(/const\s+TODAY\s*=\s*\{/);
  if (at < 0) return null;
  const obj = html.slice(at, at + 6000);
  // Keys may be bare (date:"…") or quoted ("date":"…"); gap updates use either.
  const date = /(?:\bdate|"date")\s*:\s*"(\d{4}-\d{2}-\d{2})"/.exec(obj)?.[1];
  const asOf = /(?:\basOf|"asOf")\s*:\s*"([^"]*)"/.exec(obj)?.[1] ?? "";
  if (!date) return null;
  let mins = 0;
  const t = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b/i.exec(asOf);
  if (t) mins = ((+t[1] % 12) + (/p/i.test(t[3]) ? 12 : 0)) * 60 + +(t[2] || 0);
  else if (/morning/i.test(asOf)) mins = 7 * 60;
  else if (/midday|noon/i.test(asOf)) mins = 12 * 60;
  else if (/afternoon/i.test(asOf)) mins = 15 * 60;
  else if (/evening|night/i.test(asOf)) mins = 19 * 60;
  return { key: `${date} ${String(mins).padStart(4, "0")}`, label: `${date}, ${asOf || "no time"}` };
}

const [cand, live] = process.argv.slice(2);
if (!cand || !live) {
  console.error("usage: node scripts/brief-age.mjs <candidate.html> <live.html>");
  process.exit(2);
}
const c = briefTime(cand);
const l = briefTime(live);
if (!c) {
  console.error(`brief-age: no brief date in ${cand}`);
  process.exit(2);
}
if (!l) {
  console.error(`brief-age: candidate ${c.label}; no brief date found in ${live}`);
  process.exit(4);
}
const newer = c.key > l.key;
console.log(`brief-age: candidate ${c.label} vs live ${l.label}: ${newer ? "newer" : "not newer"}`);
process.exit(newer ? 0 : 3);
