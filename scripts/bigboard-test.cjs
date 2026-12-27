// Test the status line on Home and the BigBoard page with fixed records.
// It needs no network and no other site. The Design System styles are optional.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const site = path.join(__dirname, '../site')
const design = process.env.DESIGN_SYSTEM || path.join(__dirname, '../../design-system')
const shots = process.env.SHOTS
const origin = 'https://woodblock.test'
const home = origin + '/woodblock/'
const types = {'.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2'}
const sha = c => c.repeat(40)
const run = 'https://github.com/Town-of-Provincetown/lex/actions/runs/1'

// This runs in the page in place of the Tools engine.
function engine(state) {
  const gate = (state, sha, link) => ({state, head:sha, at:'2026-12-24T17:28:24Z', link, gate:'Deploy'})
  const na = {state:'na', head:null}
  const model = {
    repos:{
      pierkeeper:{ci:{state:'ok',label:'Dev health'}, open:[180,2], gates:[gate('ok',sha('a')),gate('ok',sha('b')),gate('ok',sha('c'))]},
      lex:{ci:{state:'ok',label:'Tests',link:'javascript:alert(1)'}, open:[0,1], gates:[gate('ok',sha('d')),gate('ok',sha('d')),gate(state.lex || 'ok',sha('e'),run)]},
      woodblock:{ci:{state:'ok',label:'<b>Checks</b>'}, open:[0,0], gates:[na,na,gate('ok',sha('f'))]},
      tools:{ci:{state:'ok'}, open:[1,1], gates:[], projects:[
        {id:'bigboard',name:'Bigboard',direct:true,work:[[],[]],check:{state:'ok'},stages:[na,na,{state:'ok'}]},
        {id:'portal',name:'Portal',hidden:true,work:[[],[]],check:{state:'na'},stages:[na,na,na]},
        {id:'agents',name:'Agents',direct:true,work:[['x'],[]],check:{state:'ok'},stages:[na,na,{state:state.agents || 'ok',head:sha('1'),run:{at:'2026-12-27T19:07:19Z',link:run}}]}]}
    },
    issues:{'lex#5':{title:'Search is slow',state:'CLOSED',at:'2026-12-20T00:00:00Z'},'lex#6':{title:'Only mentioned',state:'OPEN',at:'2026-12-19T00:00:00Z'},
      ...Object.fromEntries(Array.from({length:20},(_,i)=>['pierkeeper#'+(100+i),{title:'Task '+i,state:'OPEN',at:'2026-12-01T00:00:00Z'}]))},
    pulls:{'lex#7':{title:'Speed up <i>search</i>',state:'MERGED',merged:'2026-12-24T00:00:00Z',at:'2026-12-24T00:00:00Z',flags:'--D',sha:sha('e'),branch:'release/fast',issues:{'lex#5':'Closes','lex#6':'Mention'}},
      'lex#17':{title:'Next page',state:'OPEN',at:'2026-12-26T00:00:00Z',flags:'---',issues:{}},
      'pierkeeper#8':{title:'New map',state:'MERGED',merged:'2026-12-25T00:00:00Z',at:'2026-12-25T00:00:00Z',flags:'D--',issues:{}}}
  }
  return `const Bigboard = {
    minute:60000, shown:['pierkeeper','tools','lex','woodblock'], client:() => ({}), isSnapshot:() => true,
    model:cache => ({...${JSON.stringify(model)}, at:cache.at}),
    async sync(api, cache) {
      window.syncs = (window.syncs || 0) + 1
      if (${!!state.syncFails}) throw Error('Rate limit')
      return {...cache, at:new Date().toISOString()}
    }
  }`
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  async function visit(width, state = {}) {
    const context = await browser.newContext({viewport:{width,height:width > 800 ? 860 : 780}, deviceScaleFactor:2, reducedMotion:'reduce'})
    const p = await context.newPage()
    p.setDefaultTimeout(6000)
    p.errors = []; p.engines = 0
    p.on('pageerror', e => p.errors.push(e.message))
    await context.route('**/*', async r => {
      const url = new URL(r.request().url())
      if (url.pathname.endsWith('/snapshot.json')) {
        if (state.offline) return r.abort()
        return r.fulfill({headers:{'access-control-allow-origin':'*'}, json:{version:1, at:state.at || new Date().toISOString(), repos:{lex:{}}}})
      }
      if (url.origin !== origin) return r.abort()
      if (url.pathname === '/tools/bigboard/assets/github.js') {
        p.engines++
        return state.offline ? r.abort() : r.fulfill({contentType:'text/javascript', body:engine(state)})
      }
      const [, root, ...rest] = url.pathname.split('/')
      const base = {woodblock:site, 'design-system':design}[root]
      const file = base && path.join(base, rest.join('/') || 'index.html')
      if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return r.fulfill({status:404, body:''})
      return r.fulfill({contentType:types[path.extname(file)] || 'application/octet-stream', body:fs.readFileSync(file)})
    })
    return p
  }
  const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const headerFits = p => p.evaluate(() => document.querySelector('header .wb-trail').getBoundingClientRect().right <= document.querySelector('header #search').getBoundingClientRect().left)
  const line = '#status-line [data-overall]'
  try {
    await Promise.all([1440, 390, 320].map(async width => {
      const p = await visit(width)
      await p.goto(home)
      assert.equal(await p.locator('#tools a:has-text("BigBoard"), .square:has-text("BigBoard")').count(), 0)
      assert.equal(p.engines, 0, 'Home must not read the records before the line is near')
      await p.locator('#status-line').scrollIntoViewIfNeeded()
      await p.locator(line + ' [data-kind=ok]').waitFor()
      assert.equal((await p.innerText(line)).trim(), 'All 4 verified')
      assert.match(await p.innerText('#status-line [data-checked]'), /^Checked \w{3} \d+ at \d+:\d\d [AP]M ET$/)
      assert((await overflow(p)) <= 0)
      if (shots) await p.screenshot({path:`${shots}/home-${width}.png`})

      await p.click('#status-line a')
      await p.locator('#bigboard table').first().waitFor()
      assert.equal(p.url(), home + '#/bigboard')
      assert.equal((await p.innerText('#page')).trim(), 'BigBoard')
      assert.equal(await p.title(), 'BigBoard · WoodBlock')
      assert.equal(await p.locator('main iframe').count(), 0)
      assert(await p.locator('footer').isVisible())
      // Tile order first, then the rest, and WoodBlock itself last.
      assert.deepEqual(await p.locator('[data-row]').allInnerTexts().then(x => x.map(t => t.trim())), ['Agents','Lex','PierKeeper','WoodBlock'])
      assert.equal(await p.locator('[data-row] img').count(), 4)
      assert.equal(await p.evaluate(() => [...document.querySelectorAll('#bigboard img')].every(i => i.complete && i.naturalWidth)), true)
      assert((await overflow(p)) <= 0 && await headerFits(p), 'page overflows at ' + width)

      await p.click('[data-row=lex]')
      assert.match(await p.innerText('.wb-detail'), /Production\s+Passed\. Deploy ↗ Change eeeeeee\. Dec 24 at 12:28 PM ET\./)
      assert.deepEqual(await p.locator('.wb-detail a').evaluateAll(a => a.map(x => x.href)), [run], 'only known addresses become links')
      assert.equal(await p.evaluate(() => document.activeElement.dataset.row), 'lex')
      assert((await overflow(p)) <= 0)
      if (shots) await p.screenshot({path:`${shots}/page-${width}.png`, fullPage:true})
      await p.click('[data-row=lex]')
      assert.equal(await p.locator('.wb-detail').count(), 0)

      await p.click('[data-view=bad]')
      await p.getByText('Nothing needs attention.').waitFor()
      await p.click('[data-view=all]')

      const found = async text => {
        await p.fill('#bigboard input', text)
        return p.locator('#bigboard section').last().locator('tbody tr').evaluateAll(rows => rows.map(r => [...r.children].map(c => c.innerText.trim())))
      }
      assert.equal((await found('')).length, 12)
      await p.click('text=Show more')
      assert.equal(await p.locator('#bigboard section').last().locator('tbody tr').count(), 24)
      for (const query of ['#7', 'lex#7', 'https://github.com/Town-of-Provincetown/lex/pull/7', 'eeeeeee', 'release/fast', 'speed SEARCH']) {
        const rows = await found(query)
        assert.equal(rows.length, 1, query)
        assert.equal(rows[0][0], 'Speed up <i>search</i> #7 ↗', 'titles are text')
        assert.match(rows[0][2], /Live/)
      }
      assert.match((await found('Search is slow'))[0][2], /Live/, 'an issue follows its merged pull request')
      assert.match((await found('Only mentioned'))[0][2], /Open/, 'a mention is not a fix')
      assert.match((await found('New map'))[0][2], /On development/)
      await found('zzz')
      await p.getByText('No change matches that.').waitFor()

      // Search finds the page. Back returns Home with the line intact.
      await p.goBack()
      await p.locator('.welcome').waitFor()
      assert.equal(await p.evaluate(() => document.body.className), 'wb')
      await p.locator(line + ' [data-kind=ok]').waitFor()
      await p.fill('#query', 'status')
      await p.locator('#results a').filter({hasText:'BigBoard'}).click()
      await p.locator('#bigboard h1').waitFor()
      assert.deepEqual(p.errors, [])
      await p.context().close()
      console.log('BigBoard passed at', width)
    }))

    // Trouble shows on Home by name, and the filter keeps only those rows.
    let p = await visit(390, {lex:'failed', agents:'unknown'})
    await p.goto(home)
    await p.locator('#status-line').scrollIntoViewIfNeeded()
    await p.locator(line + ' [data-kind=stop]').waitFor()
    assert.equal((await p.innerText(line)).replace(/\s+/g, ' ').trim(), 'Agents: not verified Lex: release failed The other 2 are verified.')
    if (shots) await p.screenshot({path:shots + '/trouble-390.png'})
    await p.goto(home + '#/bigboard')
    await p.locator('[data-row]').first().waitFor()
    await p.click('[data-view=bad]')
    assert.equal(await p.locator('[data-row]').count(), 2)
    assert.equal((await p.locator('tr:has([data-row=lex]) td').first().innerText()).trim(), 'Release failed')
    assert.deepEqual(p.errors, [])
    await p.context().close()

    // An old snapshot is refreshed. A refused refresh keeps it and says so.
    p = await visit(1440, {at:'2026-12-20T17:00:00Z'})
    await p.goto(home + '#/bigboard')
    await p.waitForFunction(() => window.syncs === 1)
    await p.waitForFunction(() => !document.querySelector('#bigboard').innerText.includes('Dec 20 at'))
    await p.context().close()
    p = await visit(1440, {at:'2026-12-20T17:00:00Z', syncFails:true})
    await p.goto(home + '#/bigboard')
    await p.getByText('GitHub did not answer. This is the last successful check.').waitFor()
    assert.match(await p.innerText('#bigboard'), /Checked Dec 20 at 12:00 PM ET/)
    assert.equal(await p.locator('[data-row]').count(), 4)
    await p.context().close()

    // Nothing loads. Home still works and the page explains itself.
    p = await visit(1440, {offline:true})
    await p.goto(home + '#/bigboard')
    await p.getByText('The release records did not load.').waitFor()
    await p.goto(home + '#')
    await p.locator('.square').first().waitFor()
    assert.equal(await p.locator('#status-line a').isVisible(), true)
    assert.deepEqual(p.errors, [])
    console.log('Trouble, old records and missing records passed')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
