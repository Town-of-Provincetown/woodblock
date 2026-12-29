// BigBoard is WoodBlock's status page. Home shows one line of it.
// The Sync Bigboard job in the Tools repository collects the public GitHub
// records. Its engine decides what each record means. Never judge a release here.
const board = (() => {
  const engineURL = '/tools/bigboard/assets/github.js'
  const snapshotURL = 'https://raw.githubusercontent.com/Town-of-Provincetown/tools/bigboard-cache/snapshot.json'
  const key = 'town-bigboard-cache-v1'
  const github = 'https://github.com/Town-of-Provincetown/'
  const steps = ['Checks', 'Development', 'Staging', 'Production']
  const words = {ok:'Passed', tool:'Passed', artifact:'Preview', na:'Not used', failed:'Failed', running:'Running',
    different:'Differs', skipped:'Skipped'}
  const stop = ['failed'], warn = ['different','skipped','unknown','branch','job']
  const perPage = 12
  const line = document.querySelector('#status-line')
  const page = document.createElement('div')
  page.className = 'wb wb-page'
  page.id = 'bigboard'

  let cache, data, rows = [], changes = []
  let view = 'all', open = null, query = '', limit = perPage
  let shown = false, busy = false, timer, api, readAt = 0, failures = 0

  function el(name, props = {}, ...children) {
    const {data:values, ...rest} = props
    const node = Object.assign(document.createElement(name), rest)
    Object.assign(node.dataset, values)
    node.append(...children.filter(c => c != null))
    return node
  }
  const et = (t, options) => new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', ...options}).format(new Date(t))
  const day = t => et(t, {month:'short', day:'numeric'})
  const clock = t => et(t, {hour:'numeric', minute:'2-digit'})
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
  const word = state => words[state] || 'No record'
  const kindOf = state => stop.includes(state) ? 'stop' : warn.includes(state) ? 'warn' : state === 'running' ? '' : 'ok'
  const chip = (kind, text) => el('span', {className:'wb-status', data:kind ? {kind} : {}}, text)
  function outside(url, text) {
    // Records name their own addresses. Follow only the places they can be.
    if (!/^https:\/\/(github\.com|town-of-provincetown\.github\.io)\//.test(url || '')) return text
    return el('a', {href:url, target:'_blank', rel:'noopener noreferrer'}, text + ' ↗')
  }
  function named(id, text) {
    const known = directory.find(t => t.id === id)
    // Lex Lean has no logo of its own. Public Code is WoodBlock's own page.
    const logo = known?.logo || {'lex-lean':'prints/lex.svg'}[id] || 'woodblock.svg'
    return el('span', {className:'wb-named'}, el('img', {src:logo, alt:''}), text)
  }

  function rowsOf(model) {
    const list = []
    for (const id of Bigboard.shown) {
      const repo = model.repos[id]
      if (!repo) continue
      const add = (row, results) => list.push({...row, steps:results.map(r => ({...r, state:r.state || 'unknown'}))})
      if (repo.projects) {
        for (const p of repo.projects) {
          if (p.hidden || p.id === 'bigboard') continue
          add({id:p.id, name:p.name, open:p.work.map(w => w.length)},
            [{...p.check, note:'Shared checks'}, ...p.stages.map(s => ({state:s.state, sha:s.head, at:s.run?.at, link:s.run?.link,
              note:p.direct ? 'Publish and check the page' : 'Release and check the page'}))])
        }
        continue
      }
      // Digital Twin keeps the repository name from when it was MacMillan Pier.
      const tool = id === 'macmillan' ? 'digital-twin' : id
      add({id:tool, name:directory.find(t => t.id === tool)?.name || (id === 'woodblock' ? 'WoodBlock' : id), open:repo.open},
        [{...repo.ci, sha:null, note:repo.ci.label}, ...repo.gates.map(g => ({...g, sha:g.head, note:g.gate}))])
    }
    const place = id => directory.findIndex(t => t.id === id) + 1 || (id === 'woodblock' ? 99 : 98)
    return list.sort((a, b) => place(a.id) - place(b.id))
  }
  function verdict(row) {
    for (const group of [stop, ['running'], warn]) {
      const i = row.steps.findLastIndex(s => group.includes(s.state))
      if (i < 0) continue
      if (group === stop) return ['stop', i === 3 ? 'Release failed' : steps[i] + ' failed']
      if (group === warn) return ['warn', 'Not verified']
      return ['', 'Releasing']
    }
    return ['ok', 'Verified']
  }
  const trouble = row => ['stop','warn'].includes(verdict(row)[0])

  // A change is live when production includes it. An issue follows its PRs.
  function changesOf(model) {
    const rank = flags => [2,1,0].find(i => 'IDT'.includes(flags?.[i] || '-')) ?? -1
    const linked = {}
    for (const pull of Object.values(model.pulls)) for (const [issue, how] of Object.entries(pull.issues || {})) {
      if (how !== 'Mention' && pull.merged) linked[issue] = Math.max(linked[issue] ?? -1, rank(pull.flags))
    }
    const item = (id, o, type, reached) => ({id, type, title:o.title, at:o.merged || o.at,
      status:reached === 2 ? 'Live' : reached === 1 ? 'On staging' : reached === 0 ? 'On development' :
        ({OPEN:'Open', DRAFT:'Draft', MERGED:'Merged'})[o.state] || 'Closed',
      text:[id, o.title, o.branch, o.sha, o.head].join(' ').toLowerCase()})
    return [...Object.entries(model.pulls).map(([id, o]) => item(id, o, 'pull', o.merged ? rank(o.flags) : -1)),
      ...Object.entries(model.issues).map(([id, o]) => item(id, o, 'issues', linked[id] ?? -1))]
      .sort((a, b) => b.at.localeCompare(a.at))
  }

  function overall(most = 3) {
    if (!rows.length) return []
    const bad = rows.filter(trouble)
    if (!bad.length) return [chip('ok', 'All ' + rows.length + ' verified')]
    const chips = bad.slice(0, most).map(row => {
      const [kind, text] = verdict(row)
      return chip(kind, row.name + ': ' + text[0].toLowerCase() + text.slice(1))
    })
    const more = bad.length - chips.length
    const rest = rows.length - bad.length
    const good = rows.every(r => trouble(r) || verdict(r)[0] === 'ok')
    return [...chips, el('span', {className:'wb-muted'}, (more ? 'And ' + more + ' more. ' : '') +
      (good ? 'The other ' + rest + ' are verified.' : ''))]
  }

  // Build the page once, then update the values so focus and typing survive.
  const summary = el('div', {className:'wb-row'})
  const checked = el('span', {className:'wb-muted wb-small', hidden:true})
  const notice = el('p', {className:'wb-notice', role:'status', hidden:true})
  const choices = el('div', {className:'wb-choices', role:'group', ariaLabel:'Show tools'},
    ...[['all','All tools'],['bad','Needs attention']].map(([id, text]) =>
      el('button', {type:'button', ariaPressed:String(id === view), data:{view:id}}, text)))
  const status = el('div', {role:'region', ariaLabel:'Status of every tool'}, el('p', {className:'wb-muted'}, 'Reading the latest release records…'))
  const input = el('input', {type:'search', autocomplete:'off', spellcheck:false})
  const found = el('div', {ariaLive:'off'})
  const more = el('button', {type:'button', className:'wb-button', hidden:true}, 'Show more')
  const trace = el('section', {className:'wb-stack', hidden:true},
    el('div', {className:'wb-heading'},
      el('div', {}, el('h2', {}, 'Find a change'), el('p', {}, 'See whether an issue or pull request is live yet.')),
      el('label', {className:'wb-field'}, 'Title, number or link', input)), found, el('div', {}, more))
  page.append(
    el('div', {className:'wb-heading'},
      el('div', {}, el('h1', {}, 'BigBoard'), el('p', {}, 'The status of every tool: which version is live, and whether it passed its checks.')), summary),
    notice, el('section', {className:'wb-stack'}, el('div', {className:'wb-row'}, choices, checked), status), trace)

  function table(headings, body) {
    return el('table', {className:'wb-table'},
      el('thead', {}, el('tr', {}, ...headings.map(h => el('th', {scope:'col'}, h)))), el('tbody', {}, ...body))
  }
  const cell = (label, ...content) => el('td', {data:{label}}, el('span', {}, ...content))
  function drawStatus() {
    const focused = status.contains(document.activeElement) && document.activeElement.dataset.row
    const list = rows.filter(r => view === 'all' || trouble(r))
    if (!list.length) return status.replaceChildren(el('p', {className:'wb-empty'}, 'Nothing needs attention.'))
    status.replaceChildren(table(['Tool','Status',...steps,'Open work'], list.flatMap(row => {
      const [issues, pulls] = row.open
      const expanded = open === row.id
      const main = el('tr', {}, el('th', {scope:'row'},
        el('button', {type:'button', className:'wb-link', ariaExpanded:String(expanded), data:{row:row.id}}, named(row.id, row.name))),
      cell('Status', chip(...verdict(row))),
      ...row.steps.map((s, i) => {
        const kind = kindOf(s.state)
        const td = cell(steps[i], ['stop','warn'].includes(kind) ? chip(kind, word(s.state)) : word(s.state),
          s.state !== 'na' && s.at ? el('small', {className:'wb-muted'}, day(s.at)) : null)
        if (s.state === 'na') { td.className = 'wb-muted'; td.dataset.unused = '' }
        return td
      }),
      cell('Open work', [issues && plural(issues, 'issue'), pulls && plural(pulls, 'pull request')].filter(Boolean).join(', ') || 'None'))
      if (!expanded) return [main]
      main.setAttribute('aria-selected', 'true')
      return [main, el('tr', {className:'wb-detail', ariaSelected:'true'}, el('td', {colSpan:7}, el('dl', {className:'wb-facts'},
        ...row.steps.flatMap((s, i) => s.state === 'na' ? [] : [el('dt', {}, steps[i]),
          el('dd', {}, word(s.state) + '. ', outside(s.link, s.note || 'Open the record'),
            [s.sha && ' Change ' + s.sha.slice(0, 7) + '.', s.at && ' ' + day(s.at) + ' at ' + clock(s.at) + ' ET.'].filter(Boolean).join(''))]))))]
    })))
    if (focused) status.querySelector(`[data-row="${focused}"]`)?.focus({preventScroll:true})
  }
  function drawChanges() {
    const text = query.trim().toLowerCase().replace(/^https:\/\/github\.com\/[^/]+\/([\w.-]+)\/(?:issues|pull|commit)\/(\w+).*$/, '$1#$2')
    const exact = /^[\w.-]*#\d+$/.test(text)
    const list = text ? changes.filter(c => exact ? c.id.toLowerCase().endsWith(text) : text.split(/\s+/).every(t =>
      c.text.includes(t.replace(/^[\w.-]+#(?=[a-f0-9]{7,40}$)/, '')))) : changes
    more.hidden = list.length <= limit
    if (!list.length) return found.replaceChildren(el('p', {className:'wb-empty'}, 'No change matches that.'))
    found.replaceChildren(table(['Change','Repository','Status','Date'], list.slice(0, limit).map(c => {
      const [repo, number] = c.id.split('#')
      return el('tr', {}, el('th', {scope:'row'}, el('span', {}, outside(github + repo + '/' + c.type + '/' + number, c.title + ' #' + number))),
        cell('Repository', repo), cell('Status', chip(c.status === 'Live' ? 'ok' : '', c.status)), cell('Date', day(c.at)))
    })))
  }
  function stampTime(node) {
    node.textContent = 'Checked ' + day(data.at) + ' at ' + clock(data.at) + ' ET'
    node.hidden = false
  }
  function drawLine() {
    if (!line || !data) return
    line.querySelector('[data-overall]').replaceChildren(...overall())
    stampTime(line.querySelector('[data-checked]'))
  }
  function draw() {
    drawLine()
    if (!shown || !data) return
    summary.replaceChildren(...overall())
    stampTime(checked)
    trace.hidden = false
    drawStatus()
    drawChanges()
  }
  function paint(value) {
    const model = Bigboard.model(value)
    const list = rowsOf(model)
    if (!list.length) throw Error('No release records')
    cache = value
    data = model
    rows = list
    changes = changesOf(model)
    draw()
  }
  function say(text) {
    notice.textContent = text
    notice.hidden = !text
    if (text && !data) status.replaceChildren()
  }

  let loading
  function engine() {
    return loading ??= new Promise((resolve, reject) => {
      const script = el('script', {src:engineURL})
      script.onload = () => { api ??= Bigboard.client(); resolve() }
      script.onerror = () => { loading = null; script.remove(); reject(Error('Engine unavailable')) }
      document.head.append(script)
    })
  }
  function saved() {
    try {
      const value = JSON.parse(localStorage.getItem(key))
      if (value?.version === 1 && Object.keys(value.repos).length && Date.parse(value.at) <= Date.now() + 60000) return value
    } catch { /* A private window has no storage. */ }
  }
  function save(value) {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Storage is full or off. */ }
  }
  async function snapshot() {
    try {
      const response = await fetch(snapshotURL, {cache:'no-cache', credentials:'omit', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(15000)})
      const value = response.ok && await response.json()
      if (value && Bigboard.isSnapshot(value)) return value
    } catch { /* GitHub can still answer directly. */ }
  }
  const age = () => Date.now() - Date.parse(cache.at)
  const newer = value => value && (!cache || value.at > cache.at)
  async function read() {
    const stored = saved()
    if (newer(stored)) { try { paint(stored) } catch { /* An older format. */ } }
    if (cache && age() < 2 * Bigboard.minute) return
    if (!cache || failures || Date.now() - readAt > 5 * Bigboard.minute) {
      readAt = Date.now()
      const shared = await snapshot()
      if (newer(shared)) { paint(shared); save(shared) }
      if (cache && age() < 2 * Bigboard.minute) return
    }
    // Never start a full read of GitHub from a visitor's own small allowance.
    if (!cache) throw Error('No snapshot')
    const fresh = await Bigboard.sync(api, cache)
    paint(fresh)
    save(fresh)
  }
  async function refresh() {
    if (busy || document.hidden) return
    busy = true
    clearTimeout(timer)
    try {
      await engine()
      // Tabs share one read of GitHub.
      if (navigator.locks?.request) await navigator.locks.request(key, read)
      else await read()
      failures = 0
      say(cache.limitedUntil > Date.now() ? 'GitHub limited requests. Some results may be older until ' + clock(cache.limitedUntil) + ' ET.' : '')
    } catch (error) {
      failures++
      console.warn('BigBoard:', error.message)
      say(data ? 'GitHub did not answer. This is the last successful check.' :
        'The release records did not load. This page tries again on its own.')
    } finally {
      busy = false
      // Home reads once. The open page keeps itself current.
      if (shown) timer = setTimeout(refresh, Math.min(10, 2 * 2 ** Math.min(failures, 3)) * 60000)
    }
  }

  choices.onclick = e => {
    const next = e.target.closest('button')?.dataset.view
    if (!next || next === view) return
    view = next
    for (const button of choices.children) button.ariaPressed = String(button.dataset.view === view)
    if (data) drawStatus()
  }
  status.onclick = e => {
    const id = e.target.closest('[data-row]')?.dataset.row
    if (!id) return
    open = open === id ? null : id
    drawStatus()
  }
  input.oninput = () => { query = input.value; limit = perPage; if (data) drawChanges() }
  more.onclick = () => { limit += perPage; drawChanges() }
  document.addEventListener('visibilitychange', () => { if (shown && !document.hidden) refresh() })
  window.addEventListener('online', () => { if (shown) refresh() })

  // The records are large. Read them only when the line comes near the screen.
  if (line) new IntersectionObserver((entries, observer) => {
    if (!entries.some(e => e.isIntersecting)) return
    observer.disconnect()
    refresh()
  }, {rootMargin:'300px'}).observe(line)

  return {
    id:'bigboard', name:'BigBoard', logo:'prints/bigboard.svg', family:'services', sections:[], page,
    show() { shown = true; draw(); refresh() },
    hide() { shown = false; clearTimeout(timer) }
  }
})()
