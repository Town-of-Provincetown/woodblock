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
    files+=(about.html styles.css woodblock.svg woodblock.js inter.woff2)
  fi
  if [[ -f "$dir/templates.js" ]]; then files+=(templates.js templates.css); fi
  if [[ -f "$dir/registry.js" ]]; then files+=(registry.js); fi
  for f in "${files[@]}"; do
    read_live "$prefix$f" | cmp - "$dir/$f" || return 1
  done
}
live_marker() { read_live publication.txt; }
wait_for() {
  local observed
  for i in {1..45}; do
    observed=$(live_marker) || observed=unavailable
    if [[ $observed == "$1" ]]; then return 0; fi
    echo "Waiting for $1, observed ${observed:0:80} ($i/45)"
    sleep 4
  done
  return 1
}
confirm_live() {
  local stage=$1 prefix=$2 pass
  # A new publication marker can arrive before the corresponding HTML.
  for pass in {1..12}; do
    if [[ $(live_marker) == "$run-$stage" ]] &&
       [[ $(read_live "${prefix}revision.txt") == "$GITHUB_SHA" ]] &&
       verify candidate "$prefix" && [[ $(live_marker) == "$run-$stage" ]]; then
      return 0
    fi
    sleep 5
  done
  return 1
}
decision() {
  if [[ $1 == "$2" ]]; then echo unchanged
  elif [[ $1 == "$3" ]]; then echo restore
  else return 1; fi
}
if [[ $1 == test ]]; then
  test "$(decision prior prior bad)" = unchanged
  test "$(decision bad prior bad)" = restore
  if decision newer prior bad; then exit 1; fi
  run=1-1 GITHUB_SHA=test live=1-1-production count=0
  live_marker() { echo "$live"; }
  read_live() { echo "$GITHUB_SHA"; }
  sleep() { :; }
  verify() { count=$((count+1)); [[ $count -gt 1 ]]; }
  confirm_live production ''
  test "$count" = 2
  count=0
  verify() { count=$((count+1)); [[ $count -eq 8 ]]; }
  confirm_live production ''
  test "$count" = 8
  live=newer
  if confirm_live production ''; then exit 1; fi
  exit 0
fi
run=$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT
extract() {
  local ref=$1 dir=$2
  mkdir -p "$dir"
  if git cat-file -e "$ref:site" 2>/dev/null; then
    git archive "$ref:site" | tar -xf - -C "$dir"
  else
    test "$ref" = "$(git rev-list --max-parents=0 HEAD)"
    echo '<!doctype html><title>Woodblock</title><a href="/tools/public-code/">Provincetown Public Code</a>' > "$dir/index.html"
  fi
  echo "$ref" > "$dir/revision.txt"
}
case "$1" in
  build)
    test -z "$(remote_hold)"
    test "$(tip development)" = "$GITHUB_SHA"
    base=$(tip production)
    git merge-base --is-ancestor "$base" "$GITHUB_SHA"
    git merge-base --is-ancestor "$(tip staging)" "$GITHUB_SHA"
    echo BASE="$base" >> "$GITHUB_ENV"
    for dir in prior candidate; do
      ref=$base
      if [[ $dir == candidate ]]; then ref=$GITHUB_SHA; fi
      extract "$ref" "$dir"
    done
    # At bootstrap no production site exists. Development publishes and
    # verifies the seed page before any later stage can replace it.
    if git cat-file -e "$base:site" 2>/dev/null; then verify prior ''; fi
    for stage in development staging production; do
      if [[ $stage == production ]]; then cp -R candidate "$stage"
      else cp -R prior "$stage"; fi
      cp -R candidate "$stage/development"
      if [[ $stage == development ]]; then
        extract "$(git rev-parse origin/staging)" "$stage/staging"
      else cp -R candidate "$stage/staging"; fi
      echo "$run-$stage" > "$stage/publication.txt"
    done ;;
  guard)
    # Separate consecutive Pages deployments before rechecking refs and
    # the live staging archive. No hold is acquired during this delay.
    if [[ $2 == production ]]; then sleep 35; fi
    # Pages may not see a newly finalized artifact immediately.
    for attempt in {1..10}; do
      if gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/artifacts" |
          jq -e --arg name "woodblock-$2" '[.artifacts[]|select(.name==$name and .expired==false)]|length==1' > /dev/null; then
        break
      fi
      if [[ $attempt == 10 ]]; then exit 1; fi
      sleep 3
    done
    test -z "$(remote_hold)"
    test "$(tip development)" = "$GITHUB_SHA"
    test "$(tip production)" = "$BASE"
    if [[ $2 == production ]]; then
      test "$(tip staging)" = "$GITHUB_SHA"
      test "$(live_marker)" = "$run-staging"
      verify prior ''
      git push origin "$GITHUB_SHA:refs/tags/production-hold"
    fi ;;
  check)
    wait_for "$run-$2"
    prefix="$2/"
    if [[ $2 == production ]]; then prefix=''; else verify prior ''; fi
    confirm_live "$2" "$prefix"
    if [[ $2 == production ]]; then
      test "$(remote_hold)" = "$GITHUB_SHA"
      test "$(tip staging)" = "$GITHUB_SHA"
    fi
    if [[ $2 != development ]]; then
      test "$(tip development)" = "$GITHUB_SHA"
      base=$(git rev-parse "origin/$2")
      test "$(tip "$2")" = "$base"
      bash scripts/request.sh "$2" "$GITHUB_SHA" "$GITHUB_SHA" "$base"
    fi
    if [[ $2 == production ]]; then
      confirm_live production ''
      for branch in development staging production; do test "$(tip "$branch")" = "$GITHUB_SHA"; done
      git push --force-with-lease="refs/tags/production-hold:$GITHUB_SHA" origin :refs/tags/production-hold
    fi ;;
  failed)
    echo "::error::Production held. Inspect this run before resuming."
    test "$(remote_hold)" = "$GITHUB_SHA"
    test "$(tip production)" = "$BASE"
    if confirm_live production ''; then
      echo "::error::Candidate is healthy. Retain the hold for forward recovery."
      exit 1
    fi
    actual=$(live_marker)
    action=$(decision "$actual" "$run-staging" "$run-production")
    if [[ $action == unchanged ]]; then verify prior ''; else echo restore=true >> "$GITHUB_OUTPUT"; fi ;;
  restored)
    wait_for "$run-staging"
    verify prior ''
    test "$(read_live revision.txt)" = "$BASE"
    echo "Verified restored production $BASE and retained the production hold." ;;
  *) exit 2 ;;
esac
