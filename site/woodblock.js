const menu = document.querySelector('#tools')
const search = document.querySelector('#search')
const field = search.querySelector('input')
const results = search.querySelector('#results')
const items = [...menu.querySelectorAll('a[data-task]')]
let selected = -1
function closeResults() {
  results.hidden = true
  field.setAttribute('aria-expanded', 'false')
  field.removeAttribute('aria-activedescendant')
  selected = -1
}
function filter() {
  const terms = field.value.trim().toLowerCase().split(/\s+/)
  const matches = [...items, ...(terms[0] ? sectionResults : [])].filter(a => terms.every(t =>
    (a.textContent + ' ' + a.dataset.task).toLowerCase().includes(t)))
  selected = -1
  field.removeAttribute('aria-activedescendant')
  results.replaceChildren(...matches.map((a, i) => {
    const option = a.cloneNode(false)
    option.textContent = a.textContent
    option.id = 'result-' + i
    option.tabIndex = -1
    option.setAttribute('role', 'option')
    return option
  }))
  if (!matches.length) {
    const empty = document.createElement('p')
    empty.setAttribute('role', 'option')
    empty.setAttribute('aria-disabled', 'true')
    empty.textContent = 'No matching tools. Try a name or a task.'
    results.append(empty)
  }
  results.hidden = false
  results.scrollTop = 0
  field.setAttribute('aria-expanded', 'true')
}
// Keep open menus out of the outgoing header snapshot.
window.addEventListener('pageswap', () => {
  menu.open = false
  const sections = document.querySelector('#sections')
  if (sections) sections.open = false
  closeResults()
  field.blur()
})
search.hidden = false
field.onfocus = field.oninput = filter
field.onclick = () => { if (results.hidden) filter() }
field.onkeydown = e => {
  if (e.isComposing) return
  if (e.key === 'Escape' && !results.hidden) {
    e.preventDefault()
    closeResults()
    if (document.body.matches(".wb-embedded") && matchMedia("(max-width:565px)").matches) field.blur()
    return
  }
  if (e.key === 'Enter' && !results.hidden) {
    e.preventDefault()
    results.querySelectorAll('a')[Math.max(0, selected)]?.click()
    return
  }
  if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
  e.preventDefault()
  if (results.hidden) filter()
  const options = results.querySelectorAll('a')
  if (!options.length) return
  options[selected]?.removeAttribute('aria-selected')
  selected = e.key === 'ArrowDown' ? (selected + 1) % options.length :
    (selected <= 0 ? options.length : selected) - 1
  options[selected].setAttribute('aria-selected', 'true')
  field.setAttribute('aria-activedescendant', options[selected].id)
  options[selected].scrollIntoView({block:'nearest'})
}
for (const event of ['click', 'focusin']) {
  document.addEventListener(event, e => {
    if (!search.contains(e.target)) closeResults()
    if (!menu.contains(e.target)) menu.open = false
    const picker = document.querySelector('#sections')
    if (picker && !picker.contains(e.target)) picker.open = false
  })
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    field.focus()
    field.select()
    if (results.hidden) filter()
  }
  if (e.key === 'Escape' && menu.open) {
    menu.open = false
    menu.querySelector('summary').focus()
  }
})

const homePage = document.querySelector('.welcome')


const tools = integrations.map(integrate)
const sectionResults = []
const homeURL = new URL('./', location.href)
const linkTo = (tool, path = '') => homeURL.href + '#/' + tool.id + (path && path !== 'home' ? '/' + path : '')
function anchor(url, name) {
  const a = document.createElement('a')
  a.href = url
  a.textContent = name
  return a
}
function updateSearch() {
  sectionResults.length = 0
  for (const tool of tools) for (const s of tool.sections) {
    if (s.id === 'home') continue
    const a = anchor(linkTo(tool,s.id), tool.name + ' / ' + s.name)
    a.dataset.task = [s.description, ...(s.keywords || [])].join(' ')
    sectionResults.push(a)
  }
  const status = anchor(linkTo(board), board.name)
  status.dataset.task = 'status releases checks issues pull requests'
  sectionResults.push(status)
  if (!results.hidden) filter()
}
for (const tool of tools) {
  for (const a of document.querySelectorAll('a[data-task],a.square,a.change')) {
    if (a.pathname === tool.destination) a.href = linkTo(tool)
  }
  enrich(tool).then(() => {
    updateSearch()
    if (active?.tool === tool) {
      const current = resolveRoute()
      if (current && current.direct.href !== active.direct.href) showRoute()
      else buildMenu(active)
    } else if (!active && homePage && resolveRoute()) showRoute()
  }).catch(() => { /* Static catalog remains usable offline. */ })
}
updateSearch()

