#!/usr/bin/env node
// Small fixes the hosted site keeps on top of the page's own code. They are
// already in public/index.html, and publish.sh re-applies them after every
// artifact sync (after hosting-edits and the cyber section), so a new brief
// from the artifact never drops them. Gap updates only change the data lines,
// so they keep them too.
//
//   node scripts/page-polish.mjs <page.html>           apply
//   node scripts/page-polish.mjs --check <page.html>   exit 1 if any fix is missing
//
// Each fix is a guarded, idempotent replacement. If the page's code has changed
// so that neither the old nor the new text is there, the fix is skipped with a
// note rather than forced, and --check does not fail on it.
import { readFileSync, writeFileSync } from "node:fs";

const CSS_START = "/*page-polish*/";
const CSS_END = "/*/page-polish*/";
// Overview: six driver cards read as two rows of three, or one row of six on wide screens.
const CSS =
  CSS_START +
  "@media (min-width:700px){.ov-art:has(>a:nth-child(6):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}}" +
  "@media (min-width:1100px){.ov-art:has(>a:nth-child(6):last-child){grid-template-columns:repeat(6,minmax(0,1fr))}}" +
  // Cyber attacks: the page's own colour rules only name its five original tabs,
  // so give the sixth its orange accent (lighter in dark mode).
  ":root{--cyber-hi:#9a4207}" +
  '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--cyber-hi:#f0a35c}}' +
  ':root[data-theme="dark"]{--cyber-hi:#f0a35c}' +
  'body[data-drv="cyber"]{--accent:var(--cyber-hi)}' +
  // Overview figures are sometimes phrases, Cyber's often: let them wrap instead of
  // running off the page.
  '.drow .drf dd{white-space:normal;overflow-wrap:break-word;line-height:1.2}' +
  '.drow[href="#cyber-attacks"] .drf dd{white-space:normal;max-width:62%;line-height:1.2;overflow-wrap:break-word}' +
  // The category icon sits in the AI-read box, so it goes when the box does.
  'body[data-drv="cyber"] .rk-b:not(:has(.why)) .rk-art{display:none}' +
  CSS_END;

export const FIXES = [
  {
    name: "masthead line",
    from: '"A twice-daily read on what is moving markets:',
    to: '"A read on what is moving markets, updated through the day:',
  },
  {
    name: "next-update line",
    from: "nx.textContent=`Next brief around ${",
    to: "nx.textContent=`Next update around ${",
  },
  {
    name: "late-update note",
    from: 'ag.title="Later than usual: a new brief normally lands twice a day"',
    to: 'ag.title="Later than usual: the page normally updates several times a day"',
  },
  {
    // The first section of each tab opens by default; the top-stories section
    // opens too when it is not first (Cyber attacks leads with its map).
    name: "top stories open",
    from: '{const f=$("#panel details.sx");if(f)f.open=true}',
    to: '{const f=$("#panel details.sx");if(f)f.open=true;const t=$(\'#panel section[id$="-top"]>details.sx\');if(t)t.open=true}',
  },
  {
    // Cyber map: full width, cropped to the inhabited latitudes, pannable on
    // phones (starting centred on Europe, where most sightings are); country
    // counts and campaigns sit side by side underneath.
    name: "cyber map layout",
    panel: true,
    from:
      'const body=`<div class="grid2"><div class="card"><div class="card-top"><h3>Sightings as of ${esc(M.asOf)}</h3></div><svg viewBox="0 0 1440 720" role="img" aria-label="World map of suspected cyber activity" style="width:100%;height:auto;display:block;color:var(--ink)"><path d="${land}" fill="currentColor" fill-opacity=".30"/>${arcs}${pts}</svg>',
    to:
      'const body=`<div class="card"><div class="card-top"><h3>Sightings as of ${esc(M.asOf)}</h3></div><div id="cy-mapw" style="overflow-x:auto;overscroll-behavior-x:contain"><svg viewBox="0 20 1440 570" role="img" aria-label="World map of suspected cyber activity" style="width:100%;min-width:560px;height:auto;display:block;color:var(--ink)"><path d="${land}" fill="currentColor" fill-opacity=".30"/>${arcs}${pts}</svg></div>',
    pair: "cyber map side panel",
  },
  {
    name: "cyber map side panel",
    panel: true,
    from:
      '<div class="card"><h3>Top sighting origins in this pull</h3>${stats(M.origins.map(o=>({v:String(o[1]),l:o[0],s:"sightings in sample"})))}<h3 style="margin-top:18px">Campaigns on the map</h3>${tlHTML(M.campaigns.map(c=>({d:"Brief",tone:"data",tag:"State",t:c.l,s:[]})))}</div></div>`;',
    to:
      '<div class="grid2 even"><div class="card"><h3>Sightings by country in this sample</h3>${stats(M.origins.map(o=>({v:String(o[1]),l:o[0],s:""})))}</div><div class="card"><h3>State campaigns drawn as arcs</h3><ul class="bul">${M.campaigns.map(c=>`<li>${esc(c.l)}</li>`).join("")}</ul></div></div>`;mounts.push(()=>{const w=$("#cy-mapw");if(w&&w.scrollWidth>w.clientWidth)w.scrollLeft=w.scrollWidth*.555-w.clientWidth/2});',
    pair: "cyber map layout",
  },
  {
    // Some cyber stories arrive without an AI read: leave the box out rather
    // than print "undefined".
    name: "cyber AI read only when written",
    panel: true,
    from: '<p>${esc(x.t)}</p><p class="why"><b>AI read:</b> ${esc(x.why)}</p>',
    to: '<p>${esc(x.t)}</p>${x.why?`<p class="why"><b>AI read:</b> ${esc(x.why)}</p>`:""}',
  },
  {
    // The earliest cyber briefs have tiles with only a label and a figure.
    // Without a detail line or a section to open, show just those two.
    name: "tiles without a detail line",
    from: 'data-to="${t.to}"><span class="k">',
    to: 'data-to="${t.to||""}"${t.to?"":" disabled"}><span class="k">',
    pair: "tile detail line",
  },
  {
    name: "tile detail line",
    from: '<span class="sub">${esc(t.sub)}</span><span class="go">See detail →</span></button>`',
    to: '${t.sub?`<span class="sub">${esc(t.sub)}</span>`:""}${t.to?`<span class="go">See detail →</span>`:""}</button>`',
    pair: "tiles without a detail line",
  },
];

