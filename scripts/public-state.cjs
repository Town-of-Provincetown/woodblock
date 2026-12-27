// No current tool shares a public view. Register a synthetic tool and its schema
// in the browser only. Serve the kit under /design-system/ alongside /woodblock/ on TEST_ORIGIN.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const home = origin + '/woodblock/'
const route = home + '#/public-view'
const root = origin + '/tools/public-view/'
const schema = {view:['harbor','marine','flood','storm'],time:'time'}
const fixture = `<body><script src="/design-system/kit/v1/tool.js" data-tool="public-view"></script>
<script type="module">
import {publicState,childState} from '/design-system/kit/state/v1.js'
window.client = childState({tool:'public-view',path:'home',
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
    const tool = {id:'public-view', name:'Forecast', logo:'woodblock.svg', root:'/tools/public-view/', mount:'/tools/',
      sections:[{id:'home',name:'Live Map'},{id:'data',name:'Data',entry:'./models.html'}]}
    const patch = (file, change) => page.route('**/woodblock/' + file, async r => {
      const response = await r.fetch()
      await r.fulfill({response, body:change(await response.text())})
    })
    await patch('tools.js', s => s + '\nintegrations.push(' + JSON.stringify(tool) + ')')
    await patch('woodblock.js', s => {
      const empty = 'const publicSchemas = new Map()'
      assert(s.includes(empty))
      return s.replace(empty, 'const publicSchemas = new Map(' + JSON.stringify([['public-view/home', schema]]) + ')')
    })
    await page.route(root+'woodblock.json', async r=>{
      await new Promise(done=>setTimeout(done,150))
      await r.fulfill({json:{id:'public-view',version:1,name:'Forecast',entry:'./',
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
