const fs = require('node:fs')
const assert = require('node:assert/strict')
const read = path => fs.readFileSync('site/' + path, 'utf8')
const home = read('index.html'), about = read('about.html')
for (const page of [home,about]) {
  assert(!/localhost|127\.0\.0\.1|Sample activity|data-logo|contenteditable|<iframe/i.test(page))
  for (const [, file] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (file === '#/design-system') assert(read('tools.js').includes('"id": "design-system"'))
    else if (file.startsWith('#')) assert(page.includes('id="' + file.slice(1) + '"'))
    else if (!/^(https:\/\/|\/|\.\/)/.test(file)) assert(fs.statSync('site/' + file).isFile())
  }
}
require('node:child_process').execFileSync(process.execPath, ['scripts/tools.cjs','--check'])
const urls = [...home.matchAll(/class="square" href="([^"]+)"/g)].map(m => m[1])
assert.equal(new Set(urls).size, 9)
for (const page of [home,about]) {
  const menu = [...page.matchAll(/href="([^"]+)" data-task=/g)].map(m => m[1])
  assert.deepEqual(urls, menu)
}
assert(about.includes('Public Code Pilot Principles'))
assert(home.includes('woodblock.svg'))
for (const page of [home,about]) {
  assert(page.includes('/design-system/system.js') && page.includes('/design-system/shared.css'))
  assert(!/identity-preview|account\.js|previewAccount/.test(page))
}
require('node:child_process').execFileSync(process.execPath, ['--check','site/templates.js'])
require('node:child_process').execFileSync(process.execPath, ['--check', 'site/woodblock.js'])
require('node:child_process').execFileSync(process.execPath, ['--check', 'site/registry.js'])
require('node:child_process').execFileSync(process.execPath, ['--check', 'site/home-cache.js'])
require('node:child_process').execFileSync(process.execPath, ['--check', 'site/bigboard.js'])
// The status page belongs to WoodBlock. It has no tile and no menu entry.
assert(home.includes('id="status-line"') && !urls.some(url => url.includes('bigboard')))
assert(!/contentDocument|contentWindow\.document/.test(read('woodblock.js')))
assert(!fs.existsSync('site/workshop') && !fs.existsSync('site/water-level'))
assert(urls.includes('https://pierkeeper.com/provincetown-ma'))
assert(urls.includes('https://town-of-provincetown.github.io/tools/water-level/'))

// The Design System owns Home layout, tool cards and current page titles.
// Reject local copies even when they happen to match today's shared styles.
assert.match(home, /<main data-template="home".*data-slot="home"/)
assert.match(home, /<section class="wb-tool-grid" data-slot="tools"/)
for (const page of [home,about]) {
  assert.match(page, /<link rel="stylesheet" href="\/design-system\/shared\.css">/)
  assert.match(page, /class="menu wb-popover"/)
  assert.match(page, /id="results" class="wb-popover"/)
  assert.match(page, /<kbd class="wb-key"/)
  assert.match(page, /class="wb-page-title" id="page"/)
}
assert.match(read('woodblock.js'), /list.className = 'menu wb-popover'/)
const owned = /\.(?:squares?|wb-popover|wb-key|wb-tool-grid|wb-page-title)\b|#(?:projects|page)\b|\[data-(?:family\b|slot\s*=\s*["']?(?:home|tools)\b|template\s*=\s*["']?home\b)/
for (const file of fs.readdirSync('site',{recursive:true}).filter(name=>name.endsWith('.css'))) {
  const css = read(file).replace(/\/\*[\s\S]*?\*\//g,'')
  assert.doesNotMatch(css,owned,file + ' overrides the shared home or directory. Update the Design System instead.')
}
