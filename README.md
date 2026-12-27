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
The homepage shows the newest entry per tool. Each tool’s tile shows that
entry’s date and keeps its place in `tools.json`. A tool with no entry shows no
date. All updates links to WoodBlock’s production commit history on GitHub. Internal reasons stay in the public repository only.
Correct published notes with a follow-up entry.

### Tool releases

A tool release writes its own note. Include one line per affected tool in the
body of the production PR, starting at the beginning of a line.

```text
Release note (water-level): Compare observed water levels with the forecast made a day earlier.
No public impact: Only test coverage changed.
```

**Publish tool release notes** runs every hour and on demand. It reads the
production history of the six linked public repositories. It follows first
parents so a promotion counts once. A note is ready 15 minutes after the merge
when no production check of that release is running or failed.

The workflow appends the ready notes to `updates.json` with the exact release in
`source` (repository@commit). It opens a WoodBlock production PR, runs the
required check, merges the PR and starts the deployment. A failed check closes
the PR. The next run tries again. No one reviews the text before it is public,
so review it in the source PR. Text from a fork PR is never used.

One issue, **Releases that need a note for Recent updates**, lists releases with
a missing or invalid note. Add the line to the merged PR's description and the
next run publishes it. You can also append the decision to `updates.json` by hand.

Run `node scripts/collect.cjs` with an authenticated GitHub CLI to see the report
without changing anything. The repository must allow GitHub Actions to create
pull requests (Settings, Actions, General, Workflow permissions).

## BigBoard

BigBoard is WoodBlock's status page at `#/bigboard`. It has no tile. The last line of Home shows its result and links to it. `site/bigboard.js` draws both.

The Tools repository collects the records. Its [Sync Bigboard](https://github.com/Town-of-Provincetown/tools/actions/workflows/bigboard-sync.yml) job writes `snapshot.json` to the `bigboard-cache` branch, and `bigboard/assets/github.js` decides what each record means. The page loads that file from `/tools/bigboard/assets/github.js`. Keep both at their addresses. To add or hide a tool, edit `projects` or `shown` in that file.

Home reads the snapshot only when the line comes near the screen. An open BigBoard page checks GitHub every two minutes with the visitor's own public allowance. If GitHub does not answer, it shows the last successful check and says so.

Run `node scripts/bigboard-test.cjs` to test it with fixed records at three widths.

## Home design

The [Design System](https://github.com/Town-of-Provincetown/design-system/tree/production) supplies every style through `kit/v1/shell.css`. WoodBlock ships no stylesheet. Edit the header there, the page change motion in `kit/v1/page-change.css`, the tool grid in `kit/v1/directory.css` and the words, lists and steps in `kit/v1/content.css`. WoodBlock owns destinations, labels and family assignments in `tools.json`. Release new shared classes before adopting them here.

The Pages test rejects a local stylesheet or an inline style. Run `node scripts/embedded.cjs` with both sibling sites mounted to check draft settings, card height, page titles and navigation.
