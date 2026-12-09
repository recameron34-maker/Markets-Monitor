# Markets Monitor

A twice-daily market brief for a private equity team: private markets, data centers, AI, oil and public markets, each read for its impact on private markets. The whole app is one self-contained HTML file, `public/index.html`, with inline CSS and JavaScript. All of its content lives in the JavaScript objects `SRC`, `SERIES`, `DRIVERS`, `TAPE` and `TODAY`. It loads nothing from outside except Google Fonts, and it has no build step.

Views (hash routes): Overview `#today`, Private markets `#private-markets`, Data centers `#data-centers`, AI `#ai`, Oil `#oil`, Public markets `#public-markets`.

Compiled with AI assistance (Claude) from cited public sources. Informational only, not investment advice.

## Where it lives

| | |
|---|---|
| Production | https://markets-monitor.recameron34.workers.dev (sign-in required) |
| Hosting | Cloudflare Worker `markets-monitor` serving static assets, free plan |
| Access control | Cloudflare Zero Trust Access, free plan |
| Source | this repository (private) |

## How it deploys

The Worker is connected to this repository through Cloudflare's Git integration (Workers Builds):

- production branch: `main`
- build command: none
- deploy command: `npx wrangler deploy` (the default)
- `wrangler.jsonc` tells it to serve the `public/` folder, and its `name` must match the Worker's name

Every push to `main` deploys to production, usually within a minute or two. Preview URLs are turned off (`"preview_urls": false`), so pushes to other branches do not publish a copy anywhere.

To roll back, open the Cloudflare dashboard, go to Workers & Pages, then `markets-monitor`, then Deployments, and deploy an earlier version. You can also `git revert` the bad commit and push.

## Who can open it

A self-hosted Access application covers `markets-monitor.recameron34.workers.dev`. Its policy allows anyone whose email ends in the firm's domain, plus one personal address. People sign in with a one-time PIN: they enter their email and Cloudflare emails them a code. No identity provider is needed. A sign-in lasts one month per browser.

To add or remove people, open Cloudflare Zero Trust, go to Access, then Applications, then Markets Monitor, and edit its policy. The free plan covers up to 50 users.

## How it updates

A Claude scheduled task, "Markets Monitor brief (morning + midday)", runs at 6:47 am and 12:47 pm Central. It researches the news, updates the data objects in its copy of the page, and then commits that copy here:

```bash
node scripts/hosting-edits.mjs path/to/edited-index.html public/index.html
node scripts/extract-script.mjs public/index.html > /tmp/page.js && node --check /tmp/page.js
git add public/index.html
git commit -m "Brief Dec 9 midday"
git push origin main
```

`scripts/hosting-edits.mjs` re-applies the edits the page needs off claude.ai. It sets `PAGE_URL` to the production URL, which the page uses for Copy link and Share. It adds the AI-assistance line to the footer, and it rewords the Add to Home Screen note, which otherwise tells readers to sign in to Claude. It is idempotent, so it is safe to run on a copy that already has the edits. Without it, a commit of the claude.ai copy would undo those edits.

## Checks

`.github/workflows/check.yml` runs on every push and fails if:

- `public/index.html` is under 100 KB (a sign of a truncated write),
- the inline `<script>` does not parse (`node --check`), or
- the hosting edits above are missing.

A failed check does not stop Cloudflare from deploying. It marks the commit red and GitHub emails the repository owner. If that happens, roll back as described above.

## Editing by hand

Change only the data objects, never the styles or rendering code, then run the same three checks locally:

```bash
test "$(stat -c %s public/index.html)" -ge 102400
node scripts/extract-script.mjs public/index.html > /tmp/page.js && node --check /tmp/page.js
node scripts/hosting-edits.mjs --check public/index.html
```

To preview locally, run `python3 -m http.server -d public 8000` and open http://localhost:8000/#today.

## Files

- `public/index.html`: the whole app
- `scripts/hosting-edits.mjs`: applies or checks the off-Claude hosting edits
- `scripts/extract-script.mjs`: prints the inline script, for `node --check`
- `wrangler.jsonc`: tells the Cloudflare Worker to serve `public/`
- `.github/workflows/check.yml`: the push check

No secrets are stored in this repository. The Worker's Git connection and the Access settings live in the Cloudflare dashboard.
