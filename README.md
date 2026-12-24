# Woodblock

[Provincetown Public Code](https://town-of-provincetown.github.io/woodblock/) provides a public directory of Town tools. Level 1 (Alpha) applies because this experimental directory is read-only and the linked services remain independently accessible.

## Release runbook

Follow the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md). This site uses Direct Alpha. Start from production and open a pull request directly to production. Run `bash scripts/pages.sh test`. The required **Alpha production checks** job tests the proposal. Merge only when the checks pass and conversations are resolved. The merge publishes once. Verify the workflow, production revision.txt, publication.txt and the live site. Development and staging retain their earlier verified snapshots. Use the production branch for new work.

The publisher archives the prior verified site before upload and checks the new revision and files. On failure it can restore that archive only for the still-current publication. Stop on conflicting evidence. Verify live recovery and reconcile a failed change via a production revert PR before continuing. No force pushes or direct branch writes.

## Integrated tools

[Embedding v1](EMBEDDING.md) documents the manifest, routes, message exchange, local testing and release order. Keep tool implementations in their own repositories.

## Recent updates

Each production PR must append to `updates.json`. Keep previous decisions intact.
Write one plain-language sentence per affected tool using its ID in `tools.json`
or `woodblock` for the directory. Use UTC dates. Append in release order, with
the newest last for a given date. For internal work give a specific reason instead.

```json
{"date":"2026-12-24","tool":"lex","note":"Find bylaws and regulations on the Lex homepage."}
```
```json
{"noImpact":"Only the deployment retry test changed."}
```

Run `node scripts/tools.cjs` and commit the generated files when changed.
Run `UPDATE_BASE=origin/production bash scripts/pages.sh test` after fetching.
The homepage shows the newest entry per tool. All updates links to WoodBlock’s
production commit history on GitHub. Internal reasons stay in the public repository only.
Correct published notes with a follow-up entry.

### Independent releases

Every six hours **Review tool releases** scans the production history of the six
linked public repositories, starting at the December 24 rollout snapshots.
It follows first parents so a promotion counts once. It also runs manually with
`node scripts/collect.cjs` using an authenticated GitHub CLI. A nonzero exit
signals a collection error or outstanding decisions. Inspect the run log and
the **release-candidates** artifact. The scan has read access only.

Tool maintainers can include one line per tool in the production PR body,
such as `Release note (bigboard): Follow releases from the new dashboard.`
or `No public impact: Only test coverage changed.` The collector proposes
these lines and lists merges without notes for manual review.

The WoodBlock maintainer should verify the deployment and review each change
oldest first per repository. Append the approved notes or reason with the
report's exact `source` field (repository@commit) to the ledger in a checked
WoodBlock PR. Include all affected tools in the same review, especially in
the shared Tools repository. Do not skip ahead of an unverified change.
The newest recorded source in each production history ends the next scan.
A source PR cannot directly publish text or block a separate tool deployment.

## Home design

The [Design System](https://github.com/Town-of-Provincetown/design-system/tree/production) supplies the layout through `shared.css` and `templates/home.css`. Edit the tool grid and current page title in `kit/v1/directory.css` there. WoodBlock owns destinations, labels and family assignments in `tools.json`. Release new shared classes before adopting them here.

The Pages test rejects local CSS for these components. Run `node scripts/embedded.cjs` with both sibling sites mounted to check draft settings, card height, page titles and navigation.
