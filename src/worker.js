// Serves the Markets Monitor page. The HTML is bundled into the Worker as text
// (see "rules" in wrangler.jsonc), so a deploy is a single script upload.
import html from "../public/index.html";

export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/" && pathname !== "/index.html") {
      return new Response("Not found", { status: 404 });
    }
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=0, must-revalidate",
      },
    });
  },
};
