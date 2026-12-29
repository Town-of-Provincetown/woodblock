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
    assert(await tool.locator('html').evaluate(() => window.sameScene), 'The 3D view stayed open')
    assert.equal(await p.locator('.wb-fallback').count(), 0)
    assert.equal(await p.getByText('Open directly').count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
Promise.all([1440, 390].map(check))
  .then(() => console.log('Digital Twin: ok'))
  .catch(e => { console.error(e); process.exit(1) })
