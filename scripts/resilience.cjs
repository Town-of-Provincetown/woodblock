const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const home = origin + '/woodblock/'
const route = home + '#/design-system'
;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    const p = await browser.newPage({reducedMotion:'reduce'})
    p.setDefaultTimeout(5000)
    const errors = []
    p.on('pageerror', e=>errors.push(e.message))
    await p.route('https://**',r=>r.abort())
    const manifest = '**/woodblock.json'
    for (const fault of ['offline','slow','invalid']) {
      await p.route(manifest, async r => {
        if (fault === 'slow') return
        if (fault === 'offline') return r.abort()
        return r.fulfill({json:{id:'design-system',version:1,entry:'./',name:'Fake',
          sections:[{id:'home',name:'Redirect',entry:'https://example.org/'}]}})
      })
      await p.goto(home,{waitUntil:'domcontentloaded'})
      assert.equal(await p.locator('.square').count(),10)
      await p.click('#tools summary')
      await p.click('#tools a[href*="design-system"]')
      await p.waitForURL(route);await p.locator('main iframe').waitFor()
      await p.frameLocator('main iframe').locator('.workshop-home').waitFor()
      await p.locator('.embed-progress').waitFor({state:'detached'})
      if (fault==='slow') await p.waitForTimeout(2600)
      assert.equal(await p.innerText('#page'),'Home')
      await p.unroute(manifest)
      console.log('Manifest fallback',fault)
    }
    await p.evaluate(()=>window.postMessage({version:1,tool:'design-system',type:'tool.location',mode:'push',path:'review'},location.origin))
    await p.waitForTimeout(100)
    assert.equal(p.url(),route)
    await p.route('**/design-system/?embed=woodblock*',r=>r.fulfill({contentType:'text/html',body:'<p>Missing bridge</p>'}))
    await p.reload()
    await p.locator('.embed-fallback a').waitFor({timeout:11000})
    assert.equal(await p.locator('.embed-fallback a').getAttribute('href'),origin+'/design-system/#home')
    console.log('Missing ready timeout passed')
    await p.route('**/registry.js',async r=>{
      const response=await r.fetch()
      const body=await response.text() + "\nintegrations.push({id:'sample',name:'Sample',root:'/sample/',logo:'woodblock.svg',sections:[]})"
      await r.fulfill({response,body})
    })
    await p.route('**/sample/**',r=>r.fulfill({contentType:'text/html',body:'<p>Single screen</p>'}))
    await p.goto('about:blank');await p.goto(home+'#/sample')
    await p.frameLocator('main iframe').getByText('Single screen').waitFor()
    await p.locator('.embed-progress').waitFor({state:'detached'})
    assert.equal(await p.locator('#sections').count(),0)
    await p.unroute('**/sample/**')
    await p.route('**/sample/**',r=>r.fulfill({status:404,body:'Not found'}))
    await p.reload()
    await p.locator('.embed-fallback').waitFor()
    assert.deepEqual(errors,[])
    console.log('Optional ready and passive failure passed')
  } finally {await browser.close()}
})()
