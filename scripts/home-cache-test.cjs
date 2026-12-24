// A real HTTP cache is essential here. Playwright request routing disables it.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const {chromium} = require('playwright')
const registry = require('../tools.json')
const tools = registry.filter(t => t.shell)
const links = registry.filter(t => !t.shell).map(t => t.url)
const requests = []
const outbound = []
const external = http.createServer((req,res)=>{
  outbound.push({url:req.url, cookie:req.headers.cookie, referrer:req.headers.referer, validator:req.headers['if-none-match']})
  if (req.url.includes('bid-manager')) return res.writeHead(503).end()
  res.writeHead(req.headers['if-none-match'] ? 304 : 200, {
    'Content-Type':'text/html', 'Cache-Control':'public,max-age=3600', ETag:'"public"'
  }).end('public home')
})
let revision = 1
const server = http.createServer((req,res) => {
  const url = new URL(req.url,'http://localhost')
  const file = url.pathname.replace(/^\/woodblock\//,'') || 'index.html'
  if (url.pathname.startsWith('/woodblock/') && !file.includes('..')) {
    const resource = path.join(__dirname,'../site',file)
    if (fs.existsSync(resource)) {
      res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(resource)] || 'application/octet-stream')
      return res.end(fs.readFileSync(resource))
    }
  }
  const tool = tools.find(t => t.shell.root === url.pathname)
  if (tool) {
    const tag = '"' + (tool.id==='lex' ? revision : 1) + '"'
    const conditional = req.headers['if-none-match']
    const status = tag === conditional ? 304 : 200
    requests.push({id:tool.id,method:req.method,url:req.url,conditional,status})
    res.writeHead(status,{'Content-Type':'text/html','Cache-Control':'public,max-age=3600',ETag:tag})
    return res.end(status===304 ? '' : `<h1>${tool.id} ${revision}</h1><script>
      parent.postMessage({version:1,type:'tool.ready',tool:'${tool.id}',path:'home'},location.origin)
      fetch('/live-data')
    </script>`)
  }
  if (url.pathname==='/live-data') requests.push({id:'data'})
  res.writeHead(404).end()
})
;(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  await new Promise(r=>external.listen(0,'127.0.0.1',r))
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
  try {
    const p=await browser.newPage({reducedMotion:'reduce'})
    p.setDefaultTimeout(6000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(origin=>{
      if (top!==self) return
      const real=window.fetch
      window.externalHomes=[]
      window.fetch=(url,options)=>{
        if (String(url).startsWith('https:')){
          externalHomes.push([String(url),options.credentials,options.cache])
          return real(origin+new URL(url).pathname,options)
        }
        return real(url,options)
      }
    },'http://127.0.0.1:'+external.address().port)
    await p.context().addCookies([{name:'session',value:'test',url:'http://127.0.0.1/'}])
    await p.clock.install()
    const base='http://127.0.0.1:'+server.address().port+'/woodblock/'
    await p.goto(base)
    const settled=async count=>p.waitForFunction(n=>externalHomes.length===n&&!document.querySelector('iframe[sandbox]'),count)
    await settled(links.length)
    assert.deepEqual(requests.map(r=>r.url).sort(),tools.map(t=>t.shell.root+'?embed=woodblock&layout=v1').sort())
    assert.deepEqual(await p.evaluate(()=>externalHomes),links.map(url=>[url,'omit','default']))
    const count=id=>requests.filter(r=>r.id===id).length
    await p.locator('a.square[href$="#/lex"]').click()
    const frame=p.frameLocator('main iframe')
    await frame.getByText('lex 1').waitFor()
    await p.locator('.embed-progress').waitFor({state:'detached'})
    assert.equal(count('lex'),1,'opening Lex should reuse the warmed response')
    revision=2
    await p.clock.fastForward(290000)
    assert.equal(count('lex'),1)
    await p.clock.fastForward(10000)
    await settled(2*links.length)
    assert.deepEqual((await p.evaluate(()=>externalHomes)).slice(links.length),links.map(url=>[url,'omit','no-cache']))
    assert.equal(outbound.length,2*links.length)
    assert(outbound.every(r=>!r.cookie && !r.referrer))
    assert(outbound.slice(links.length).some(r=>r.validator==='"public"'),JSON.stringify(outbound))
    for(const {id} of tools){
      const loads=requests.filter(r=>r.id===id)
      assert.equal(loads.length,2,JSON.stringify(requests))
      assert.equal(loads[1].conditional,'"1"')
      assert.equal(loads[1].status,id==='lex'?200:304)
    }
    await frame.getByText('lex 1').waitFor()
    assert.equal(count('data'),1)
    await p.evaluate(()=>location.hash='')
    await p.locator('main iframe').waitFor({state:'detached'})
    await p.locator('a.square[href$="#/lex"]').click()
    await frame.getByText('lex 2').waitFor()
    assert.equal(count('lex'),2)
    await p.context().setOffline(true)
    await p.clock.fastForward(301000)
    assert.equal(count('lex'),2)
    await p.context().setOffline(false)
    await settled(3*links.length)
    assert.equal(count('lex'),3,'reconnect catches up without a page reload')
    await frame.getByText('lex 2').waitFor()
    assert.deepEqual(errors,[])
    console.log('Home preload, conditional refresh, cache reuse and active session isolation passed')
  } finally {await browser.close()}
})().finally(()=>{server.close();external.close()})
