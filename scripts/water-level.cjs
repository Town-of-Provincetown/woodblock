// Check the shell without requiring a running NOAA feed or sibling checkout.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.route('**/tools/**', route => route.fulfill({
      contentType:'text/html', body:'<p>Harbor readings</p>'
    }))
    for (const stage of ['', 'development/', 'staging/']) {
      const home = origin + '/woodblock/' + stage
      const direct = origin + '/tools/' + stage + 'water-level/'
      await page.goto(home)
      await page.click('.square[href*="water-level"]')
      await page.frameLocator('main iframe').getByText('Harbor readings').waitFor()
      await page.locator('.embed-progress').waitFor({state:'hidden'})
      assert.equal(page.url(), home + '#/water-level')
      assert.equal(await page.locator('iframe').getAttribute('src'),direct+'?embed=woodblock&layout=v1')
      assert.equal(await page.locator('.direct-link').getAttribute('href'),direct)
      await page.goBack()
      await page.locator('.square').first().waitFor()
    }
  } finally { await browser.close() }
})()
