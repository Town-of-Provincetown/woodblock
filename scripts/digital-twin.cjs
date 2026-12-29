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
    await tool.locator('#local-tools').waitFor({timeout:60000})
    await p.locator('.wb-progress').waitFor({state:'detached', timeout:9000})
    assert.equal(await p.locator('.wb-fallback').count(), 0)
    const box = await p.locator('main iframe').boundingBox()
    assert.equal(Math.round(box.width), width, 'The view fills the width')
    assert.equal(Math.round(box.y + box.height), 900, 'The view reaches the bottom')
    assert(await tool.locator('html').evaluate(e => e.scrollWidth <= innerWidth), 'overflows at ' + width)
    assert(await tool.locator('html').evaluate(() => document.fullscreenEnabled), 'Full screen is allowed')
    await tool.locator('#load-town').waitFor({timeout:60000})
    await shot('home')
    await tool.locator('#local-tools').click()
    await tool.getByRole('button', {name:'Inspect', exact:true}).click({timeout:60000})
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
