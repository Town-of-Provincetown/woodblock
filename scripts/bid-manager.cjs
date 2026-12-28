// Bid Manager in WoodBlock: a link to a bid opens that bid, moves inside the
// tool change the address, and Back returns.
const assert = require('node:assert')
const {chromium} = require('playwright')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    for (const width of [1440, 390]) {
      const p = await browser.newPage({viewport:{width, height:900}})
      const errors = []
      p.on('pageerror', e => errors.push(e.message))
      const tool = p.frameLocator('main iframe')
      const at = async (path, heading) => {
        await p.waitForURL(url => url.hash === '#/bid-manager' + path)
        await tool.getByRole('heading', {level:1, name:heading}).waitFor()
        assert(await tool.locator('html').evaluate(e => e.scrollWidth <= innerWidth), path + ' overflows at ' + width)
      }
      const pier = 'MacMillan Pier Floating Dock Piling Replacement'
      await p.goto(origin + '/woodblock/#/bid-manager/bid/bid-ptwn-2026-014/qa')
      await at('/bid/bid-ptwn-2026-014/qa', pier)
      await tool.getByRole('button', {name:/^Announcements/}).click()
      await at('/bid/bid-ptwn-2026-014/announcements', pier)
      await p.goBack()
      await at('/bid/bid-ptwn-2026-014/qa', pier)
      await tool.getByRole('link', {name:/All Bids/}).click()
      await at('', 'Solicitations & Bids')
      await tool.getByRole('link', {name:new RegExp(pier)}).click()
      await at('/bid/bid-ptwn-2026-014/requirements', pier)
      for (const [path, heading] of [['/vendors', 'Vendors Directory'], ['/users', 'Users Control Panel']]) {
        await p.goto(origin + '/woodblock/#/bid-manager' + path)
        await at(path, heading)
      }
      assert.equal(await p.getByText('Open directly').count(), 0)
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log('Bid Manager: ok')
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
