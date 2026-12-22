# Working on Woodblock

Before choosing a branch or editing, read the [Town CI/CD standard](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md) on `production`. State the standard revision, applicable level and release route. Recheck before pushing or merging. Stop the release if the standard is unavailable or conflicts with local instructions.

Follow the [release runbook](README.md). Woodblock is Alpha. Use the Direct Alpha route. Branch from production and open a pull request into production. Verify Alpha production checks before merging and watch the production deployment and live checks after merge. Keep standalone tools independent. Preserve existing tool destinations. Keep preview controls and sample data out of the site.