let active
let sequence = 0
const main = document.querySelector('main')
const homeNodes = [...main.childNodes]
const trail = document.querySelector('.wb-trail')
const homeLabel = document.querySelector('.wb-tool-name')
const homeTitle = document.title
const menuHomeLabel = menu.querySelector('.wb-menu a span')
const footer = document.querySelector('footer')
function dismiss() {
  for (const el of trail.querySelectorAll('details')) el.open = false
  closeResults()
}
function toolMenu(state) {
  const details = document.createElement('details')
  details.id = 'sections'
  const summary = document.createElement('summary')
  summary.title = 'Switch ' + state.tool.name + ' section'
  const list = document.createElement('div')
  list.className = 'wb-menu wb-popover'
  details.append(summary,list)
  details.addEventListener('keydown', e => {
    if (e.key === 'Escape') { details.open = false; summary.focus() }
  })
  details.addEventListener('click', e => {
    if (e.target.closest('a,button')) { details.open = false; summary.focus() }
  })
  return details
}
function buildMenu(state) {
  const list = state.picker?.querySelector('.wb-menu')
  if (!list) return
  const links = state.tool.sections.map(s => {
    const a = anchor(linkTo(state.tool,s.id),s.name)
    if (s.id === state.section.id) a.setAttribute('aria-current','page')
    return a
  })
  if (state.tool.direct !== false) {
    const direct = new URL(state.direct)
    if (state.publicQuery) direct.search = state.publicQuery
    links.push(anchor(direct,'Open directly ↗'))
  }
  list.replaceChildren(...links)
}
function header(state) {
  const {tool,section} = state
  menuHomeLabel.textContent = 'WoodBlock Home'
  const slash = () => {
    const s = document.createElement('span')
    s.className = 'wb-slash'
    s.setAttribute('aria-hidden','true')
    s.textContent = '/'
    return s
  }
  const logo = new Image()
  logo.src = tool.logo
  logo.className = 'wb-logo'
  if (tool.id === 'design-system') logo.dataset.trim = ''
  logo.alt = ''
  const name = document.createElement('span')
  const full = document.createElement('span')
  full.className = 'wb-full-name'
  full.textContent = tool.name
  if (tool.short) {
    const short = document.createElement('span')
    short.className = 'wb-short-name'
    short.setAttribute('aria-hidden','true')
    short.textContent = tool.short
    name.append(short)
  }
  name.append(full)
  const current = document.createElement('div')
  current.className = 'wb-tool-name wb-page-title'
  current.id = 'page'
  current.setAttribute('aria-current','page')
  if (section) {
    state.picker = toolMenu(state)
    state.picker.firstChild.append(logo,name)
    current.className = 'wb-screen-name wb-page-title'
    current.textContent = section.name
    trail.replaceChildren(menu,slash(),state.picker,slash(),current)
    buildMenu(state)
  } else {
    current.append(logo,name)
    trail.replaceChildren(menu,slash(),current)
    if (state.page) return title(state)
    const direct = anchor(state.direct,'Open ' + tool.name + ' directly ↗')
    direct.className = 'wb-direct'
    menu.querySelector('.wb-menu').append(direct)
  }
  title(state)
}
function title({tool,section}) {
  document.title = [section?.name,tool.name,'WoodBlock'].filter(Boolean).join(' · ')
}
// Only this tool and section can opt into these explicitly public fields.
const publicSchemas = new Map()
async function connectPublicView(state) {
  if (!state.schema || !state.frame || state.connecting) return
  state.connecting = true
  const kit = await import('/design-system/kit/state/v1.js').catch(() => null)
  if (!kit || active !== state || !state.frame || state.href !== location.href) return
  const codec = kit.publicState(state.schema)
  const url = query => linkTo(state.tool,state.path) + (query ? '?' + query : '')
  function reflect(query) {
    state.publicQuery = query
    state.href = location.href
    buildMenu(state)
  }
  const query = codec.decode(state.raw) ? state.raw : ''
  if (location.href !== url(query)) history.replaceState(null,'',url(query))
  reflect(query)
  state.channel = kit.shellState({
    tool:state.tool.id, path:state.path, frame:state.frame, codec, initial:query,
    commit(next, mode) {
      if (active !== state || state.href !== location.href) return false
      try { history[mode + 'State'](null,'',url(next)) }
      catch { return false }
      reflect(next)
    }
  })
}
function ready(state) {
  if (active !== state || !state.frame) return
  clearTimeout(state.timer)
  clearTimeout(state.progressTimer)
  state.progress?.remove()
  state.ready = true
  if (state.readyPath === state.path) connectPublicView(state)
  else if (state.section) {
    // One document can show several sections. Its address holds only the detail,
    // so it can open on its home screen. Name the full path. A tool that does not
    // know the path keeps the screen that it opened.
    navigate(state,state.path)
    clearTimeout(state.timer)
  }
}
function fail(state) {
  if (active !== state) return
  clearTimeout(state.timer)
  clearTimeout(state.progressTimer)
  state.channel?.close()
  state.frame = null
  const notice = document.createElement('div')
  notice.className = 'wb-fallback'
  notice.setAttribute('role','alert')
  // A tool that only opens in WoodBlock has no other address to offer.
  const again = document.createElement('button')
  again.className = 'wb-link'
  again.textContent = 'Try again'
  again.onclick = showRoute
  notice.append('This tool did not finish loading in WoodBlock.',
    state.tool.direct === false ? again : anchor(state.direct,'Open ' + state.tool.name + ' directly ↗'))
  main.replaceChildren(notice)
}
function navigate(state,path) {
  state.request = ++sequence
  state.timer = setTimeout(() => fail(state), 9000)
  state.frame?.contentWindow.postMessage({
    version:1, tool:state.tool.id, type:'tool.navigate', path, request:state.request
  },state.tool.root.origin)
}
function embeddedURL(address) {
  const url = new URL(address)
  url.searchParams.set('embed','woodblock')
  url.searchParams.set('layout','v1')
  return url
}

