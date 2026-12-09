# Markets Monitor

A twice-daily market brief for a private equity team: private markets, data centers, AI, oil and public markets, each read for its impact on private markets. The whole app is one self-contained HTML file, `public/index.html`, with inline CSS and JavaScript. All of its content lives in the JavaScript objects `SRC`, `SERIES`, `DRIVERS`, `TAPE` and `TODAY`. It loads nothing from outside except Google Fonts, and it has no build step.

Views (hash routes): Overview `#today`, Private markets `#private-markets`, Data centers `#data-centers`, AI `#ai`, Oil `#oil`, Public markets `#public-markets`.

Compiled with AI assistance (Claude) from cited public sources. Informational only, not investment advice.

## Where it lives

| | |
|---|---|
| Production | https://markets-monitor.recameron34.workers.dev (public, no sign-in) |
| Hosting | Cloudflare Worker `markets-monitor`, free plan |
| Source of the content | the claude.ai artifact "Markets Monitor", updated by a scheduled Claude task |
| Source of the site | this repository |

## How it deploys

`src/worker.js` is a few lines that return `public/index.html`, which wrangler bundles into the Worker as text (see `rules` in `wrangler.jsonc`). Deploying is one command:

```bash
npx wrangler deploy
```

It needs a Cloudflare API token in `CLOUDFLARE_API_TOKEN`. The Worker's `name` in `wrangler.jsonc` must match the Worker in the dashboard. Preview URLs are off (`"preview_urls": false`), so the address above is the only copy.

To roll back, open the Cloudflare dashboard, go to Workers & Pages, then `markets-monitor`, then Deployments, and deploy an earlier version. Or `git revert` the bad commit and run `scripts/publish.sh` on the page you want.

## How it updates

The content comes from the claude.ai artifact "Markets Monitor". A Claude scheduled task, "Markets Monitor brief (morning + midday)", researches the news at 6:47 am and 12:47 pm Central and publishes the refreshed page to that artifact.

A second scheduled task, "Markets Monitor site sync", runs about an hour after each brief, at 7:52 am and 1:52 pm Central. It saves the artifact's current page and runs:

```bash
scripts/publish.sh path/to/saved-artifact.html "Sync brief from artifact <version>"
```

`scripts/publish.sh`:

1. applies the hosting edits (`scripts/hosting-edits.mjs`),
2. checks the page: at least 100 KB, its script parses (`node --check`), the hosting edits are present,
3. stops if the page has not changed,
4. otherwise commits `public/index.html` to `main`, pushes, and deploys the Worker.

If a check fails it restores `public/index.html` and publishes nothing, so the site keeps the last good brief.

`scripts/hosting-edits.mjs` re-applies the edits the page needs off claude.ai. It sets `PAGE_URL` to the production URL, which the page uses for Copy link and Share. It adds the AI-assistance line to the footer, and it drops the Add to Home Screen note's sentence telling readers to sign in to Claude. It is idempotent, so it is safe to run on a copy that already has the edits.

Changes to the page's design or behavior belong in the artifact, not here: the next sync copies the artifact over `public/index.html`.

## Checks

`.github/workflows/check.yml` runs on every push and fails if:

- `public/index.html` is under 100 KB (a sign of a truncated write),
- the inline `<script>` does not parse (`node --check`), or
- the hosting edits above are missing.

`scripts/publish.sh` runs the same checks before it deploys, so a page that fails them never goes live. The GitHub check is a second record of that.

## Editing by hand

Edit the artifact on claude.ai, not `public/index.html`: the next sync copies the artifact over this file. To publish an edit right away instead of waiting for the sync, save the artifact's page and run `scripts/publish.sh` on it.

To preview locally, run `python3 -m http.server -d public 8000` and open http://localhost:8000/#today.

## Files

- `public/index.html`: the whole app
- `scripts/hosting-edits.mjs`: applies or checks the off-Claude hosting edits
- `scripts/extract-script.mjs`: prints the inline script, for `node --check`
- `src/worker.js`: the Worker, which serves the page
- `wrangler.jsonc`: the Worker's Cloudflare settings
- `scripts/publish.sh`: checks, commits and deploys a saved copy of the artifact
- `.github/workflows/check.yml`: the push check

No secrets are stored in this repository.
