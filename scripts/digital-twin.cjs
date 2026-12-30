// Digital Twin in WoodBlock: the 3D view fills the window under the header,
// and an asset and a close-up have their own addresses.
const assert = require('node:assert')
const {chromium} = require('playwright')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const shots = process.env.SCREENSHOTS

async function check(width) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
  try {
    const p = await browser.newPage({viewport:{width, height:900}})
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    const tool = p.frameLocator('main iframe')
    const shot = name => shots && p.screenshot({path:`${shots}/${width}-${name}.png`})

    await p.goto(origin + '/woodblock/#/digital-twin')
    await tool.getByRole('button', {name:'Pier', exact:true}).waitFor({timeout:60000})
    await p.locator('.wb-progress').waitFor({state:'detached', timeout:9000})
    assert.equal(await p.locator('.wb-fallback').count(), 0)
    const box = await p.locator('main iframe').boundingBox()
    assert.equal(Math.round(box.width), width, 'The view fills the width')
    assert.equal(Math.round(box.y + box.height), 900, 'The view reaches the bottom')
    assert(await tool.locator('html').evaluate(e => e.scrollWidth <= innerWidth), 'overflows at ' + width)
    assert(await tool.locator('html').evaluate(() => document.fullscreenEnabled), 'Full screen is allowed')
    await shot('home')
    await tool.locator('#btn-views:not([disabled])').waitFor({timeout:60000})
    if (await tool.locator('#drawer.collapsed').count()) await tool.getByRole('button', {name:'Pier', exact:true}).click()
    await tool.locator('#drawer:not(.collapsed)').waitFor({timeout:60000})
    assert(await tool.locator('html').evaluate(e => e.scrollWidth <= innerWidth), 'tools overflow at ' + width)
    await shot('tools')

    await p.goto(origin + '/woodblock/#/digital-twin/asset/elec-panel-thead')
    await tool.locator('.inspector.open').waitFor({timeout:90000})
    assert.match(await tool.locator('.inspector.open').innerText(), /T-Head/)
    await shot('asset')
    await p.goBack()
    await p.waitForURL(url => url.hash === '#/digital-twin')

    await p.goto(origin + '/woodblock/#/digital-twin/focus/ferryBarge')
    await tool.getByRole('button', {name:'Mark damage'}).waitFor({timeout:30000})
    await shot('close-up')
    await tool.locator('.focus-view').getByRole('button', {name:/^(✕|Close)/}).first().click()
    await p.waitForURL(url => url.hash === '#/digital-twin', {timeout:20000})
    await tool.locator('.focus-view').waitFor({state:'detached'})

    // Opening the barge from the tool's own menu moves the address and the
    // heading, and keeps the 3D view running underneath.
    const at = hash => p.waitForURL(url => url.hash === hash, {timeout:20000})
    const heading = text => p.locator('#page', {hasText:text}).waitFor()
    const view = tool.locator('.focus-view')
    const barge = tool.getByRole('button', {name:'Mark damage'})
    await p.goto(origin + '/woodblock/')
    await p.goto(origin + '/woodblock/#/digital-twin')
    await tool.locator('#btn-views:not([disabled])').waitFor({timeout:60000})
    await tool.locator('html').evaluate(() => { window.sameScene = true })
    await tool.locator('#btn-views').click()
    await tool.locator('#board-views-popover [data-focus-asset="ferryBarge"]').click({timeout:10000})
    await barge.waitFor({timeout:30000})
    await at('#/digital-twin/ferry-barge')
    await heading('Ferry Barge')
    await shot('from-views')
    await view.getByRole('button', {name:/^(✕|Close)/}).first().click()
    await at('#/digital-twin')
    await heading('3D view')
    await view.waitFor({state:'detached'})
    await p.goBack()
    await barge.waitFor({timeout:30000})
    await at('#/digital-twin/ferry-barge')
    await p.goBack()
    await at('#/digital-twin')
    await view.waitFor({state:'detached'})
    await p.locator('#sections summary').click()
    await p.locator('#sections').getByRole('link', {name:'Ferry Barge', exact:true}).click()
    await barge.waitFor({timeout:30000})
    await heading('Ferry Barge')
    await p.goBack()
    await view.waitFor({state:'detached'})

    // The same for an asset, found by search.
    await tool.locator('#town-search-input').fill('T-Head')
    await tool.locator('[data-idx]', {hasText:'ELECTRIC'}).first().click({timeout:90000})
    await at('#/digital-twin/asset/elec-panel-thead')
    await tool.locator('#insp-close').click()
    await at('#/digital-twin')
    await p.goBack()
    await at('#/digital-twin/asset/elec-panel-thead')
    await tool.locator('.inspector.open').waitFor({timeout:20000})
    await p.goBack()
    await at('#/digital-twin')
    await tool.locator('.inspector.open').waitFor({state:'detached'}).catch(() => {})
    assert.equal(await tool.locator('.inspector.open').count(), 0)

    // The address follows the scenario, and one step Back leaves it.
    await tool.getByRole('button', {name:'Scenarios', exact:true}).click()
    await at('#/digital-twin/scenarios/level435')
    await heading('Scenarios')
    await tool.locator('#compare-level').click()
    await at('#/digital-twin/scenarios/level950')
    await tool.locator('#compare-ryder').click()
    await at('#/digital-twin/scenarios/level950-ryder')
    await tool.locator('#wind-presets [data-wind="45x30"], #marine-wind-presets [data-wind-preset="ne30"]').click()
    await at('#/digital-twin/scenarios/level950-wind45x30-ryder')
    await shot('scenario')
    await p.goBack()
    await at('#/digital-twin')
    await tool.locator('body[data-workspace="pier"]').waitFor()
    await p.goForward()
    await at('#/digital-twin/scenarios/level950-wind45x30-ryder')
    await tool.locator('body[data-workspace="scenarios"]').waitFor()
    await tool.locator('[data-flood-mode="mcfrm2050"]').click()
    await at('#/digital-twin/scenarios/year2050-wind45x30-ryder')
    // An address someone sent, and the menu.
    await p.evaluate(() => { location.hash = '#/digital-twin/scenarios/level1350-rain20' })
    await tool.locator('#compare-counts', {hasText:'2 in/hr'}).waitFor({timeout:20000})
    await at('#/digital-twin/scenarios/level1350-rain20')
    await p.locator('#sections summary').click()
    await p.locator('#sections').getByRole('link', {name:'3D view', exact:true}).click()
    await at('#/digital-twin')
    await tool.locator('body[data-workspace="pier"]').waitFor()
    assert(await tool.locator('html').evaluate(() => window.sameScene), 'The 3D view stayed open')
    assert.equal(await p.locator('.wb-fallback').count(), 0)
    assert.equal(await p.getByText('Open directly').count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
// The barge's flooding and damage marks are in its address, and a link opens them.
async function links(width) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
  try {
    const open = async address => {
      const context = await browser.newContext({viewport:{width, height:900}})
      const p = await context.newPage()
      p.on('pageerror', e => { throw e })
      await p.goto(origin + address)
      const tool = p.frameLocator('main iframe')
      await tool.getByRole('button', {name:'Mark damage'}).waitFor({timeout:40000})
      return {p, tool, at: hash => p.waitForURL(url => hash.test(url.hash), {timeout:15000})}
    }
    const own = await open('/woodblock/#/digital-twin/ferry-barge')
    const flood = () => own.tool.locator('[data-act="flood"]').click()
    await own.tool.locator('.fv-map [data-container="1"]').click()
    await flood()
    await own.at(/^#\/digital-twin\/ferry-barge\/wet1$/)
    // Reloading keeps this browser's own barge, and changes still go in the address.
    await own.p.reload()
    await own.tool.locator('.fv-map [data-container="4"]').click({timeout:40000})
    await flood()
    await own.at(/\/ferry-barge\/wet14$/)
    await flood()
    await own.at(/\/ferry-barge\/wet1$/)
    // Opening the plain address brings them back.
    await own.p.goto(origin + '/woodblock/')
    await own.p.goto(origin + '/woodblock/#/digital-twin/ferry-barge')
    await own.at(/\/ferry-barge\/wet1$/)
    await own.p.goBack()
    await own.p.waitForURL(url => !url.hash, {timeout:15000})

    // Someone else's link, with a note longer than an ordinary address, in the old and new forms.
    const note = 'Hole <b>"4 in"</b> é ' + 'x'.repeat(150)
    const marks = Buffer.from(JSON.stringify([{c:4, f:'bottom', a:11.5, b:25.3, n:note}])).toString('base64url')
    const old = '/macmillan/?focus=ferryBarge#marks=' + marks + '&wet=4&side=0'
    const code = marks.replaceAll('-', '-0').replaceAll('_', '-1')
    const link = '/woodblock/#/digital-twin/ferry-barge/wet4-noside/' + code
    for (const address of origin.startsWith('https:') ? [old, link] : [link]) {
      const sent = await open(address)
      await sent.at(new RegExp('/wet4-noside/' + code + '$'))
      await sent.tool.locator('.fv-map [data-container="4"]').click()
      await sent.tool.locator('[data-mark="0"]').first().click()
      assert.equal(await sent.tool.locator('[name="note"]').inputValue(), note)
      assert.equal(await sent.tool.locator('html').evaluate(() =>
        localStorage.getItem('macmillan.focus.ferryBarge.marks')), null, 'A link leaves this browser alone')
      await sent.p.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      await sent.tool.locator('[data-act="copy"]').click()
      if (address === link) shots && await sent.p.screenshot({path:`${shots}/${width}-barge-link.png`})
      await sent.tool.locator('.fv-close').click()
      await sent.p.waitForURL(url => url.hash === '#/digital-twin', {timeout:20000})
    }
  } finally {
    await browser.close()
  }
}
Promise.all([1440, 390].flatMap(width => [check(width), links(width)]))
  .then(() => console.log('Digital Twin: ok'))
  .catch(e => { console.error(e); process.exit(1) })