const has = (s, t) => s.includes(t);

// A fix is done when its new text is there and its old text is gone.
function state(text, f) {
  if (has(text, f.to) && !has(text, f.from)) return "done";
  if (has(text, f.from)) return "todo";
  return "gone";
}

export function polish(text, { panelOnly = false } = {}) {
  const notes = [];
  let out = text;
  const fixes = FIXES.filter((f) => !panelOnly || f.panel);
  const st = Object.fromEntries(fixes.map((f) => [f.name, state(out, f)]));
  for (const f of fixes) {
    if (st[f.name] !== "todo") continue;
    // Paired fixes open and close the same markup: apply both or neither.
    if (f.pair && st[f.pair] === "gone") {
      notes.push(`${f.name}: skipped (its pair is not in this page)`);
      st[f.name] = "gone";
      continue;
    }
    out = out.split(f.from).join(f.to);
    notes.push(`${f.name}: applied`);
  }
  for (const f of fixes) if (st[f.name] === "gone") notes.push(`${f.name}: not in this page, left alone`);
  if (!panelOnly) {
    const block = new RegExp(`${escapeRe(CSS_START)}[\\s\\S]*?${escapeRe(CSS_END)}\\n?`, "g");
    const cleaned = out.replace(block, "");
    // The page's own stylesheet, after its <title>: claude.ai wraps the page in a head and a
    // small <style> of its own, and rebuilds those on publish.
    const at = cleaned.indexOf("</style>", Math.max(0, cleaned.indexOf("</title>")));
    if (at < 0) notes.push("overview grid: no stylesheet found, left alone");
    else {
      const next = cleaned.slice(0, at) + CSS + "\n" + cleaned.slice(at);
      if (next !== out) notes.push("overview grid: applied");
      out = next;
    }
  }
  return { out, notes };
}

// Brings a copy that already has the style block (the claude.ai artifact) up to date
// with this one, and leaves any other page alone.
export function refreshStyles(text) {
  const block = new RegExp(`${escapeRe(CSS_START)}[\\s\\S]*?${escapeRe(CSS_END)}`);
  return text.replace(block, () => CSS);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const check = args[0] === "--check";
  const file = check ? args[1] : args[0];
  if (!file) {
    console.error("usage: node scripts/page-polish.mjs [--check] <page.html>");
    process.exit(2);
  }
  const text = readFileSync(file, "utf8");
  const { out, notes } = polish(text);
  if (check) {
    const missing = notes.filter((n) => n.endsWith(": applied"));
    if (missing.length) {
      console.error(`page-polish: missing in ${file}: ${missing.map((n) => n.replace(": applied", "")).join(", ")}`);
      process.exit(1);
    }
    console.log(`page-polish: all fixes present in ${file}`);
  } else {
    if (out !== text) writeFileSync(file, out);
    console.log(`page-polish: ${notes.length ? notes.join("; ") : "nothing to do"}`);
  }
}
