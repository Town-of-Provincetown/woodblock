const assert = require('node:assert/strict')
const {validate, render, dates} = require('./updates.cjs')
const {pending, accept, append, starts} = require('./collect.cjs')
const a = {date:'2026-01-01',tool:'lex',note:'Read an earlier edition.'}
const b = {...a,date:'2026-01-02',note:'Read the current edition.'}
const reason = {noImpact:'Internal test coverage only.'}
validate([a,reason], [a])
for (const rows of [[a], [b,a], [a,a], [a,{}], [a,{...b,tool:'absent'}],
  [a,{...b,date:'2026-02-30'}], [a,{...reason,...b}]]) {
  assert.throws(() => validate(rows,[a]))
}
const recent = render([b,a,reason,{...b,note:'Newest <edition>.'}], s => s.replaceAll('<','&lt;'))
assert(recent.includes('Newest &lt;edition'))
assert(!recent.includes('Read'))
assert(!recent.includes('Internal'))
// A retired tool keeps its history but leaves the homepage.
const old = {...a,tool:'harbormaster-forecast',note:'Replay past forecasts.'}
validate([old,a], [old])
assert(!render([old,a], s => s).includes('Replay'))

// Tiles show the newest date for each tool, and the year only for an older year.
const tiles = dates([b,a,{...a,tool:'bigboard',date:'2025-12-31'},old,reason])
assert.equal(tiles.get('lex'), '<p>Updated <time datetime="2026-01-02">Jan 2</time></p>')
assert.equal(tiles.get('bigboard'), '<p>Updated <time datetime="2025-12-31">Dec 31, 2025</time></p>')
assert.deepEqual([...tiles.keys()].sort(), ['bigboard','lex'])
assert.equal(dates([]).size, 0)

// Three releases, newest first. The middle one is already recorded.
const [tip, middle, first] = ['a','b','c'].map(x => x.repeat(40))
const org = {full_name:'Town-of-Provincetown/lex'}
function scan({body, head = org, runs = [], released = '2026-01-02T23:30:00-05:00'}) {
  const commit = (sha, parent, message = 'Merged') =>
    ({sha, html_url:'https://example.test/' + sha, commit:{message,committer:{date:released}}, parents:[{sha:parent}]})
  return pending('lex', path => {
    if (path.includes('/commits?')) return path.endsWith('page=1')
      ? [commit(tip, middle), commit(middle, first)]
      : [commit(first, starts.lex, 'No public impact: Only a test changed.'), {sha:starts.lex}]
    if (path.includes('/actions/runs?')) return {workflow_runs:path.endsWith(tip) ? runs : []}
    if (path.endsWith(tip + '/pulls')) return [
      {base:{ref:'development'},body:'Ignore'},
      {base:{ref:'production',repo:org},head:{repo:head},merged_at:'today',merge_commit_sha:tip,title:'Change',body}]
    return []
  })
}
const line = 'Summary\r\n\r\nRelease note (lex): Read the current edition.\r\n'
const note = {date:'2026-01-03',tool:'lex',note:'Read the current edition.',source:'lex@' + tip}
const internal = {noImpact:'Only a test changed.',source:'lex@' + first}
// A release without a note stays listed and does not hide the others.
const ready = scan({body:line, runs:[{status:'completed',conclusion:'success'}]})
assert.deepEqual(ready.map(c => c.source), ['lex@' + first, 'lex@' + middle, 'lex@' + tip])
assert(ready[1].missing)
assert.deepEqual(accept(ready, [a]), [internal, note])
// Wait for the live release, and never trust text from a fork.
for (const options of [
  {body:line, runs:[{status:'in_progress',conclusion:null}]},
  {body:line, runs:[{status:'completed',conclusion:'failure'}]},
  {body:line, released:new Date().toISOString()},
  {body:line, head:{full_name:'someone/lex'}},
  {body:line, head:{repo:null}},
  {body:'Release note (lex):\r\nRead the current edition.'},
  {body:'No note here.'}
]) assert(!accept(scan(options), [a]).some(r => r.source === note.source))
// One bad note must not stop the others.
const bad = scan({body:'Release note (absent): Read the current edition.'})
assert.deepEqual(accept(bad, [a]), [internal])
assert.match(bad[2].invalid, /Unknown tool absent/)
assert.deepEqual(JSON.parse(append('[\n  ' + JSON.stringify(a) + '\n]\n', [internal, note])), [a, internal, note])
