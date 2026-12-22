# Woodblock

[Provincetown Public Code](https://town-of-provincetown.github.io/woodblock/) provides a public directory of Town tools. Level 1 (Alpha) applies because this experimental directory is read-only and the linked services remain independently accessible.

## Release runbook

Follow the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md). This site uses Direct Alpha. Start from production and open a pull request directly to production. Run `bash scripts/pages.sh test`. The required **Alpha production checks** job tests the proposal. Merge only when the checks pass and conversations are resolved. The merge publishes once. Verify the workflow, production revision.txt, publication.txt and the live site. Development and staging retain their earlier verified snapshots. Use the production branch for new work.

The publisher archives the prior verified site before upload and checks the new revision and files. On failure it can restore that archive only for the still-current publication. Stop on conflicting evidence. Verify live recovery and reconcile a failed change via a production revert PR before continuing. No force pushes or direct branch writes.

## Integrated tools

[Embedding v1](EMBEDDING.md) documents the manifest, routes, message exchange, local testing and release order. Keep tool implementations in their own repositories.
