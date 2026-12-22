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
    const option = a.cloneNode(true)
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
    if (document.body.matches(".design-system") && matchMedia("(max-width:565px)").matches) field.blur()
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

async function activity(container) {
  const response = await fetch('https://raw.githubusercontent.com/Town-of-Provincetown/tools/bigboard-cache/snapshot.json',
    {signal: AbortSignal.timeout(10000), credentials: 'omit'})
  if (!response.ok) return
  const data = await response.json()
  if (data.version !== 1) return
  const changes = []
  for (const [repo, project] of Object.entries(data.repos)) {
    if (!/^[a-z0-9-]+$/i.test(repo)) continue
    for (const [id, item] of Object.entries(project.pulls || {})) {
      const number = id.split('#')[1]
      if (!/^\d+$/.test(number) || !item.title || !Date.parse(item.merged)) continue
      changes.push({repo, number, title:item.title, date:new Date(item.merged)})
    }
  }
  if (!changes.length) return
  const dates = new Intl.DateTimeFormat('en-US', {dateStyle:'medium', timeStyle:'short', timeZone:'America/New_York'})
  const rows = changes.sort((a,b) => b.date-a.date).slice(0,3).map(change => {
    const a = document.createElement('a')
    a.className = 'change'
    a.href = 'https://github.com/Town-of-Provincetown/' + change.repo + '/pull/' + change.number
    const name = document.createElement('strong')
    name.textContent = change.repo + ' #' + change.number
    const text = document.createElement('span')
    text.textContent = change.title
    const time = document.createElement('time')
    time.dateTime = change.date.toISOString()
    time.textContent = dates.format(change.date) + ' ET'
    a.append(name, text, time)
    return a
  })
  container.replaceChildren(...rows)
}
const feed = document.querySelector('#activity')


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
  if (!results.hidden) filter()
}
for (const tool of tools) {
  for (const a of document.querySelectorAll('a[data-task],a.square')) {
    if (a.pathname === tool.destination) a.href = linkTo(tool)
  }
  enrich(tool).then(() => {
    updateSearch()
    if (active?.tool === tool) {
      const current = resolveRoute()
      if (current && current.direct.href !== active.direct.href) showRoute()
      else buildMenu(active)
    } else if (!active && feed && resolveRoute()) showRoute()
  }).catch(() => { /* Static catalog remains usable offline. */ })
}
updateSearch()

