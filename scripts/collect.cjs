// Turn the release notes of verified tool releases into updates.json rows.
//   node scripts/collect.cjs          report releases without a recorded decision
//   node scripts/collect.cjs --write  also append the ready notes to updates.json
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {validate} = require('./updates.cjs')
const rows = require('../updates.json')
const org = 'Town-of-Provincetown'
// Every production release after these commits needs a row in updates.json.
const starts = {
  tools: '2af68996a8893b07233cca43109e7e215d12c411',
  lex: '75ff3395614a06a28ca7be6b91794063dd4a5e07',
  macmillan: '5ae171010b37a64837d49a0c4faa067e96289b36',
  'design-system': '807b80e3acd3ad11584d4ef2d932f0a2f8b568c1',
  'data-catalog': 'ca30a5fd3bd551e9907505f3a502ed611b7ddf3b',
  pierkeeper: '1bf86562454fb1da94f5aa77856fb71bc44d31a1'
}
// Give a new deployment time to start before reading its result.
const settle = 15 * 60 * 1000

function api(path) {
  return JSON.parse(execFileSync('gh', ['api', 'repos/' + org + '/' + path],
    {encoding:'utf8', maxBuffer: 32 * 1024 * 1024}))
}

// First parents only, so a promotion counts once. Oldest first.
function history(repo, read) {
  const commits = new Map()
  const changes = []
  let page = 0
  let sha
  while (sha !== starts[repo]) {
    if (!commits.has(sha)) {
      const batch = read(repo + '/commits?sha=production&per_page=100&page=' + ++page)
      if (!batch.length) throw Error('Missing production baseline for ' + repo)
      sha ||= batch[0].sha
      for (const c of batch) commits.set(c.sha, c)
      continue
    }
    const change = commits.get(sha)
    changes.push(change)
    if (!change.parents.length) throw Error('Missing production baseline for ' + repo)
    sha = change.parents[0].sha
  }
  return changes.reverse()
}

// Return the reason to wait, or nothing when the release is live.
function waiting(repo, sha, released, read) {
  if (Date.now() - new Date(released) < settle) return 'The release is less than 15 minutes old.'
  // GitHub starts these runs on the production push. A protected Tools promotion
  // has none, because its publisher verifies the live tool before it merges.
  const runs = read(repo + '/actions/runs?event=push&branch=production&per_page=100&head_sha=' + sha).workflow_runs
  if (runs.some(r => r.status !== 'completed')) return 'The release checks are still running.'
  if (runs.some(r => !['success','skipped','neutral'].includes(r.conclusion))) return 'A release check failed.'
}

function pending(repo, read = api) {
  const known = new Set(rows.map(r => r.source))
  const changes = []
  for (const {sha, commit, html_url} of history(repo, read)) {
    const source = repo + '@' + sha
    if (known.has(source)) continue
    const pr = read(repo + '/commits/' + sha + '/pulls').find(p =>
      p.base.ref === 'production' && p.merged_at && p.merge_commit_sha === sha)
    const released = commit.committer.date
    const date = new Date(released).toISOString().slice(0,10)
    // The author of a fork PR can edit its text after the merge.
    const trusted = !pr || pr.head.repo?.full_name === pr.base.repo.full_name
    const body = trusted ? pr?.body || commit.message : ''
    const notes = Array.from(body.matchAll(/^Release note \(([a-z0-9-]+)\):[ \t]*(\S.*)$/gmi),
      ([,tool,note]) => ({date,tool:tool.toLowerCase(),note:note.trim(),source}))
    const reason = body.match(/^No public impact:[ \t]*(\S.*)$/mi)
    if (!notes.length && reason) notes.push({noImpact:reason[1].trim(),source})
    const change = {source, released, url:pr?.html_url || html_url,
      title:pr?.title || commit.message.split('\n')[0], notes}
    if (!notes.length) change.missing = true
    else change.wait = waiting(repo, sha, released, read)
    changes.push(change)
  }
  return changes
}

// Accept each release as a whole. One bad note must not stop the others.
function accept(changes, recorded = rows) {
  const added = []
  for (const change of [...changes].sort((a,b) => new Date(a.released) - new Date(b.released))) {
    if (change.missing || change.wait) continue
    try {
      validate([...recorded, ...added, ...change.notes])
      added.push(...change.notes)
    } catch (error) {
      change.invalid = error.message.split('\n')[0]
    }
  }
  return added
}

function append(text, added) {
  return text.replace(/\s*\]\s*$/, '') + added.map(r => ',\n  ' + JSON.stringify(r)).join('') + '\n]\n'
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
  const added = accept(report)
  if (added.length && process.argv.includes('--write')) {
    const file = path.resolve(__dirname, '../updates.json')
    fs.writeFileSync(file, append(fs.readFileSync(file, 'utf8'), added))
  }
  console.log(JSON.stringify(report, null, 2))
}
module.exports = {pending, accept, append, starts}
