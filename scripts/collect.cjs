// Read only public production history. Candidate text never goes straight to Pages.
const {execFileSync} = require('node:child_process')
const rows = require('../updates.json')
const starts = {
  tools: '2af68996a8893b07233cca43109e7e215d12c411',
  lex: '75ff3395614a06a28ca7be6b91794063dd4a5e07',
  macmillan: '5ae171010b37a64837d49a0c4faa067e96289b36',
  'design-system': '6e232842ff77cec91ea235b63adea3d2dabba723',
  'data-catalog': 'ca30a5fd3bd551e9907505f3a502ed611b7ddf3b',
  pierkeeper: '1bf86562454fb1da94f5aa77856fb71bc44d31a1'
}
function api(path) {
  return JSON.parse(execFileSync('gh', ['api', 'repos/Town-of-Provincetown/' + path],
    {encoding:'utf8', maxBuffer: 32 * 1024 * 1024}))
}

function pending(repo, read = api) {
  const known = new Set(rows.map(r => r.source))
  const changes = []
  let ref = 'production'
  for (;;) {
    const {sha, commit, parents, html_url} = read(repo + '/commits/' + ref)
    const source = repo + '@' + sha
    if (sha === starts[repo] || known.has(source)) return changes.reverse()
    const pr = read(repo + '/commits/' + sha + '/pulls').find(p =>
      p.base.ref === 'production' && p.merged_at && p.merge_commit_sha === sha)
    const date = commit.committer.date.slice(0,10)
    const body = pr?.body || commit.message
    const notes = Array.from(body.matchAll(/^Release note \(([a-z0-9-]+)\): (.+)$/gmi),
      ([,tool,note]) => ({date,tool,note:note.trim(),source}))
    const reason = body.match(/^No public impact: (.+)$/mi)
    if (reason) notes.push({noImpact:reason[1].trim(),source})
    changes.push({source, date, url:pr?.html_url || html_url,
      title:pr?.title || commit.message.split('\n')[0], notes})
    if (!parents.length) throw Error('Missing production baseline for ' + repo)
    ref = parents[0].sha
  }
}

if (require.main === module) {
  const report = []
  for (const repo of Object.keys(starts)) {
    try { report.push(...pending(repo)) }
    catch (error) {
      console.error('Could not check ' + repo, error.message)
      process.exitCode = 1
    }
  }
  console.log(JSON.stringify(report, null, 2))
  if (report.length) {
    console.error(report.length + ' unreviewed production changes. See README.md and the candidate report.')
    process.exitCode = 1
  }
}
module.exports = {pending}