let active
let sequence = 0
const main = document.querySelector('main')
const homeNodes = [...main.childNodes]
const trail = document.querySelector('.location')
const brand = menu.querySelector('.brand')
const originalBrand = brand.innerHTML
const homeLabel = document.querySelector('.tool-name')
const homeTitle = document.title
const homeLink = menu.querySelector('a')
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
  list.className = 'menu'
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
  const list = state.picker?.querySelector('.menu')
  if (!list) return
  const links = state.tool.sections.map(s => {
    const a = anchor(linkTo(state.tool,s.id),s.name)
    if (s.id === state.section.id) a.setAttribute('aria-current','page')
    return a
  })
  if (state.tool.saved) {
    const saved = document.createElement('button')
    saved.type = 'button'
    saved.textContent = 'Saved'
    saved.onclick = () => {
      if (state.section.entry !== './') {
        state.openSaved = true
        location.href = linkTo(state.tool)
      } else navigate(state,'saved')
    }
    links.push(saved)
  }
  links.push(anchor(state.direct,'Open directly ↗'))
  list.replaceChildren(...links)
}
function header(state) {
  const {tool,section} = state
  brand.classList.add('compact')
  brand.innerHTML = '<span class="word"><b><span>W</span></b><b><span>B</span></b></span>'
  homeLink.textContent = 'WoodBlock Home'
  const slash = () => {
    const s = document.createElement('span')
    s.className = 'slash'
    s.setAttribute('aria-hidden','true')
    s.textContent = '/'
    return s
  }
  const logo = new Image()
  logo.src = tool.logo
  logo.className = 'tool-logo'
  logo.alt = ''
  const name = document.createElement('span')
  name.textContent = tool.name
  const current = document.createElement('div')
  current.className = 'tool-name'
  current.id = 'page'
  current.setAttribute('aria-current','page')
  if (section) {
    state.picker = toolMenu(state)
    state.picker.firstChild.append(logo,name)
    current.className = 'screen-name'
    current.textContent = section.name
    trail.replaceChildren(menu,slash(),state.picker,slash(),current)
    buildMenu(state)
  } else {
    current.append(logo,name)
    trail.replaceChildren(menu,slash(),current)
    const direct = anchor(state.direct,'Open ' + tool.name + ' directly ↗')
    direct.className = 'direct-link'
    menu.querySelector('.menu').append(direct)
  }
  document.title = [section?.name,tool.name,'WoodBlock'].filter(Boolean).join(' · ')
}
function ready(state) {
  if (active !== state || !state.frame) return
  clearTimeout(state.timer)
  state.progress?.remove()
  state.ready = true
}
function fail(state) {
  if (active !== state) return
  clearTimeout(state.timer)
  state.frame = null
  const notice = document.createElement('div')
  notice.className = 'embed-fallback'
  notice.setAttribute('role','alert')
  notice.append('This tool did not finish loading in WoodBlock.',
    anchor(state.direct,'Open ' + state.tool.name + ' directly ↗'))
  main.replaceChildren(notice)
}
function navigate(state,path) {
  state.request = ++sequence
  state.timer = setTimeout(() => fail(state), 9000)
  state.frame?.contentWindow.postMessage({
    version:1, tool:state.tool.id, type:'tool.navigate', path, request:state.request
  },state.tool.root.origin)
}
function load(state) {
  const frame = document.createElement('iframe')
  state.frame = frame
  frame.title = state.tool.name + (state.section ? ' / ' + state.section.name : '')
  const src = new URL(state.direct)
  const progress = document.createElement('p')
  progress.className = 'embed-progress'
  progress.setAttribute('role','status')
  progress.append('Loading ' + state.tool.name + '… ',anchor(state.direct,'Open directly ↗'))
  state.progress = progress
  src.searchParams.set('embed','woodblock')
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
  main.replaceChildren(frame,progress)
}
const validPath = path => typeof path === 'string' && path.length <= 160 && /^[a-z0-9-]+(?:\/[a-z0-9-]+){0,2}$/i.test(path)
function resolveRoute() {
  const [id,...parts] = location.hash.slice(2).split('/')
  const tool = tools.find(t => t.id === id)
  if (!tool || !location.hash.startsWith('#/')) return null
  const path = parts.join('/') || 'home'
  const section = tool.sections.find(s => s.id === (parts[0] || 'home'))
  if (!validPath(path) || (!section && (tool.sections.length || parts.length))) return null
  const direct = new URL(section?.entry || './',tool.root)
  direct.hash = parts.slice(1).join('/') || (section?.entry === './' ? section.id : '')
  return {tool,section,path,direct}
}
function showRoute() {
  const next = resolveRoute()
  const last = active
  if (!last && !next) return
  dismiss()
  field.blur()
  field.value = ''
  menu.querySelector('.direct-link')?.remove()
  if (last) {
    document.body.classList.remove('embedded',last.tool.id,'review','explorer')
    clearTimeout(last.timer)
  }
  active = next
  footer.hidden = !!next
  if (!next) {
    document.title = homeTitle
    brand.classList.remove('compact')
    brand.innerHTML = originalBrand
    homeLink.textContent = 'Home'
    trail.replaceChildren(menu,trail.querySelector('.slash'),homeLabel)
    main.replaceChildren(...homeNodes)
    if (last) menu.querySelector('summary').focus({preventScroll:true})
  } else {
    document.body.classList.add('embedded',next.tool.id)
    if (['review','explorer'].includes(next.section?.id)) document.body.classList.add(next.section.id)
    header(next)
    if (last?.frame && last.ready && last.direct.pathname === next.direct.pathname && last.tool === next.tool) {
      next.frame = last.frame
      next.ready = true
      next.frame.title = document.title
      // A fast Back may arrive after the child has moved but before the
      // previous transition committed. Reassert the URL even on equal paths.
      if (next.section) navigate(next,next.path)
    } else {
      next.openSaved = last?.openSaved
      load(next)
    }
  }
  if (next && (last?.frame !== next.frame || document.activeElement === document.body)) {
    main.tabIndex = -1
    main.focus({preventScroll:true})
  }
  window.scrollTo(0,0)
}
function changeRoute() {
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const root = document.documentElement
    root.classList.toggle('section-change',!!active && active.tool === resolveRoute()?.tool)
    const transition = document.startViewTransition(showRoute)
    transition.ready.catch(() => {})
    const done = () => root.classList.remove('section-change')
    transition.finished.then(done, done)
  } else showRoute()
}
window.addEventListener('message', e => {
  const s = active
  const m = e.data
  if (!s?.frame || e.source !== s.frame.contentWindow || e.origin !== s.tool.root.origin ||
      m?.version !== 1 || m.tool !== s.tool.id) return
  if (m.type === 'tool.ready' && !s.ready && validPath(m.path)) {
    ready(s)
    if (s.openSaved) { s.openSaved = false; navigate(s,'saved') }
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
    if (Number.isSafeInteger(m.request) && s.request === m.request) clearTimeout(s.timer)
    return
  }
  if (!['push','replace'].includes(m.mode) || !s.tool.sections.some(t => t.id === m.path.split('/')[0])) return
  if (s.path === m.path) return
  const url = linkTo(s.tool,m.path)
  if (m.mode === 'replace') {
    if (s.path.split('/')[0] !== m.path.split('/')[0]) return
    history.replaceState(null,'',url)
    s.path = m.path
    s.direct = resolveRoute().direct
    buildMenu(s)
  } else location.href = url
})
if (feed) {
  const params = new URLSearchParams(location.search)
  const legacy = tools.find(t => t.id === params.get('tool'))
  if (legacy) {
    const path = [params.get('section'), location.hash.slice(1)].filter(Boolean).join('/')
    history.replaceState(null,'',linkTo(legacy,validPath(path) ? path : ''))
  }
  showRoute()
  activity(feed).catch(() => {})
  window.addEventListener('hashchange', changeRoute)
}
