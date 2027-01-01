#!/usr/bin/env bash
# Block merges when the PR title signals "do not merge" unless force-merge is set.
set -euo pipefail

PR_TITLE="${PR_TITLE:-}"
PR_LABELS="${PR_LABELS:-}"

if [[ -z "${PR_TITLE}" ]]; then
  echo 'PR_TITLE not set; skipping title check.'
  exit 0
fi

TITLE_LC="$(printf '%s' "${PR_TITLE}" | tr '[:upper:]' '[:lower:]')"

if [[ "${TITLE_LC}" == *'do not merge'* ]] || [[ "${TITLE_LC}" == *'nicht mergen'* ]]; then
  if [[ ",${PR_LABELS}," == *',force-merge,'* ]]; then
    echo "PR title is marked do-not-merge but has label force-merge — check passes."
    exit 0
  fi
  echo '::error::PR title contains "DO NOT MERGE" or "NICHT MERGEN" (case-insensitive).'
  echo 'Rename the title or add the force-merge label if an intentional exception.'
  exit 1
fi

echo 'OK: PR title is not blocked.'