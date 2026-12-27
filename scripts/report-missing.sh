#!/usr/bin/env bash
# Keep one open issue while a release has no usable note. Close it when none remain.
set -euo pipefail
report=${1:?candidates.json}
repo=${GITHUB_REPOSITORY:?}
title='Releases that need a note for Recent updates'
number=$(gh api "repos/$repo/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100" |
  jq -r --arg title "$title" 'map(select(.title == $title and .pull_request == null))[0].number // empty')
list=$(jq -r '.[] | select(.missing or .invalid) | "- [\(.title | gsub("[\\[\\]\\n]"; " "))](\(.url)) \(.invalid // "")"' "$report")
if [[ -z $list ]]; then
  if [[ -n $number ]]; then gh api -X PATCH "repos/$repo/issues/$number" -f state=closed --silent; fi
  exit 0
fi
body="Add a release line to the description of each pull request below. The next hourly run publishes it.

\`Release note (tool-id): One plain sentence about what people can now do.\`
\`No public impact: The reason.\`

For a change without a usable pull request, append the decision to \`updates.json\` instead.

$list"
if [[ -n $number ]]; then
  gh api -X PATCH "repos/$repo/issues/$number" -f body="$body" --silent
else
  gh api "repos/$repo/issues" -f title="$title" -f body="$body" --jq .html_url
fi
