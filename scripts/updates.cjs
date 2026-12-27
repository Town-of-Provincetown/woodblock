const assert = require('node:assert/strict')
const tools = require('../tools.json')
const directory = new Map(tools.map(t => [t.id, t]))
directory.set('woodblock', {name: 'WoodBlock', url: './'})
// The ledger keeps the notes of a retired tool. The homepage leaves them out.
const retired = new Set(['harbormaster-forecast'])

function validate(rows, base) {
  assert(Array.isArray(rows))
  const seen = new Set()
  for (const row of rows) {
    const {date, tool, note, noImpact, source} = row
    const fields = noImpact ? ['noImpact'] : ['date','tool','note']
    if (source) {
      assert.match(source, /^(tools|macmillan|pierkeeper|design-system|lex|data-catalog)@[a-f0-9]{40}$/)
      fields.push('source')
    }
    assert.deepEqual(Object.keys(row).sort(), fields.sort())
    const text = noImpact || note
    assert.equal(typeof text, 'string')
    assert(text.trim() === text && text.length >= 12 && text.length <= 200 && !/[\r\n]/.test(text), 'Write a short note or reason')
    if (!noImpact) {
      assert(directory.has(tool) || retired.has(tool), 'Unknown tool ' + tool)
      assert.match(date, /^\d{4}-\d\d-\d\d$/)
      assert.equal(new Date(date).toISOString().slice(0,10), date)
      assert(date <= new Date().toISOString().slice(0,10), 'Future release date')
      const key = JSON.stringify([date,tool,note])
      assert(!seen.has(key), 'Duplicate release note')
      seen.add(key)
    }
  }
  if (base) {
    assert.deepEqual(rows.slice(0,base.length), base, 'Keep previous release decisions intact')
    assert(rows.length > base.length, 'Append a release note or a noImpact reason to updates.json')
  }
}

function render(rows, escape) {
  const published = rows.filter(r => r.note && !retired.has(r.tool)).reverse().sort((a,b) => b.date.localeCompare(a.date))
  const latest = new Set()
  const recent = []
  for (const {date,tool,note} of published) {
    if (latest.has(tool)) continue
    const {url,name} = directory.get(tool)
    const when = new Date(date).toLocaleDateString('en-US', {timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
    const link = '<a class="change" href="' + escape(url) + '"><strong>' + escape(name) +
      '</strong><span>' + escape(note) + '</span><time datetime="' + date + '">' + when + '</time></a>'
    recent.push(link)
    latest.add(tool)
  }
  return recent.join('\n')
}

module.exports = {validate, render}
