#!/usr/bin/env bash
set -euo pipefail
root=https://town-of-provincetown.github.io
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
failed=0
for path in /tools/ /tools/public-code/ /tools/harbor-tools.html /tools/bigboard/ /tools/harbormaster-forecast/ /tools/harbormaster-forecast/models.html /tools/wind-and-tide/ /tools/water-level/ /tools/bid-manager/ /tools/lex-lean/ /lex/Lex.html /macmillan/ /data-catalog/ /design-system/ https://pierkeeper.com/provincetown-ma; do
  url=$root$path
  if [[ $path == https:* ]]; then url=$path; fi
  if curl --retry 2 --max-time 25 -fsSL "$url" -o "$tmp/page" -w "%{http_code} %{url_effective} " && test -s "$tmp/page"; then
    grep -ioE '<title>[^<]+' "$tmp/page" | head -1 || echo "No title"
  else failed=1; fi
done
exit "$failed"
