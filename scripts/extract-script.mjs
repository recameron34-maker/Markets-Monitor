#!/usr/bin/env node
// Prints the contents of every inline <script> in an HTML file, so it can be
// syntax-checked with `node --check`:
//
//   node scripts/extract-script.mjs public/index.html > /tmp/page.js && node --check /tmp/page.js
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/extract-script.mjs <file.html>");
  process.exit(2);
}
const html = readFileSync(file, "utf8");
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
if (!blocks.length) {
  console.error(`No inline <script> found in ${file}`);
  process.exit(1);
}
process.stdout.write(blocks.join("\n;\n"));
