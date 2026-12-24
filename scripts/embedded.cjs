// Start both independent sites at sibling paths. No GitHub services are needed.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:8474'
const home = origin + '/woodblock/'
const ds = home + '#/design-system'
;(async () => {
 const b = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE})
 try {
 const p = await b.newPage({colorScheme:'dark'})
 const errors = []
 p.on('pageerror',e=>{console.error(e);errors.push(e)})
 p.setDefaultTimeout(4500)
 await p.route('https://**', r=>r.abort())
 const f = p.frameLocator('main iframe')
 const wait = async text => {
   await p.waitForFunction(t=>document.querySelector('#page')?.textContent===t,text)
   await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))))
   console.log(text,p.url())
 }
 const select = async name => {
   await p.click('#sections summary')
   await p.locator('#sections a').filter({hasText:new RegExp('^'+name+'$')}).click()
 }
 const checkNoUnderline = async locator => {
   assert(await locator.evaluateAll(els=>els.length > 0 && els.every(el=>
     getComputedStyle(el,'::after').backgroundImage === 'none')))
 }
 await p.goto(home)
 // A longer updates column must not stretch the tool cards.
 const cardHeights = () => p.locator('.square').evaluateAll(cards=>cards.map(c=>c.offsetHeight))
 const heights = await cardHeights()
 const extraUpdates = await p.addStyleTag({content:'#activity { padding-bottom: 600px }'})
 assert.deepEqual(await cardHeights(),heights)
 await extraUpdates.evaluate(style=>style.remove())
 await checkNoUnderline(p.locator('.square'))
 await p.hover('.square[href*="design-system"]')
 await checkNoUnderline(p.locator('.square:hover'))
 assert.equal(await p.locator('.square').count(),9)
 assert.equal(await p.locator('.square[href*="water-level"]').getAttribute('href'),'https://town-of-provincetown.github.io/tools/water-level/')
 const initial = await p.evaluate(()=>history.length)
 assert.equal(await p.locator('main').getAttribute('data-template'),'home')
 const padding = await p.locator('main').evaluate(el=>getComputedStyle(el).padding)
 await p.click('.square[href*="design-system"]')
 await f.locator('.workshop-home').waitFor()
 await wait('Home')
 await checkNoUnderline(p.locator('#page'))
 assert.equal(await p.locator('main').getAttribute('data-template'),'tool-home')
 assert.equal(await p.locator('main').evaluate(el=>getComputedStyle(el).padding),padding)
 assert.equal(await f.locator('body').evaluate(el=>getComputedStyle(el).padding),'0px')
 assert.equal(await p.evaluate(()=>history.length),initial+1)
 // Exercise Back immediately, before the header transition can finish.
 await f.locator('.workshop-home a[href="#motion"]').click()
 await p.waitForURL(ds+'/motion')
 await p.goBack()
 await f.locator('.workshop-home').waitFor()
 await wait('Home')
 await f.locator('a[href="#directions"]:visible').first().click()
 await wait('Directions')
 assert.equal(await p.evaluate(()=>history.length),initial+2)
 await p.goBack()
 await f.locator('.workshop-home').waitFor()
 await p.goForward()
 await wait('Directions')
 await p.click('#sections summary')
 await p.mouse.click(1050,170); await p.waitForSelector('header details[open]',{state:'detached'})
 assert.equal(await p.locator('details[open]').count(),0)
 await p.keyboard.press('Meta+k')
 await p.locator('#query:focus').waitFor()
 await p.fill('#query','Templates')
 await p.keyboard.press('Enter')
 await wait('Templates')
 await f.locator('#types').waitFor()
 await p.goBack()
 await wait('Directions')
 await f.locator('[data-detail]').first().click()
 await f.locator('dialog[open]').waitFor()
 await p.keyboard.press('Escape')
 await select('Tool Kit')
 await f.locator('#choices').waitFor()
 await wait('Tool Kit')
 await select('Home')
 await f.locator('.workshop-home').waitFor()
 await f.locator('.home-links a[href="kit/"]').click()
 await wait('Tool Kit')
 await p.click('#tools summary')
 await p.click('#tools a[href="./"]')
 await p.waitForURL(home)
 await p.locator('.square').first().waitFor()
 for(const prefix of ['development/','staging/','']){
   await p.goto(home+prefix+'#/design-system/kit')
   await f.locator('#choices').waitFor()
   assert.equal(await p.locator('main iframe').getAttribute('src'),origin+'/design-system/'+prefix+'kit/?embed=woodblock&layout=v1')
 }
 assert.equal(errors.length,0)
 console.log('Navigation passed')
 } finally {await b.close()}
})()
