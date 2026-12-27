#!/usr/bin/env bash
set -euo pipefail
url=https://town-of-provincetown.github.io/woodblock
tip() { git ls-remote --exit-code origin "refs/heads/$1" | cut -f1; }
remote_hold() { git ls-remote origin refs/tags/production-hold | cut -f1; }
read_live() { curl -fsS --max-time 20 "$url/$1?check=$GITHUB_RUN_ID-$RANDOM"; }
verify() {
  local dir=$1 prefix=$2 f
  local files=(index.html revision.txt)
  if [[ -f "$dir/woodblock.svg" ]]; then
    files+=(about.html woodblock.svg woodblock.js)
  fi
  if [[ -f "$dir/templates.js" ]]; then files+=(templates.js); fi
  # A prior release can hold its own styles. The Design System owns them now.
  for f in styles.css templates.css inter.woff2; do
    if [[ -f "$dir/$f" ]]; then files+=("$f"); fi
  done
  if [[ -f "$dir/home-cache.js" ]]; then files+=(home-cache.js); fi
  if [[ -f "$dir/registry.js" ]]; then files+=(registry.js); fi
  if [[ -f "$dir/bigboard.js" ]]; then files+=(bigboard.js); fi
  if [[ -f "$dir/tools.js" ]]; then files+=(tools.js); fi
  if [[ -f "$dir/updates.html" ]]; then files+=(updates.html); fi
  for f in "${files[@]}"; do
    read_live "$prefix$f" | cmp - "$dir/$f" || return 1
  done
}
live_marker() { read_live publication.txt; }
# Direct Alpha. Only the merged production revision can publish. Package
# existing verified environment snapshots without deploying them separately.
extract() {
  local ref=$1 dir=$2
  mkdir -p "$dir"
  git archive "$ref:site" | tar -xf - -C "$dir"
  echo "$ref" > "$dir/revision.txt"
}
pack() {
  local ref=$1 dir=$2 stage
  # Keep the last verified pre-migration snapshots independent of later development pushes.
  local snapshot=ed5307b8704fbb4f18e32acf59280e297cd28ee2
  extract "$ref" "$dir"
  for stage in development staging; do
    git merge-base --is-ancestor "$snapshot" "$ref"
    extract "$snapshot" "$dir/$stage"
  done
}
confirm() {
  local dir=$1 marker revision attempt
  marker=$(cat "$dir/publication.txt")
  revision=$(cat "$dir/revision.txt")
  for attempt in {1..18}; do
    if [[ $(live_marker) == "$marker" && $(read_live revision.txt) == "$revision" ]] &&
       verify "$dir" '' && [[ $(live_marker) == "$marker" ]]; then
      echo "Verified $revision ($marker)"
      return 0
    fi
    sleep 4
  done
  return 1
}
guard() {
  test "$(tip production)" = "$GITHUB_SHA"
  local hold
  hold=$(remote_hold)
  test -z "$hold"
}
# Pages looks up archives by name across all attempts for this workflow run.
# Require both release and recovery to be visible before the final live guard.
wait_artifacts() {
  local endpoint="repos/${GITHUB_REPOSITORY:?}/actions/runs/${GITHUB_RUN_ID:?}/artifacts"
  local attempt payload state
  for attempt in {1..30}; do
    if payload=$(gh api --paginate "$endpoint"); then
      state=$(jq -ser --arg suffix "-pages-${GITHUB_RUN_ATTEMPT:?}" '
        [.[].artifacts[] | select(.expired == false) | .name] as $names |
        ["prior", "production"] | map((. + $suffix) as $target |
          [$names[] | select(. == $target)] | length) |
        if max > 1 then "duplicate" elif min == 1 then "ready" else "waiting" end
      ' <<<"$payload")
      case "$state" in
        ready) return 0 ;;
        duplicate) echo "Duplicate Pages archive for this attempt" >&2; return 1 ;;
      esac
    fi
    sleep 2
  done
  echo "Pages archives unavailable for this attempt" >&2
  return 1
}
case "$1" in
  wait-artifacts) wait_artifacts ;;
  test)
    node scripts/check.cjs
    node scripts/updates.test.cjs
    test -s index.html || test -s site/index.html
    dir=$(mktemp -d)
    extract "$(git rev-parse HEAD)" "$dir"
    echo test > "$dir/publication.txt"
    live_marker() { echo test; }
    read_live() { cat "$dir/$1"; }
    confirm "$dir"
    live_marker() { echo stale; }
    sleep() { :; }
    if confirm "$dir"; then exit 1; fi
    ;;
  build)
    guard
    previous=$(read_live revision.txt)
    [[ "$previous" =~ ^[0-9a-f]{40}$ ]]
    git merge-base --is-ancestor "$previous" "$GITHUB_SHA"
    pack "$previous" prior
    live_marker > prior/publication.txt
    confirm prior
    pack "$GITHUB_SHA" candidate
    echo "$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-production" > candidate/publication.txt
    ;;
  guard)
    guard
    test "$(live_marker)" = "$(cat prior/publication.txt)"
    test "$(read_live revision.txt)" = "$(cat prior/revision.txt)"
    ;;
  check) confirm candidate ;;
  recover)
    guard
    actual=$(live_marker)
    if [[ "$actual" == "$(cat prior/publication.txt)" ]]; then
      confirm prior
    elif [[ "$actual" == "$(cat candidate/publication.txt)" ]]; then
      if confirm candidate; then exit 0; fi
      guard
      test "$(live_marker)" = "$actual"
      echo restore=true >> "$GITHUB_OUTPUT"
    else
      echo "::error::Unknown publication, inspect before recovery"
      exit 1
    fi ;;
  restored) confirm prior ;;
  *) exit 2 ;;
esac
