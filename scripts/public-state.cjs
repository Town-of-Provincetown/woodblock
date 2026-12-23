// Synthetic Forecast peer, confined to the browser. Serve the proposed kit
// under /design-system/ alongside /woodblock/ on TEST_ORIGIN.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const home = origin + '/woodblock/'
const route = home + '#/harbormaster-forecast'
const root = origin + '/tools/harbormaster-forecast/'
const schema = {view:['harbor','marine','flood','storm'],time:'time'}
const fixture = `<body><script src="/design-system/kit/v1/tool.js" data-tool="harbormaster-forecast"></script>
<script type="module">
import {publicState,childState} from '/design-system/kit/state/v1.js'
window.client = childState({tool:'harbormaster-forecast',path:'home',
  codec:publicState(${JSON.stringify(schema)}),
  render(view) { document.body.textContent = (view.view || 'default') + ' ' + (view.time || 'now') }
})
</script>`
;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    const page = await browser.newPage({reducedMotion:'reduce'})
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('https://**', r=>r.abort())
    await page.route('**/woodblock/woodblock.js*', async r=>{
      const response = await r.fetch()
      const body = (await response.text()).replace('const publicSchemas = new Map()',
        'const publicSchemas = new Map([["harbormaster-forecast/home",' + JSON.stringify(schema) + ']])')
      await r.fulfill({response, body})
    })
    await page.route(root+'woodblock.json', async r=>{
      await new Promise(done=>setTimeout(done,150))
      await r.fulfill({json:{id:'harbormaster-forecast',version:1,name:'Forecast',entry:'./',
        sections:[{id:'home',name:'Live Map'},{id:'data',name:'Data',entry:'./models.html'}]}})
    })
    await page.route(root+'?embed=*', r=>r.fulfill({contentType:'text/html',body:fixture}))
    const body = page.frameLocator('main iframe').locator('body')
    const view = async text => {
      await page.frameLocator('main iframe').getByText(text,{exact:true}).waitFor()
      await page.waitForFunction(()=>active.channel?.ready())
    }
    const direct = () => page.locator('#sections a').last().getAttribute('href')
    const now = route+'?time=now&view=harbor'
    await page.goto(now)
    await view('harbor now')
    const length = await page.evaluate(()=>history.length)
    assert(await body.evaluate(()=>client.change({view:'marine'})))
    await view('marine now')
    assert.equal(page.url(),route+'?view=marine')
    assert(await body.evaluate(()=>client.change({view:'storm',time:'2026-12-23T19:00:00Z'},'replace')))
    await view('storm 2026-12-23T19:00:00Z')
    const fixed = '?time=2026-12-23T19%3A00%3A00Z&view=storm'
    assert.equal(page.url(),route+fixed)
    assert.equal(new URL(await direct()).search,fixed)
    assert.equal(await page.evaluate(()=>history.length),length+1)
    await page.goBack()
    await view('harbor now')
    await page.goForward()
    await view('storm 2026-12-23T19:00:00Z')
    await page.reload()
    await view('storm 2026-12-23T19:00:00Z')
    await page.goto(route+'?report=private')
    await view('default now')
    assert.equal(page.url(),route)
    assert.equal(new URL(await direct()).search,'')
    await page.goto(home+'#/design-system')
    await page.waitForFunction(()=>active?.tool.id==='design-system' && !active.channel)
    await page.goto(now)
    await view('harbor now')
    await page.route('**/kit/state/v1.js',r=>r.abort())
    await page.reload()
    await page.waitForFunction(()=>active.ready)
    assert.equal(new URL(await direct()).search,'')
    assert.deepEqual(errors,[])
    console.log('Public view integration passed')
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
