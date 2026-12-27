const assert = require('node:assert/strict')
const tools = require('../tools.json')
const directory = new Map(tools.map(t => [t.id, t]))
directory.set('woodblock', {name: 'WoodBlock', url: './'})
// The status page is part of WoodBlock. It has no tile.
directory.set('bigboard', {name: 'BigBoard', url: './#/bigboard'})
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

// The newest note for each tool, newest first.
function latest(rows) {
  const published = rows.filter(r => r.note && !retired.has(r.tool)).reverse().sort((a,b) => b.date.localeCompare(a.date))
  const newest = new Map()
  for (const row of published) if (!newest.has(row.tool)) newest.set(row.tool, row)
  return newest
}

// The date line on each tile. A tool with no note has no line. The year
// appears only when it differs from the year of the newest note.
function dates(rows) {
  const newest = latest(rows)
  const year = [...newest.values()][0]?.date.slice(0,4)
  return new Map([...newest].map(([tool, {date}]) => {
    const when = new Date(date).toLocaleDateString('en-US', {timeZone:'UTC',month:'short',day:'numeric',
      ...(date.startsWith(year) ? {} : {year:'numeric'})})
    return [tool, '<p>Updated <time datetime="' + date + '">' + when + '</time></p>']
  }))
}

function render(rows, escape) {
  const recent = []
  for (const {date,tool,note} of latest(rows).values()) {
    const {url,name} = directory.get(tool)
    const when = new Date(date).toLocaleDateString('en-US', {timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
    const link = '<a class="change" href="' + escape(url) + '"><strong>' + escape(name) +
      '</strong><span>' + escape(note) + '</span><time datetime="' + date + '">' + when + '</time></a>'
    recent.push(link)
  }
  return recent.join('\n')
}

module.exports = {validate, render, dates}
