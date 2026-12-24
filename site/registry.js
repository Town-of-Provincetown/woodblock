// Only tools with a "shell" entry in tools.json may load inside WoodBlock or
// receive its messages. tools.js holds that generated list.
function integrate(config) {
  const stage = location.pathname.match(/^\/woodblock\/(development|staging)\//)?.[1]
  // Loopback-only mount override for adjacent checkouts on the same server.
  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  let mount = config.root
  if (local) {
    try {
      const path = localStorage.getItem('woodblock.mount.' + config.id)
      if (/^\/(?:[a-z0-9-]+\/)+$/.test(path)) mount = path
    } catch {}
  }
  // Tools that share a repository keep the stage first: /tools/staging/name/.
  const base = config.mount && mount === config.root ? config.mount : mount
  const root = new URL(base + (stage ? stage + '/' : '') + mount.slice(base.length), location.origin)
  return {...config, destination:config.root, customMount:mount !== config.root, root, manifest: new URL('woodblock.json',root)}
}

async function enrich(tool) {
  const response = await fetch(tool.manifest, {
    signal: AbortSignal.timeout(2500), credentials:'omit', redirect:'error'
  })
  if (!response.ok) throw Error('Manifest unavailable')
  const data = await response.json()
  const text = s => typeof s === 'string' && s.trim() && s.length <= 240
  if (data.version !== 1 || data.id !== tool.id || !text(data.name) ||
      (data.description !== undefined && !text(data.description)) || data.entry !== './' || !Array.isArray(data.sections) || data.sections.length > 50 ||
      Boolean(data.sections.length) !== Boolean(tool.sections.length)) throw Error('Invalid manifest')
  const ids = new Set()
  const sections = data.sections.map(s => {
    const entry = s.entry ?? './'
    if (typeof s.id !== 'string' || !/^[a-z][a-z0-9-]{0,47}$/.test(s.id) ||
        ids.has(s.id) || !text(s.name) || typeof entry !== 'string' ||
        !/^\.\/(?:[a-z0-9-]+\/)*(?:[a-z0-9-]+\.html)?$/.test(entry) ||
        (s.template !== undefined && !['content','tool-home','workspace','full'].includes(s.template)) ||
        (s.description !== undefined && !text(s.description)) ||
        (s.keywords !== undefined && (!Array.isArray(s.keywords) || !s.keywords.every(text)))) {
      throw Error('Invalid section')
    }
    ids.add(s.id)
    return {...s,entry}
  })
  if (sections.length && (sections[0].id !== 'home' || sections[0].entry !== './')) throw Error('Missing home')
  // An older manifest must not reintroduce staff links into public navigation.
  tool.sections = sections.filter(s => !tool.unlisted?.some(hidden => hidden.id === s.id))
}
