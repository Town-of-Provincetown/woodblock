// Serve site/ at /woodblock/ and the catalog browser at /data-catalog/.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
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
      await page.goto(home)
      const tile = page.locator('.square[href$="#/data-catalog"]')
      await tile.click()
      await page.waitForURL(home + '#/data-catalog')
      const frame = page.frameLocator('iframe[title="Data Catalog"]')
      const entries = frame.locator('#catalog-list [role="option"]')
      await entries.first().waitFor()
      await page.locator('.embed-progress').waitFor({state:'detached'})
      assert.equal(await page.locator('.direct-link').getAttribute('href'), direct)
      assert.equal(await page.locator('#sections').count(), 0)
      await frame.locator('#search-input').fill('zzzz-no-matches')
      await entries.first().waitFor({state:'detached'})
      await frame.locator('#clear-filters').click()
      await entries.first().click()
      await frame.locator('#detail-content').waitFor()
      await page.goBack()
      await tile.waitFor()
      await page.route('**/data-catalog/?embed=woodblock*', r => r.fulfill({status:503,body:'Unavailable'}))
      await page.locator('#tools summary').click()
      await page.locator('#tools a[href$="#/data-catalog"]').click()
      await page.locator('.embed-fallback a').waitFor()
      assert.equal(await page.locator('.embed-fallback a').getAttribute('href'), direct)
      assert.deepEqual(errors, [])
      await page.close()
      console.log('Data Catalog passed at', width)
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
