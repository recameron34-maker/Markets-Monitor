// Serves the Markets Monitor page and its icons. Every file is bundled into the
// Worker (see "rules" in wrangler.jsonc), so a deploy is a single script upload.
import html from "../public/index.html";
import favicon from "../public/favicon.svg";
import manifest from "../public/manifest.webmanifest";
import appleIcon from "../public/apple-touch-icon.png";
import icon192 from "../public/icon-192.png";
import icon512 from "../public/icon-512.png";
import ogImage from "../public/og.png";

const PAGE = ["text/html; charset=utf-8", "public, max-age=0, must-revalidate"];
const DAY = "public, max-age=86400";

const FILES = {
  "/": [html, ...PAGE],
  "/index.html": [html, ...PAGE],
  "/favicon.svg": [favicon, "image/svg+xml", DAY],
  "/favicon.ico": [icon192, "image/png", DAY],
  "/apple-touch-icon.png": [appleIcon, "image/png", DAY],
  "/apple-touch-icon-precomposed.png": [appleIcon, "image/png", DAY],
  "/icon-192.png": [icon192, "image/png", DAY],
  "/icon-512.png": [icon512, "image/png", DAY],
  "/og.png": [ogImage, "image/png", "public, max-age=3600"],
  "/manifest.webmanifest": [manifest, "application/manifest+json", DAY],
};

export default {
  async fetch(request) {
    const file = FILES[new URL(request.url).pathname];
    if (!file) return new Response("Not found", { status: 404 });
    const [body, type, cache] = file;
    return new Response(body, { headers: { "content-type": type, "cache-control": cache } });
  },
};
