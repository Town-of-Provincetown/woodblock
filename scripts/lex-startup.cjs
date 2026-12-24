// Exercise the actual Pages build. Hold the data request to make readiness
// independent of processor speed and the size of the current edition.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8474'
const home=origin+'/woodblock/#/lex'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
 try {
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const frame=page.frameLocator('main iframe')
  const reader='**/lex/reader.js*'
  let release,requests=0
  const gate=new Promise(resolve=>{release=resolve})
  await page.route(reader,async route=>{
   requests++
   await gate
   await route.continue()
  })
  const background=page.waitForRequest(reader)
  await page.goto(home,{waitUntil:'domcontentloaded'})
  await background
  await frame.locator('.lex-home').waitFor()
  await page.waitForTimeout(1100)
  assert.equal(await page.locator('.embed-progress').count(),0)
  assert.equal(await frame.getByText(/Loading Lex/).isVisible(),false)
  await frame.locator('.lex-intro a').click()
  await page.waitForURL('**/#/lex/catalog',{waitUntil:'commit'})
  await frame.getByText(/Loading Lex/).waitFor()
  assert.equal(await frame.getByText('Open directly ↗').getAttribute('href'),'Lex.html#catalog')
  release()
  await frame.locator('.catalog').waitFor()
  await frame.locator('#find input').fill('parking')
  await frame.locator('.hit').first().waitFor()
  assert.equal(requests,1)
  await page.unroute(reader)
  console.log('Home and navigation work before the reader is available')

  await page.route(reader,r=>r.abort())
  await page.reload({waitUntil:'domcontentloaded'})
  await frame.getByText(/reader could not load/).waitFor()
  await frame.getByText('Open directly ↗').click()
  await page.locator('.catalog').waitFor()
  assert.equal(page.url(),origin+'/lex/Lex.html#catalog')
  await page.unroute(reader)

  let resume
  const wait=new Promise(resolve=>{resume=resolve})
  await page.route('**/lex/?embed=*',async r=>{await wait;await r.continue()})
  await page.goto(home,{waitUntil:'domcontentloaded'})
  await page.locator('main iframe').waitFor({state:'attached'})
  await page.waitForTimeout(500)
  assert.equal(await page.locator('.embed-progress').count(),0)
  await page.locator('.embed-progress').waitFor()
  resume()
  await frame.locator('.lex-home').waitFor()
  await page.locator('.embed-progress').waitFor({state:'detached'})
  await page.goto(origin+'/lex/?example=1#code/2026-11-09/p/4-10-3')
  await page.locator('#block-4-10-3.focused').waitFor()
  assert.equal(page.url(),origin+'/lex/Lex.html?example=1#code/2026-11-09/p/4-10-3')
  assert.deepEqual(errors,[])
  console.log('Delayed shell notice, standalone redirect and failure recovery passed')
 }finally{await browser.close()}
})()
