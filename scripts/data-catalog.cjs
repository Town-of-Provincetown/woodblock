// Serve site/ at /woodblock/, the Design System at /design-system/ and the
// catalog browser at /data-catalog/.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const shots = process.env.SHOTS
const home = origin + '/woodblock/'
const direct = origin + '/data-catalog/'

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    for (const width of [1280, 390, 320]) {
      const page = await browser.newPage({viewport:{width,height:800}, reducedMotion:'reduce'})
      page.setDefaultTimeout(8000)
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      const frame = page.frameLocator('main iframe')
      const at = path => page.waitForURL(home + '#/data-catalog' + path)
      const title = text => page.waitForFunction(t => document.querySelector('#page')?.textContent === t, text)
      const tab = async name => {
        await frame.locator('nav[aria-label=Catalog] [aria-current]').filter({hasText:name}).waitFor()
        await title(name)
      }
      const open = name => frame.locator('nav[aria-label=Catalog]').getByText(name,{exact:true}).click()
      const settled = () => page.locator('.embed-progress').waitFor({state:'detached'})
      const provider = name => frame.locator('.hero h1').filter({hasText:name}).waitFor()
      const pressed = selector => frame.locator(selector + '[aria-pressed=true]').waitFor({state:'attached'})

      await page.goto(home)
      const tile = page.locator('.square[href$="#/data-catalog"]')
      await tile.click()
      await at(''); await tab('Explore'); await settled()
      const over = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('header .location, header #search')].map(e => e.getBoundingClientRect())
        return {page:document.documentElement.scrollWidth - innerWidth, clash:boxes[0].right - boxes[1].left}
      })
      assert(over.page <= 0 && over.clash <= 0, 'header at ' + width + ' ' + JSON.stringify(over))
      if (shots) await page.screenshot({path:`${shots}/explore-${width}.png`})

      // Each tab, subject and provider is one step in the browser history.
      await frame.getByText('Weather & Ocean',{exact:true}).click()
      await at('/datasets/weather'); await tab('Datasets')
      await open('Providers')
      await at('/providers'); await tab('Providers')
      await frame.locator('.directory a').filter({hasText:'Town of Provincetown'}).click()
      await at('/providers/town-of-provincetown'); await provider('Town of Provincetown')
      if (shots) await page.screenshot({path:`${shots}/provider-${width}.png`})
      // The page keeps lining up with the logo after the header is redrawn.
      if (width > 1200) {
        await page.waitForFunction(() => {
          const logo = document.querySelector('.location .tool-logo').getBoundingClientRect()
          const frame = document.querySelector('main iframe')
          const hero = frame.contentDocument.querySelector('.hero').getBoundingClientRect()
          return Math.abs(logo.left + logo.width * 66 / 360 - frame.getBoundingClientRect().left - hero.left) < 2
        })
      }
      // Lists and subjects within a provider update the same step.
      await frame.locator('[data-view="2"]').click()
      await at('/providers/town-of-provincetown/tools')
      if (width < 801) await frame.locator('.drawer>summary').click()
      await frame.locator('[data-unit=harbor]').click()
      await at('/providers/town-of-provincetown/harbor-tools')
      const count = await frame.locator('[data-tool]').count()

      await page.reload()
      await provider('Town of Provincetown'); await settled()
      await pressed('[data-view="2"]'); await pressed('[data-unit=harbor]')
      assert.equal(await frame.locator('[data-tool]').count(), count)
      assert.equal(page.url(), home + '#/data-catalog/providers/town-of-provincetown/harbor-tools')

      await page.goBack(); await at('/providers'); await tab('Providers')
      await frame.locator('.directory').waitFor()
      await page.goBack(); await at('/datasets/weather'); await tab('Datasets')
      await frame.locator('.crumb').filter({hasText:'Weather & Ocean'}).waitFor()
      await page.goBack(); await at(''); await tab('Explore')
      await page.goForward(); await at('/datasets/weather'); await tab('Datasets')

      // A search keeps its results on Back. The tab itself clears it.
      await open('Explore'); await at(''); await tab('Explore')
      await frame.locator('form input').fill('PVHM3')
      await frame.locator('form button').click()
      await at('/datasets'); await tab('Datasets')
      const rows = frame.locator('[data-record]')
      assert.equal(await rows.count(), 3)
      await open('Stations'); await at('/stations'); await tab('Stations')
      await page.goBack(); await at('/datasets'); await tab('Datasets')
      assert.equal(await rows.count(), 3)
      await open('Datasets')
      await rows.nth(3).waitFor()

      // The WoodBlock header reaches the same sections in the same frame.
      assert.equal(await page.locator('main iframe').count(), 1)
      await page.locator('#sections summary').click()
      await page.locator('#sections a').filter({hasText:/^Tools$/}).click()
      await at('/tools'); await tab('Tools')
      await frame.locator('[data-tool]').first().click()
      await frame.locator('dialog[open]').waitFor()

      // Pasted links open the view. A retired one opens its page.
      for (const [path,check] of [
        ['/datasets/map-layers', () => frame.locator('[value="Map layers"]:checked').waitFor({state:'attached'})],
        ['/providers/noaa/nwps-stations', () => pressed('[data-unit=NWPS]')],
        ['/providers/closed-agency', () => frame.locator('.directory').waitFor()]
      ]) {
        await page.goto('about:blank')
        await page.goto(home + '#/data-catalog' + path)
        await check(); await settled()
        await page.waitForTimeout(200)
        assert.equal(page.url(), home + '#/data-catalog' + path)
      }

      await page.goto(home)
      await tile.waitFor()
      await page.route('**/data-catalog/?embed=woodblock*', r => r.fulfill({status:503,body:'Unavailable'}))
      await tile.click()
      await page.locator('.embed-fallback a').waitFor({timeout:12000})
      assert.equal(await page.locator('.embed-fallback a').evaluate(a => a.href.split('#')[0]), direct)
      assert.deepEqual(errors, [])
      await page.close()
      console.log('Data Catalog passed at', width)
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
