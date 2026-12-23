#!/usr/bin/env bash
# Fail CI if .vercel/ is committed. Vercel Git integration links the repo in
# the dashboard; local .vercel/project.json is only for CLI `vercel link`.
set -euo pipefail

TRACKED="$(git ls-files '.vercel' '.vercel/' '.vercel/**' 2>/dev/null | grep -v '^$' || true)"

if [[ -n "${TRACKED}" ]]; then
  echo '::error::.vercel/ must not be tracked in this repository (see .gitignore).'
  echo 'Remove with: git rm -r --cached .vercel'
  echo ''
  echo 'Tracked paths:'
  echo "${TRACKED}"
  exit 1
fi

echo 'OK: .vercel/ is not tracked in git.'