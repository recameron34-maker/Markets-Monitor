# Markets Monitor

A market brief for a private equity team, updated through the day: private markets, data centers, AI, oil, public markets and cyber attacks, each read for its impact on private markets. The whole app is one self-contained HTML file, `public/index.html`, with inline CSS and JavaScript. All of its content lives in the JavaScript objects `SRC`, `SERIES`, `DRIVERS`, `TAPE` and `TODAY`. It loads nothing from outside except Google Fonts, and it has no build step.

Views (hash routes): Overview `#today`, Private markets `#private-markets`, Data centers `#data-centers`, AI `#ai`, Oil `#oil`, Public markets `#public-markets`, Cyber attacks `#cyber-attacks`.

Compiled with AI assistance (Claude) from cited public sources. Informational only, not investment advice.

## Where it lives

| | |
|---|---|
| Production | https://markets-monitor.recameron34.workers.dev (public, no sign-in) |
| Hosting | Cloudflare Worker `markets-monitor`, free plan |
| Source of the content | gap updates committed to `main` (Steve), and the claude.ai artifact "Markets Monitor", updated by a scheduled Claude task |
| Source of the site | this repository |

## How it deploys

`src/worker.js` serves `public/index.html` and the site's small files: the icon (`favicon.svg`), the home-screen icons (`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`), the link-preview image (`og.png`) and `manifest.webmanifest`. Any other path returns 404. Wrangler bundles all of them into the Worker (see `rules` in `wrangler.jsonc`), so deploying is one command:

```bash
npx wrangler deploy
```

It needs a Cloudflare API token in `CLOUDFLARE_API_TOKEN`. The Worker's `name` in `wrangler.jsonc` must match the Worker in the dashboard. Preview URLs are off (`"preview_urls": false`), so the address above is the only copy.

To roll back, open the Cloudflare dashboard, go to Workers & Pages, then `markets-monitor`, then Deployments, and deploy an earlier version. Or `git revert` the bad commit and run `scripts/publish.sh` on the page you want.

## How it updates

The page changes in two ways.

**Gap updates (Steve).** Commits titled "Gap update … from Steve" edit `public/index.html` on `main` directly, at about 11 am, 4:30 pm and 8 pm Central. They change only the data lines (`SRC`, `SERIES`, `DRIVERS`, `TAPE`, `TODAY` and the link-preview tags), never the page's code. The Cyber attacks tab is Steve's too: its data is kept in `scripts/cyber/cyber-brief.json`, its renderer in `scripts/cyber/cyber-panel.txt`, and `scripts/cyber/refresh-map.mjs` refreshes the activity map from open-source feeds. The claude.ai artifact carries a short copy of the tab, its two newest briefs (see "Back to claude.ai" below). The files here stay the source: each sync puts the full tab from them on the site, so the site never goes back to an older one. Cloudflare deploys each push to `main`.

**Artifact briefs.** A Claude scheduled task, "Markets Monitor brief (morning + midday)", researches the news at 6:47 am and 12:47 pm Central and publishes the refreshed page to the claude.ai artifact. A second task, "Markets Monitor site sync", runs at 7:52 am and 1:52 pm Central; a brief that finishes later than that waits for the next run. It saves the artifact's current page and runs:

```bash
scripts/publish.sh path/to/saved-artifact.html "Sync brief from artifact <version>"
```

`scripts/publish.sh`:

1. stops if the artifact's brief (the date and time in its `TODAY`) is not newer than the one on `main` (`scripts/brief-age.mjs`), so a stale artifact never replaces gap updates; `FORCE_PUBLISH=1` skips this,
2. applies the hosting edits (`scripts/hosting-edits.mjs`),
3. keeps the site's older briefs that the artifact no longer carries, up to 14 per tab, with their sources (`scripts/keep-history.mjs`),
4. puts the full Cyber attacks tab from `scripts/cyber/` in place of the artifact's short copy (`add-cyber.mjs`), keeping any source its briefs still cite from the site's last page if `cyber-brief.json` no longer lists it,
5. applies the page fixes (`scripts/page-polish.mjs`),
6. checks the page: at least 100 KB, its script parses (`node --check`), the hosting edits are present, and, where Playwright is installed, every tab and brief renders on a phone and a desktop (`scripts/render-check.cjs`; text running off the side is only a warning),
7. stops if the page has not changed,
8. otherwise commits `public/index.html` to `main`, pushes, and deploys the Worker.

If a check fails it restores `public/index.html` and publishes nothing, so the site keeps the last good page.

**Back to claude.ai.** After that, the same site sync task brings the artifact up to date with:

```bash
node scripts/artifact-page.mjs path/to/saved-artifact.html path/to/new-artifact.html
```

