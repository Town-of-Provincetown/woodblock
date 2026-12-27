#!/usr/bin/env bash
# Publish the notes that collect.cjs added, through the normal production PR.
# GitHub does not start workflows for changes made with a workflow token, so
# this script starts the required check and the deployment itself.
set -euo pipefail
repo=${GITHUB_REPOSITORY:?}
branch=alpha/release-notes-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}
sources=$(git diff -U0 -- updates.json | sed -nE 's/^\+.*"source":"([^"]+)".*/- \1/p' | sort -u)
test -n "$sources"
number=
finish() {
  local status=$?
  if (( status )) && [[ -n $number ]]; then
    gh api -X PATCH "repos/$repo/pulls/$number" -f state=closed --silent || true
  fi
  git push -q origin --delete "$branch" || true
  exit "$status"
}
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git switch -c "$branch"
git add updates.json site
git commit -qm "Add release notes to Recent updates" -m "$sources"
trap finish EXIT
git push -q origin "$branch"
sha=$(git rev-parse HEAD)
number=$(gh api "repos/$repo/pulls" -f base=production -f head="$branch" \
  -f title='Add release notes to Recent updates' \
  -f body="The notes come from these production releases.

$sources" --jq .number)
echo "Opened https://github.com/$repo/pull/$number"
gh api -X POST "repos/$repo/actions/workflows/alpha.yml/dispatches" -f ref="$branch"
# The check reports its result as a commit status.
state=
for attempt in {1..80}; do
  state=$(gh api "repos/$repo/commits/$sha/status" \
    --jq '[.statuses[] | select(.context == "Alpha production checks")][0].state // "waiting"')
  case $state in
    success) break ;;
    waiting|pending) sleep 10 ;;
    *) echo "Alpha production checks ended with $state" >&2; exit 1 ;;
  esac
done
test "$state" = success
# GitHub refuses this merge if production moved. The next run starts again.
gh api -X PUT "repos/$repo/pulls/$number/merge" -f sha="$sha" -f merge_method=squash --jq .sha
gh api -X POST "repos/$repo/actions/workflows/alpha.yml/dispatches" -f ref=production
