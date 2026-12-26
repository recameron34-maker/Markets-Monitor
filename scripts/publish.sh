#!/usr/bin/env bash
# Publishes a saved copy of the Markets Monitor artifact to the site:
# applies the hosting edits, keeps the site's older briefs, applies the cyber
# section and the page fixes, checks the page (in a browser too, where Playwright
# is installed), commits it to main and deploys the Worker. Does nothing if the page has
# not changed, or if its brief is not newer than the one already on main (gap
# updates are committed to main directly, so main is often ahead of the
# artifact). FORCE_PUBLISH=1 skips that age check.
#
#   scripts/publish.sh <saved-artifact.html> ["commit message"]
#
# Needs git push access to this repo and CLOUDFLARE_API_TOKEN for wrangler.
set -euo pipefail
cd "$(dirname "$0")/.."

src=${1:?usage: scripts/publish.sh <saved-artifact.html> ["commit message"]}
msg=${2:-"Sync brief from the claude.ai artifact"}

git fetch -q origin main
git merge -q --ff-only FETCH_HEAD

if [ "${FORCE_PUBLISH:-0}" != 1 ]; then
  age=0
  node scripts/brief-age.mjs "$src" public/index.html || age=$?
  if [ "$age" -eq 3 ]; then
    echo "Not published: the artifact's brief is not newer than the one on main, so the site keeps main's page."
    exit 0
  elif [ "$age" -eq 4 ]; then
    echo "Not published: could not read the brief date on main's page, so it was left as is." >&2
    exit 1
  elif [ "$age" -ne 0 ]; then
    echo "Not published: could not read the artifact's brief date." >&2
    exit 1
  fi
fi

prev=$(mktemp --suffix=.html)
cp public/index.html "$prev"
restore() { git checkout -q -- public/index.html; echo "Not published: check failed, public/index.html restored." >&2; }
trap restore ERR

node scripts/hosting-edits.mjs "$src" public/index.html

# The artifact holds only the newest briefs of each tab: carry the site's older ones over.
node scripts/keep-history.mjs public/index.html "$prev"

# The artifact has only a short copy of Steve's Cyber attacks section: put the full,
# current one from scripts/cyber/ on the page. A source it cites but no longer lists
# is kept from the site's last page.
# Guarded: a cyber failure must never fail the sync.
if [ -f scripts/cyber/add-cyber.mjs ]; then
  node scripts/cyber/add-cyber.mjs public/index.html --sources-from "$prev" || echo "cyber section skipped" >&2
fi
# Hosting-side fixes to the page's code (see the script); guarded like the cyber step.
node scripts/page-polish.mjs public/index.html || echo "page fixes skipped" >&2
size=$(stat -c %s public/index.html)
if [ "$size" -lt 102400 ]; then
  echo "public/index.html is only $size bytes, under 100 KB" >&2
  false
fi
tmp=$(mktemp --suffix=.js)
node scripts/extract-script.mjs public/index.html > "$tmp"
node --check "$tmp"
rm -f "$tmp"
node scripts/hosting-edits.mjs --check public/index.html
if node -e 'require("playwright")' 2>/dev/null; then
  node scripts/render-check.cjs public/index.html
else
  echo "Playwright is not installed here: the page was not checked in a browser" >&2
fi
trap - ERR
rm -f "$prev"

if git diff --quiet -- public/index.html; then
  echo "No change since the last publish; nothing to do."
  exit 0
fi

git add public/index.html
git commit -q -m "$msg"
git push -q origin HEAD:main
npx -y wrangler@4 deploy
echo "Published $(git rev-parse --short HEAD) to https://markets-monitor.recameron34.workers.dev"
