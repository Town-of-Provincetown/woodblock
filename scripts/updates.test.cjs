const assert = require('node:assert/strict')
const {validate, render} = require('./updates.cjs')
const {pending} = require('./collect.cjs')
const a = {date:'2026-01-01',tool:'lex',note:'Read an earlier edition.'}
const b = {...a,date:'2026-01-02',note:'Read the current edition.'}
const reason = {noImpact:'Internal test coverage only.'}
validate([a,reason], [a])
for (const rows of [[a], [b,a], [a,a], [a,{}], [a,{...b,tool:'absent'}],
  [a,{...b,date:'2026-02-30'}], [a,{...reason,...b}]]) {
  assert.throws(() => validate(rows,[a]))
}
const {recent,history} = render([b,a,reason,{...b,note:'Newest <edition>.'}], s => s.replaceAll('<','&lt;'))
assert(recent.includes('Newest &lt;edition'))
assert(!recent.includes('Read'))
assert(history.indexOf('current') < history.indexOf('earlier'))
assert(!history.includes('Internal'))
const tip = 'a'.repeat(40)
const parent = '75ff3395614a06a28ca7be6b91794063dd4a5e07'
const candidates = pending('lex', path => {
  if (path.endsWith('/pulls')) return [
    {base:{ref:'development'},body:'Ignore'},
    {base:{ref:'production'},merged_at:'today',merge_commit_sha:tip,
      body:'Release note (lex): Read the current edition.'}]
  if (path.endsWith(parent)) return {sha:parent}
  return {sha:tip,commit:{committer:{date:b.date},message:'Merged'},parents:[{sha:parent}]}
})
assert.deepEqual(candidates[0].notes,[{...b,source:'lex@'+tip}])
