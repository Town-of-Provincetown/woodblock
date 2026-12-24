// Use the browser's HTTP cache. The tools are outside /woodblock/ and their
// navigations are not controlled by a service worker scoped to this directory.
function preloadHomes(tools, links, activeFrame) {
  const period = 5 * 60 * 1000
  const timeout = 10000
  const homes = new Map()
  for (const tool of tools) {
    // A local mount override may point at a development server with accounts.
    if (!tool.customMount) homes.set(embeddedURL(tool.root).href, true)
  }
  for (const link of links) {
    // The shell has already rewritten all embedded links to hash routes.
    const url = new URL(link.href)
    if (url.protocol === 'https:' && !url.hash && !url.search &&
        !url.username && !url.password) homes.set(url.href, false)
  }

  // Browsers can partition subframe documents separately from fetches. Load
  // only the public entry document, with script execution and forms disabled.
  function warmFrame(url, refresh) {
    return new Promise(resolve => {
      const frame = document.createElement('iframe')
      frame.hidden = true
      frame.tabIndex = -1
      frame.title = 'Preload tool home'
      frame.sandbox = 'allow-same-origin'
      frame.referrerPolicy = 'no-referrer'
      const timer = setTimeout(done, timeout)
      function done() {
        clearTimeout(timer)
        frame.onload = frame.onerror = null
        frame.remove()
        resolve()
      }
      frame.onerror = done
      frame.onload = () => {
        try {
          const child = frame.contentWindow
          // A fresh cache hit skips the server. Revalidate it once on a tick.
          // A network load or 304 has already checked for changes.
          if (refresh && child.location.href === url &&
              !child.performance.getEntriesByType('navigation')[0]?.transferSize) {
            refresh = false
            child.location.reload()
            return
          }
        } catch { /* A redirect or an unavailable frame is not a cache target. */ }
        done()
      }
      frame.src = url
      document.body.append(frame)
    })
  }

  async function warmLink(url, refresh) {
    // Direct links remain standalone. Never execute a third-party application
    // or send credentials, even when a public link shares the shell origin.
    const response = await fetch(url, {
      credentials:'omit', referrerPolicy:'no-referrer',
      mode:'no-cors', priority:'low', cache:refresh ? 'no-cache' : 'default',
      signal:AbortSignal.timeout(timeout)
    })
    if (response.body) await response.arrayBuffer()
  }

  let running = false
  let timer
  let next = 0
  async function warm() {
    if (running || navigator.onLine === false) return
    clearTimeout(timer)
    const now = Date.now()
    if (now < next) {
      timer = setTimeout(warm, next - now)
      return
    }
    running = true
    const refresh = next !== 0
    next = now + period
    const queue = [...homes]
    async function worker() {
      while (queue.length) {
        const [url, embedded] = queue.shift()
        if (!refresh && activeFrame()?.src.split('#')[0] === url) continue
        try {
          if (embedded) await warmFrame(url, refresh)
          else await warmLink(url, refresh)
        } catch { /* A single unavailable tool must not delay other homes. */ }
      }
    }
    try { await Promise.all([worker(),worker()]) }
    finally {
      running = false
      timer = setTimeout(warm, Math.max(0, next - Date.now()))
    }
  }

  function start() {
    warm()
    window.addEventListener('online', warm)
    window.addEventListener('pageshow', warm)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) warm() })
  }
  function schedule() {
    if (window.requestIdleCallback) requestIdleCallback(start, {timeout:1500})
    else setTimeout(start, 50)
  }
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, {once:true})
}

if (homePage) preloadHomes(tools, items, () => active?.frame)