It refreshes the artifact's Cyber attacks tab with Steve's two newest briefs, keeps the 6 newest briefs of each other tab, and drops sources nothing cites. claude.ai serves a page in one piece only up to about 1 MB, so the artifact stays short and the site keeps the history: an older brief is dropped from the artifact only if `public/index.html` has it. Exit 3 means there is nothing to publish. The brief task leaves the Cyber attacks tab alone.

`scripts/hosting-edits.mjs` re-applies the edits the page needs off claude.ai:

- sets `PAGE_URL` to the production URL, which the page uses for Copy link and Share;
- adds the AI-assistance line to the footer;
- drops the Add to Home Screen note's sentence telling readers to sign in to Claude;
- sets the page's "Next update around …" times to the update schedule (11 am, 4:30 pm and 8 pm CT);
- writes the link-preview tags (Open Graph and Twitter), icon links and manifest link into `<head>`, with the brief's date and headline, so a shared link shows the current brief.

`scripts/page-polish.mjs` keeps a few fixes to the page's code that the artifact does not have:

- the masthead says the page is updated through the day, and the freshness line says "Next update around …";
- on the Overview, a figure that is a long phrase wraps instead of making a phone scroll sideways;
- on the Overview, six driver cards sit in one row on wide screens and two rows of three on tablets, instead of five and a lone sixth;
- a tab's top-stories section opens by default even when it is not the first section (Cyber attacks leads with its map);
- the Cyber attacks map spans the full width, is cropped to the inhabited latitudes, pans sideways on phones starting from Europe, and has its country counts and campaign list side by side beneath it (the same change is in `scripts/cyber/cyber-panel.txt`);
- Cyber attacks has its orange accent in the current design, and a story or tile that arrives without an AI read or a detail line leaves that part out instead of printing "undefined".

Both scripts are idempotent, so they are safe to run on a copy that already has the edits. Each page fix is guarded: if the artifact's code changes so that a fix no longer fits, it is skipped rather than forced.

## Checks

`.github/workflows/check.yml` runs on every push and fails if:

- `public/index.html` is under 100 KB (a sign of a truncated write),
- the inline `<script>` does not parse (`node --check`), or
- the hosting edits above are missing or out of date,
- a page fix above is missing, or
- an icon, the link-preview image or the manifest is missing.

`scripts/publish.sh` runs the same checks before it deploys, so a page that fails them never goes live. The GitHub check is a second record of that.

## Editing by hand

Data edits can be committed to `public/index.html` on `main`, as the gap updates are; keep the page's code as it is. Run `node scripts/hosting-edits.mjs public/index.html` afterwards so the link-preview tags match the new headline (the push check fails otherwise). An artifact brief that is newer than the page on `main` replaces it at the next sync, apart from the Cyber attacks tab and the fixes above, which are re-applied. Changes to the page's code belong in the artifact or in `scripts/page-polish.mjs`.

To preview locally, run `python3 -m http.server -d public 8000` and open http://localhost:8000/#today.

The PNG icons and `og.png` are built from `public/favicon.svg` and a card template by `scripts/make-assets.mjs`. Run it only after changing the icon or the card; it needs Playwright with Chromium. The PNGs are committed, so deploys don't need it.

## Files

- `public/index.html`: the whole app
- `scripts/hosting-edits.mjs`: applies or checks the off-Claude hosting edits
- `scripts/page-polish.mjs`: applies or checks the hosted fixes to the page's code
- `scripts/keep-history.mjs`: keeps the site's older briefs when the artifact drops them
- `scripts/artifact-page.mjs`: builds the artifact's next version (Cyber attacks refreshed, older briefs trimmed)
- `scripts/render-check.cjs`: opens a page in Chromium and checks that every tab and brief renders
- `scripts/page-data.mjs`: reads briefs and sources out of a page, for the scripts above
- `scripts/brief-age.mjs`: tells `publish.sh` whether the artifact's brief is newer than the page on `main`
- `scripts/cyber/`: the Cyber attacks tab (data, renderer, map refresh, and the script that adds it to an artifact page)
- `scripts/extract-script.mjs`: prints the inline script, for `node --check`
- `public/favicon.svg`, `public/*.png`, `public/manifest.webmanifest`: icon, home-screen icons, link-preview image and web manifest
- `scripts/make-assets.mjs`: rebuilds the PNGs
- `src/worker.js`: the Worker, which serves the page and those files
- `wrangler.jsonc`: the Worker's Cloudflare settings
- `scripts/publish.sh`: checks, commits and deploys a saved copy of the artifact, if its brief is newer
- `.github/workflows/check.yml`: the push check

No secrets are stored in this repository.
