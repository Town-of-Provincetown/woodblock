const menu = document.querySelector('#tools')
const search = document.querySelector('#search')
const dialog = document.querySelector('dialog')
const field = dialog.querySelector('input')
const results = dialog.querySelector('#results')
const items = [...menu.querySelectorAll('a')]
function filter() {
  const terms = field.value.trim().toLowerCase().split(/\s+/)
  const matches = items.filter(a => terms.every(t =>
    (a.textContent + ' ' + a.dataset.task).toLowerCase().includes(t)))
  results.replaceChildren(...matches.map(a => a.cloneNode(true)))
  if (!matches.length) results.textContent = 'No matching tools. Try a name or a task.'
}
search.hidden = false
search.onclick = () => {
  field.value = ''
  filter()
  if (!dialog.open) dialog.showModal()
  field.focus()
}
field.oninput = filter
field.onkeydown = e => {
  if (e.key === 'Enter') results.querySelector('a')?.click()
}
for (const event of ['click', 'focusin']) {
  document.addEventListener(event, e => {
    if (!menu.contains(e.target)) menu.open = false
  })
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    search.click()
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
if (feed) activity(feed).catch(() => { /* The static Bigboard link remains available. */ })
