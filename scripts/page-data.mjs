// Reads the page's data objects (SRC and DRIVERS) as text, without running them,
// so other scripts can move whole briefs and source entries between two copies of
// the page exactly as they were written. Keys may be bare (date:) or quoted
// ("date":); the artifact and the gap updates each use both.

// Index just past the bracket that matches the one at s[start].
export function scan(s, start) {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") i = endOfString(s, i) - 1;
    else if (c === "/" && s[i + 1] === "*") i = s.indexOf("*/", i + 2) + 1 || s.length;
    else if (c === "/" && s[i + 1] === "/") i = s.indexOf("\n", i) < 0 ? s.length : s.indexOf("\n", i);
    else if (c === "[" || c === "{" || c === "(") depth++;
    else if ((c === "]" || c === "}" || c === ")") && --depth === 0) return i + 1;
  }
  throw new Error(`no closing bracket for the one at ${start}`);
}

function endOfString(s, i) {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === "\\") j++;
    else if (s[j] === q) return j + 1;
  }
  throw new Error(`no closing quote for the one at ${i}`);
}

// Spans [from, to] of the top-level items in the array or object at s[start].
export function items(s, start) {
  const end = scan(s, start) - 1;
  const out = [];
  let from = start + 1;
  const push = (to) => {
    let a = from;
    let b = to;
    for (;;) {
      while (a < b && /\s/.test(s[a])) a++;
      if (s.startsWith("/*", a)) a = s.indexOf("*/", a) + 2;
      else if (s.startsWith("//", a)) a = s.indexOf("\n", a) + 1;
      else break;
    }
    while (b > a && /\s/.test(s[b - 1])) b--;
    if (b > a) out.push([a, b]);
    from = to + 1;
  };
  for (let i = start + 1; i < end; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") i = endOfString(s, i) - 1;
    else if (c === "[" || c === "{" || c === "(") i = scan(s, i) - 1;
    else if (c === ",") push(i);
  }
  push(end);
  return out;
}

// Map of key -> { at: [from, to] of "key: value", val: start of the value }.
export function entries(s, start) {
  const out = new Map();
  for (const at of items(s, start)) {
    const m = /^(?:"([^"]+)"|'([^']+)'|([\w$]+))\s*:\s*/.exec(s.slice(at[0], at[0] + 300));
    if (m) out.set(m[1] ?? m[2] ?? m[3], { at, val: at[0] + m[0].length });
  }
  return out;
}

function text(s, e) {
  if (!e || !/["']/.test(s[e.val])) return "";
  return s.slice(e.val + 1, endOfString(s, e.val) - 1);
}

// Sortable "YYYY-MM-DD MMMM" (minutes past midnight, Chicago) for a brief's date and asOf.
export function timeKey(date, asOf = "") {
  let mins = 0;
  const t = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b/i.exec(asOf);
  if (t) mins = ((+t[1] % 12) + (/p/i.test(t[3]) ? 12 : 0)) * 60 + +(t[2] || 0);
  else if (/morning/i.test(asOf)) mins = 7 * 60;
  else if (/midday|noon/i.test(asOf)) mins = 12 * 60;
  else if (/afternoon/i.test(asOf)) mins = 15 * 60;
  else if (/evening|night/i.test(asOf)) mins = 19 * 60;
  return `${date} ${String(mins).padStart(4, "0")}`;
}

// Where SRC's opening bracket is, and its entries.
export function sources(html) {
  const start = open(html, "SRC", "{");
  return { start, entries: entries(html, start) };
}

// One entry per tab: { key, briefs: { start, items: [{ at, raw, time, label }] } }, newest first.
export function tabs(html) {
  const start = open(html, "DRIVERS", "[");
  return items(html, start).map(([a]) => {
    const d = entries(html, a);
    const list = d.get("briefs");
    if (!list || html[list.val] !== "[") throw new Error(`tab "${text(html, d.get("key"))}" has no list of briefs`);
    return {
      key: text(html, d.get("key")),
      briefs: {
        start: list.val,
        items: items(html, list.val).map((at) => {
          const b = entries(html, at[0]);
          const date = text(html, b.get("date"));
          const asOf = text(html, b.get("asOf"));
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("a brief has no readable date");
          return { at, raw: html.slice(...at), time: timeKey(date, asOf), label: `${date}, ${asOf}` };
        }),
      },
    };
  });
}

function open(html, name, bracket) {
  const m = new RegExp(`const\\s+${name}\\s*=\\s*\\${bracket}`).exec(html);
  if (!m) throw new Error(`const ${name} not found`);
  return m.index + m[0].length - 1;
}

// Is this source key used anywhere in the text (a brief, a chart point, a ticker entry)?
export const cites = (txt, key) => txt.includes(`"${key}"`) || txt.includes(`'${key}'`);
