#!/usr/bin/env node
// Applies the small edits that make the Markets Monitor page (built as a Claude
// artifact) correct at its Cloudflare Workers address. Safe to run any number of
// times: an edit that is already in place is skipped.
//
//   node scripts/hosting-edits.mjs <in.html> [out.html]   apply the edits (out defaults to in)
//   node scripts/hosting-edits.mjs --check <file.html>     exit 1 if any edit is missing
//
// The scheduled brief runs this on its edited copy of the page before
// committing it to public/index.html, so the edits survive every update.
import { readFileSync, writeFileSync } from "node:fs";

export const PAGE_URL = "https://markets-monitor.recameron34.workers.dev";
const AI_LINE =
  "Compiled with AI assistance (Claude) from cited public sources. Informational only, not investment advice.";
// The page is public off claude.ai, so the "sign in to Claude" sentence goes.
const OLD_SIGNIN = " You need to be signed in to Claude in that browser.";
const NEW_SIGNIN = "";

const EDITS = [
  {
    name: `PAGE_URL is ${PAGE_URL}`,
    done: (h) => h.includes(`const PAGE_URL="${PAGE_URL}";`),
    apply: (h) => replaceOnce(h, /const PAGE_URL="[^"]*";/g, `const PAGE_URL="${PAGE_URL}";`),
  },
  {
    name: "AI-assistance line in the footer",
    done: (h) => h.includes(`<span>${AI_LINE}</span>`),
    apply: (h) => replaceOnce(h, /<\/footer>`/g, `<span>${AI_LINE}</span></footer>\``),
  },
  {
    name: "home-screen note no longer says to sign in to Claude",
    done: (h) => !h.includes(OLD_SIGNIN),
    apply: (h) => replaceOnce(h, new RegExp(escapeRe(OLD_SIGNIN), "g"), NEW_SIGNIN),
  },
];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceOnce(html, re, replacement) {
  const n = (html.match(re) || []).length;
  if (n !== 1) throw new Error(`expected exactly one match for ${re}, found ${n}`);
  return html.replace(re, () => replacement);
}

const args = process.argv.slice(2);
if (args[0] === "--check") {
  const html = readFileSync(args[1], "utf8");
  const missing = EDITS.filter((e) => !e.done(html)).map((e) => e.name);
  if (missing.length) {
    console.error(`Missing hosting edits in ${args[1]}:\n- ${missing.join("\n- ")}`);
    console.error("Fix: node scripts/hosting-edits.mjs " + args[1]);
    process.exit(1);
  }
  console.log(`All ${EDITS.length} hosting edits present in ${args[1]}`);
} else if (args.length >= 1 && args.length <= 2) {
  let html = readFileSync(args[0], "utf8");
  for (const e of EDITS) {
    if (e.done(html)) {
      console.log(`ok (already) ${e.name}`);
    } else {
      html = e.apply(html);
      console.log(`applied      ${e.name}`);
    }
  }
  writeFileSync(args[1] || args[0], html);
} else {
  console.error("usage: node scripts/hosting-edits.mjs <in.html> [out.html] | --check <file.html>");
  process.exit(2);
}
