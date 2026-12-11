#!/usr/bin/env bash
# Publishes a saved copy of the Markets Monitor artifact to the site:
# applies the hosting edits, checks the page, commits it to main and deploys
# the Worker. Does nothing if the page has not changed.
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

restore() { git checkout -q -- public/index.html; echo "Not published: check failed, public/index.html restored." >&2; }
trap restore ERR

node scripts/hosting-edits.mjs "$src" public/index.html

# Steve's Cyber attacks section is not in the artifact: re-apply it to the fresh
# artifact page so syncs carry the section (and deploy it) instead of erasing it.
# Guarded: a cyber failure must never fail the sync.
if [ -f scripts/cyber/add-cyber.mjs ]; then
  node scripts/cyber/add-cyber.mjs public/index.html || echo "cyber section skipped" >&2
fi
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
trap - ERR

if git diff --quiet -- public/index.html; then
  echo "No change since the last publish; nothing to do."
  exit 0
fi

git add public/index.html
git commit -q -m "$msg"
git push -q origin HEAD:main
npx -y wrangler@4 deploy
echo "Published $(git rev-parse --short HEAD) to https://markets-monitor.recameron34.workers.dev"
