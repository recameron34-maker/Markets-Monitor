#!/usr/bin/env node
// Applies the small edits that make the Markets Monitor page (built as a Claude
// artifact) correct at its Cloudflare Workers address. Safe to run any number of
// times: an edit that is already in place is skipped.
//
//   node scripts/hosting-edits.mjs <in.html> [out.html]   apply the edits (out defaults to in)
//   node scripts/hosting-edits.mjs --check <file.html>     exit 1 if any edit is missing
//
// scripts/publish.sh runs this on each new copy of the page before committing
// it to public/index.html, so the edits survive every update.
import { readFileSync, writeFileSync } from "node:fs";

export const PAGE_URL = "https://markets-monitor.recameron34.workers.dev";
const AI_LINE =
  "Compiled with AI assistance (Claude) from cited public sources. Informational only, not investment advice.";
// The page is public off claude.ai, so the "sign in to Claude" sentence goes.
const OLD_SIGNIN = " You need to be signed in to Claude in that browser.";
const NEW_SIGNIN = "";
// "Next update around …" in the masthead. The page now changes mostly through
// the gap updates committed to main at about 11 am, 4:30 pm and 8 pm CT; a new
// artifact brief, when there is one, arrives earlier than that, never later.
const SITE_SLOTS = 'const BRIEF_SLOTS=[[11,"11 am"],[16.5,"4:30 pm"],[20,"8 pm"]];';

// Link previews, icons and manifest. Rebuilt on every publish from the brief's
// own date and headline, so a shared link shows the current brief.
const HEAD_START = "<!--hosting-head-->";
const HEAD_END = "<!--/hosting-head-->";
const HEAD_RE = /<!--hosting-head-->[\s\S]*?<!--\/hosting-head-->/g;
const DEK = "Updated through the day: private markets, data centers, AI, oil, public markets and cyber attacks.";

function jsString(html, key) {
  const start = html.search(/const\s+TODAY\s*=\s*\{/);
  if (start < 0) return "";
  // Keys may be bare (date:"…") or quoted ("date":"…"); gap updates use either.
  const m = new RegExp(`(?:\\b${key}|"${key}")\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(html.slice(start, start + 4000));
  if (!m) return "";
  try {
    return JSON.parse(`"${m[1]}"`);
  } catch {
    return m[1];
  }
}

function attr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function headBlock(html) {
  const date = jsString(html, "date");
  const head = jsString(html, "head");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    : "";
  const title = day ? `Markets Monitor · ${day}` : "Markets Monitor";
  const desc = head ? `${head.replace(/[.\s]+$/, "")}. ${DEK}` : DEK;
  const img = `${PAGE_URL}/og.png`;
  return [
    HEAD_START,
    `<meta name="description" content="${attr(desc)}">`,
    `<meta name="theme-color" content="#25282a">`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    `<link rel="manifest" href="/manifest.webmanifest">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Markets Monitor">`,
    `<meta property="og:title" content="${attr(title)}">`,
    `<meta property="og:description" content="${attr(desc)}">`,
    `<meta property="og:url" content="${PAGE_URL}/">`,
    `<meta property="og:image" content="${img}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="Markets Monitor: a markets brief, updated through the day">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${attr(title)}">`,
    `<meta name="twitter:description" content="${attr(desc)}">`,
    `<meta name="twitter:image" content="${img}">`,
    HEAD_END,
  ].join("\n");
}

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
  {
    name: "next-update times match the update schedule (11 am, 4:30 pm, 8 pm CT)",
    done: (h) => !h.includes("const BRIEF_SLOTS=") || h.includes(SITE_SLOTS),
    apply: (h) => replaceOnce(h, /const BRIEF_SLOTS=\[[^;]*\];/g, SITE_SLOTS),
  },
  {
    name: "link-preview tags, icons and manifest in <head>, current to the brief",
    done: (h) => (h.match(HEAD_RE) || []).length === 1 && h.includes(headBlock(h)),
    apply: (h) => {
      const block = headBlock(h);
      if ((h.match(HEAD_RE) || []).length) return h.replace(HEAD_RE, () => block);
      // The page's own title is the first one: the cyber map's drawings have <title>s too.
      if (!/<title>[^<]*<\/title>/.test(h.slice(0, 8192))) throw new Error("no <title> near the top of the page");
      return h.replace("</title>", () => `</title>\n${block}`);
    },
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
