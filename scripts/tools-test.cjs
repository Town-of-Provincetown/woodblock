// Exercise the shared tool connection with Harbormaster Forecast and with the
// Design System starter, which is added to the shell only for this test.
// Serve WoodBlock, Design System and Tools at their live paths first.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const shots = process.env.SHOTS
const home = origin + '/woodblock/'
const starter = {id:'starter', name:'Dock Requests', logo:'woodblock.svg', root:'/design-system/kit/starter/',
  sections:[{id:'home',name:'Requests'},{id:'about',name:'About'}]}
;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    for (const width of [1280, 390, 320]) {
      const context = await browser.newContext({viewport:{width,height:width > 800 ? 860 : 780}, deviceScaleFactor:2, reducedMotion:'reduce'})
      const p = await context.newPage()
      const errors = []
      p.on('pageerror', e => errors.push(e.message))
      p.setDefaultTimeout(8000)
      await p.route('**/woodblock/tools.js', async r => {
        const response = await r.fetch()
        await r.fulfill({response, body:await response.text() + '\nintegrations.push(' + JSON.stringify(starter) + ')'})
      })
      const f = p.frameLocator('main iframe')
      const title = text => p.waitForFunction(t => document.querySelector('#page')?.textContent === t, text)
      const settled = () => p.locator('.embed-progress').waitFor({state:'detached'})
      const fits = async name => {
        const over = await p.evaluate(() => {
          const boxes = [...document.querySelectorAll('header .location, header #search')].map(e => e.getBoundingClientRect())
          return {page:document.documentElement.scrollWidth - innerWidth, clash:boxes[0].right - boxes[1].left}
        })
        assert(over.page <= 0 && over.clash <= 0, `${name} header at ${width}: ${JSON.stringify(over)}`)
        const inner = await f.locator('html').evaluate(e => e.scrollWidth - e.clientWidth)
        assert(inner <= 0, `${name} content overflows by ${inner} at ${width}`)
      }
      const shot = async name => { if (shots) await p.screenshot({path:`${shots}/${name}-${width}.png`}) }

      // A new tool built from the starter, with no styles of its own.
      await p.goto(home + '#/starter')
      await f.getByRole('heading', {name:'Dock Requests', exact:true}).waitFor()
      await settled(); await title('Requests')
      assert.equal(await f.locator('[data-standalone]').isVisible(), false)
      await f.getByRole('button', {name:'Waiting'}).click()
      assert.equal(await f.locator('#rows tr').count(), 1)
      await f.getByRole('button', {name:'All'}).click()
      await fits('starter'); await shot('starter')
      await f.getByRole('button', {name:'New request'}).click()
      await f.getByLabel('Name').fill('Example Boat E')
      await f.getByLabel('Slip').fill('D-01')
      await f.getByRole('button', {name:'Save'}).click()
      await f.getByRole('button', {name:'Example Boat E'}).waitFor()
      assert.equal(await f.locator('#rows tr').count(), 5)
      await p.click('#sections summary')
      await p.locator('#sections a').filter({hasText:/^About$/}).click()
      await title('About')
      await f.getByRole('heading', {name:'About Dock Requests'}).waitFor()
      assert.equal(await p.locator('main iframe').count(), 1)
      await p.goBack(); await title('Requests')
      assert.equal(await f.locator('#rows tr').count(), 5, 'switching sections keeps the tool running')

      // The kit reference page.
      await p.goto(home + '#/design-system/kit')
      await f.getByRole('heading', {name:'Tool Kit', exact:true}).waitFor()
      await settled(); await fits('kit'); await shot('kit')

      // An existing tool that spans two documents.
      await p.goto(home)
      await p.click('.square[href*="harbormaster-forecast"]')
      await f.locator('#sim-badge').waitFor({state:'visible'})
      await settled(); await title('Live Map')
      assert.equal(await f.locator('h1').isVisible(), false)
      await f.locator('#app-root[data-mode=live]').waitFor()
      const switcher = p.locator('#tools summary')
      assert.equal(await switcher.getAttribute('aria-label'), 'WB – WoodBlock tools')
      await switcher.press('Enter')
      await p.locator('#tools[open]').waitFor()
      await p.keyboard.press('Escape')
      assert(await switcher.evaluate(el => !el.parentNode.open && document.activeElement === el))
      await fits('forecast'); if (shots) await p.waitForTimeout(2500)
      await shot('forecast')
      const simulation = async () => {
        await title('Simulation')
        await f.locator('#app-root[data-mode=simulation]').waitFor()
        assert.match(await f.locator('#sim-badge').innerText(), /fictional/)
        assert.equal(await f.locator('h1').isVisible(), false)
        assert.equal(await f.locator('html').evaluate(() => location.search), '?embed=woodblock&layout=v1')
        assert(p.url().endsWith('#/harbormaster-forecast/simulation'))
        await fits('simulation')
      }
      await f.locator('#switch-mode').click()
      await simulation()
      await p.goBack(); await title('Live Map')
      await f.locator('#app-root[data-mode=live]').waitFor()
      await p.goForward(); await simulation()
      await p.reload(); await simulation()
      await f.locator('#switch-mode').click()
      await title('Live Map')
      await f.locator('#app-root[data-mode=live]').waitFor()
      await f.locator('#switch-mode').press('Control+k')
      await p.locator('#search input:focus').waitFor()
      await p.keyboard.type('simulator')
      await p.locator('#results a[href$="/simulation"]').click()
      await simulation()
      const section = async name => {
        await p.click('#sections summary')
        await p.locator('#sections a').filter({hasText:new RegExp('^'+name+'$')}).click()
        await title(name)
      }
      await section('Stations')
      await f.locator('#station-observations').waitFor()
      await f.locator('#water-details[open]').waitFor()
      assert(p.url().endsWith('#/harbormaster-forecast/stations'))
      await p.fill('#search input', 'playback')
      await p.locator('#results a[href$="/history"]').click()
      await title('History')
      await f.locator('#history-controls').waitFor()
      await settled(); await fits('history')
      assert(p.url().endsWith('#/harbormaster-forecast/history'))
      assert.equal(await p.locator('#sections a').filter({hasText:'Open directly'}).evaluate(a => a.href),
        origin + '/tools/harbormaster-forecast/#history')
      await p.reload()
      await title('History')
      await f.locator('#history-controls').waitFor()
      await section('Live Map')
      await f.locator('#app-root[data-mode=live]').waitFor()
      await f.locator('#history-controls').waitFor({state:'hidden'})
      await f.locator('#public-view').selectOption('marine')
      await p.waitForURL(home + '#/harbormaster-forecast?time=now&view=marine')
      await section('Forecast Data')
      await title('Forecast Data')
      await f.getByRole('heading', {name:'MacMillan Pier forecast data'}).waitFor()
      await settled(); assert(p.url().endsWith('#/harbormaster-forecast/data'))
      await fits('forecast data'); if (shots) await p.waitForTimeout(1500)
      await shot('forecast-data')
      await f.locator('a[data-section=home]').first().click()
      await title('Live Map'); await settled()
      await p.goBack(); await title('Forecast Data'); await settled()
      // Static registration supports direct URLs before manifest enrichment.
      await p.route('**/harbormaster-forecast/woodblock.json', r => r.abort())
      await p.goto(home + '#/harbormaster-forecast/simulation')
      await simulation()
      const direct = await p.locator('#sections a').filter({hasText:'Open directly'}).getAttribute('href')
      await p.goto(direct)
      await p.locator('#app-root[data-mode=simulation] h1').waitFor()
      await p.goto(home + '#/harbormaster-forecast/unknown')
      assert.equal(await p.locator('main iframe').count(), 0)
      await p.goto(home + 'staging/#/harbormaster-forecast')
      assert.equal(await p.locator('main iframe').getAttribute('src'), origin + '/tools/staging/harbormaster-forecast/?embed=woodblock&layout=v1#home')

      // A single-page tool that keeps its own header outside WoodBlock.
      await p.goto(home)
      assert.equal(await p.locator('#tools summary').getAttribute('aria-label'), 'WoodBlock tools')
      await p.click('.square[href*="bigboard"]')
      await f.locator('#pipelines .repo').first().waitFor({timeout:20000})
      await settled(); assert.equal((await p.innerText('#page')).trim(), 'Bigboard')
      assert.equal(await p.locator('#sections').count(), 0)
      assert.equal(await f.locator('h1').isVisible(), false)
      await fits('bigboard'); await shot('bigboard')
      await f.locator('.stamp [data-about]').click()
      assert(await f.locator('#drawer').isVisible())
      await f.locator('#close').click()
      assert(p.url().endsWith('#/bigboard'))
      assert.deepEqual(errors, [])
      await context.close()
      console.log('Tools passed at', width)
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