function load(state) {
  const frame = document.createElement('iframe')
  state.frame = frame
  frame.title = state.tool.name + (state.section ? ' / ' + state.section.name : '')
  const src = embeddedURL(state.direct)
  const progress = document.createElement('p')
  progress.className = 'wb-progress'
  progress.setAttribute('role','status')
  progress.append('Loading ' + state.tool.name + '… ')
  if (state.tool.direct !== false) progress.append(anchor(state.direct,'Open directly ↗'))
  state.progress = progress
  frame.src = src
  frame.onerror = () => fail(state)
  frame.onload = () => {
    // For passive documents load can also mean an HTTP error. Check the
    // static entry separately without reading the iframe document.
    if (state.tool.sections.length || state.ready) return
    fetch(src, {method:'HEAD',signal:AbortSignal.timeout(5000)})
      .then(r => { if (r.ok || r.status === 405) ready(state); else fail(state) })
      .catch(() => fail(state))
  }
  state.timer = setTimeout(() => fail(state), 9000)
  if (state.tool.id === 'lex') {
    main.replaceChildren(frame)
    state.progressTimer = setTimeout(() => {
      if (active === state && !state.ready && state.frame === frame) main.append(progress)
    },1000)
  } else main.replaceChildren(frame,progress)
}
const validPath = path => typeof path === 'string' && path.length <= 2000 && /^[a-z0-9-]+(?:\/[a-z0-9-]+){0,2}$/i.test(path)
// Preserve bookmarked staff routes without listing them. The tool server
// authenticates the user and authorizes access independently.
function findSection(tool,id) {
  return tool.sections.find(s => s.id === id) || tool.unlisted?.find(s => s.id === id)
}
function resolveRoute() {
  const [route,...query] = location.hash.slice(2).split('?')
  const [id,...parts] = route.split('/')
  if (location.hash === '#/' + board.id) return {tool:board,page:board.page,path:'home',href:location.href}
  const tool = tools.find(t => t.id === id)
  if (!tool || !location.hash.startsWith('#/')) return null
  const path = parts.join('/') || 'home'
  const section = findSection(tool,parts[0] || 'home')
  if (!validPath(path) || (!section && (tool.sections.length || parts.length))) return null
  const direct = new URL(section?.entry || './',tool.root)
  direct.hash = parts.slice(1).join('/') || (section && (section.entry ?? './') === './' ? section.id : '')
  const schema = section && publicSchemas.get(tool.id + '/' + path)
  if (query.length && !schema) return null
  return {tool,section,path,direct,schema,raw:query.join('?'),href:location.href}
}
function showRoute() {
  const next = resolveRoute()
  const last = active
  if (!last && !next) return
  dismiss()
  field.blur()
  field.value = ''
  menu.querySelector('.wb-direct')?.remove()
  if (last) {
    document.body.classList.remove('wb-embedded','wb-long','wb-native')
    if (last.page) board.hide()
    last.channel?.close()
    clearTimeout(last.timer)
    clearTimeout(last.progressTimer)
  }
  main.dataset.template = next ? next.page ? 'content' : pageTemplate(next.section) : "home"
  active = next
  if (next?.tool.family) trail.dataset.family = next.tool.family
  else delete trail.dataset.family
  footer.hidden = !!next && !next.page
  if (!next) {
    document.title = homeTitle
    menuHomeLabel.textContent = 'Home'
    trail.replaceChildren(menu,trail.querySelector('.wb-slash'),homeLabel)
    main.replaceChildren(...homeNodes)
    if (last) menu.querySelector('summary').focus({preventScroll:true})
  } else {
    document.body.classList.add('wb-embedded')
    document.body.classList.toggle('wb-long',next.section?.name.length > 16)
    document.body.classList.toggle('wb-native',!!next.page)
    header(next)
    if (next.page) {
      main.replaceChildren(next.page)
      board.show()
    } else if (last?.frame && last.ready && last.direct.pathname === next.direct.pathname && last.tool === next.tool) {
      next.frame = last.frame
      next.ready = true
      next.frame.title = document.title
      // A fast Back may arrive after the child has moved but before the
      // previous transition committed. Reassert the URL even on equal paths.
      if (next.section) navigate(next,next.path)
    } else {
      load(next)
    }
  }
  if (next && (last?.frame !== next.frame || document.activeElement === document.body)) {
    main.tabIndex = -1
    main.focus({preventScroll:true})
  }
  window.scrollTo(0,0)
}
// Keep the header mounted on return to the clean Home URL.
menu.addEventListener('click', e => {
  const link = e.target.closest('a')
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  menu.open = false
  if (!homePage || (link.href !== homeURL.href && link.href !== location.href)) return
  e.preventDefault()
  menu.querySelector('summary').focus({preventScroll:true})
  if (link.href === homeURL.href && location.href !== link.href) {
    history.pushState(null, '', link.href)
    changeRoute()
  }
})
function changeRoute() {
  dismiss()
  field.blur()
  if (!document.documentElement.hasAttribute("data-still") && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const root = document.documentElement
    root.classList.toggle('wb-section-change',!!active && active.tool === resolveRoute()?.tool)
    const transition = document.startViewTransition(showRoute)
    transition.ready.catch(() => {})
    const done = () => root.classList.remove('wb-section-change')
    transition.finished.then(done, done)
  } else showRoute()
}
window.addEventListener('message', e => {
  const s = active
  const m = e.data
  if (!s?.frame || e.source !== s.frame.contentWindow || e.origin !== s.tool.root.origin ||
      m?.version !== 1 || m.tool !== s.tool.id) return
  if (m.type === 'tool.ready' && !s.ready && validPath(m.path)) {
    s.readyPath = m.path
    ready(s)
    return
  }
  if (m.type === 'tool.interact') dismiss()
  if (m.type === 'tool.shortcut' && m.action === 'search') {
    dismiss()
    field.focus()
    field.select()
    filter()
  }
  if (m.type !== 'tool.location' || !validPath(m.path)) return
  if (m.mode === 'ack') {
    if (Number.isSafeInteger(m.request) && s.request === m.request) {
      clearTimeout(s.timer)
      if (m.path === s.path) connectPublicView(s)
    }
    return
  }
  if (!['push','replace'].includes(m.mode) || !findSection(s.tool,m.path.split('/')[0])) return
  if (s.path === m.path) return
  const url = linkTo(s.tool,m.path)
  if (m.mode === 'replace') {
    if (s.path.split('/')[0] !== m.path.split('/')[0]) return
    history.replaceState(null,'',url)
    if (s.schema || publicSchemas.has(s.tool.id + '/' + m.path)) return showRoute()
    s.path = m.path
    s.direct = resolveRoute().direct
    buildMenu(s)
  } else location.href = url
})
if (homePage) {
  const params = new URLSearchParams(location.search)
  const legacy = tools.find(t => t.id === params.get('tool'))
  if (legacy) {
    const path = [params.get('section'), location.hash.slice(1)].filter(Boolean).join('/')
    history.replaceState(null,'',linkTo(legacy,validPath(path) ? path : ''))
  }
  showRoute()
  window.addEventListener('hashchange', changeRoute)
}
