# Woodblock

[Provincetown Public Code](https://town-of-provincetown.github.io/woodblock/) provides a public directory of Town tools. Level 1 (Alpha) applies because this experimental directory is read-only and the linked services remain independently accessible.

## Release runbook

Follow the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md). Run `bash scripts/pages.sh test`, `bash scripts/request_test.sh` and `node scripts/check.cjs`. Preview with `python3 -m http.server --directory site 8080`. Only site files are published. Push to development. Woodblock Alpha builds once, deploys and checks /woodblock/development/, /woodblock/staging/ and /woodblock/ in order. Check the publication marker and revision at each stage. The protected Town controller records verified promotions. Keep the app key only in its branch-restricted environment.

## Recovery

On failure check the parent and controller runs, live publication.txt, revision.txt, all branch tips and production-hold. A failed production switch can restore the verified staging archive containing the prior root when the failed deployment is still current. The initial archive contains a link back to the existing Public Code site. Verify the restored root against that archive. Keep a hold if evidence conflicts. For a healthy deployment with an incomplete branch update, follow the Town forward recovery procedure and verify the exact artifact, current deployment, controller checks and target before reconciling. Do not release over an unresolved hold.

## Integrated tools

[Embedding v1](EMBEDDING.md) documents the manifest, routes, message exchange, local testing and release order. Keep tool implementations in their own repositories.
