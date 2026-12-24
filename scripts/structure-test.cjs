// Run against the same local Pages layout as lex-test.cjs. Use disposable drafts.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    for (const width of [1280,390,320]) {
      // Optional authenticated browser state must belong to a disposable staff test account.
      const storageState = process.env.LEX_STAFF_TEST_STATE
      const page = await browser.newPage({viewport:{width:1280,height:860},storageState})
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(origin + '/woodblock/#/lex/structure')
      const f = page.frameLocator('main iframe')
      if (!storageState) {
        await page.setViewportSize({width,height:840})
        await f.locator('html[data-embed] #structure-access').waitFor()
        assert.equal(await f.locator('.editwrap, #all').count(),0)
        assert.equal(await page.locator('#sections a[href$="/structure"]').count(),0)
        assert.deepEqual(errors,[])
        await page.close()
        console.log('Public Structure gate passed at',width)
        continue
      }
      await f.locator('html[data-embed] #all').waitFor()
      await page.locator('.embed-progress').waitFor({state:'detached'})
      await page.setViewportSize({width,height:840})
      const pane = f.locator('.sourceblocks')
      await pane.evaluate(el => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert(await pane.evaluate(el => {
        const anchor = el.querySelector('.here')
        return anchor.textContent.includes('4-2-1.') &&
          Math.abs(anchor.getBoundingClientRect().top - el.getBoundingClientRect().top) < 2
      }), 'Selected passage should stay aligned after resize')
      assert(await f.locator('.editwrap').evaluate(el => el.scrollWidth <= innerWidth))
      if (width < 780) {
        await f.locator('.selection-jump').click()
        assert(await f.locator('#format').evaluate(el => document.activeElement === el))
      }
      const source = await pane.locator('.pick span').allTextContents()
      await f.locator('#all').click()
      const selected = await pane.locator('.pick:has(:checked) span').allTextContents()
      assert.equal(selected.length,8)
      await f.locator('#group').click()
      assert.deepEqual(await f.locator('dialog li').allTextContents(),selected)
      await f.locator('#back').click()
      await f.locator('#group').click()
      await f.locator('#apply').click()
      await f.locator('#undo').waitFor()
      assert.equal(await pane.locator('.saved').count(),8)
      await f.locator('#undo').click()
      assert.equal(await pane.locator('.saved').count(),0)
      assert.deepEqual(await pane.locator('.pick span').allTextContents(),source)
      assert.deepEqual(errors,[])
      await page.close()
      console.log('Structure passed at',width)
    }
  } finally { await browser.close() }
})()
