/* App installation and versioned offline cache. Never reload a client on an unsolicited update. */
export const VERSION = 'v2026.12.24.8';
const root = new URL('./', import.meta.url)
const studio = location.href.startsWith(new URL('studio/', root).href)
const appName = studio ? 'TableVeil Studio' : 'TableVeil'
const key = 'tableveil.check.' + root.pathname
let promptEvent,
  registration,
  waitingInfo,
  dialog,
  current,
  issue,
  installIssue,
  sessionActive = () => false
let busy = false
export function setSessionActive(test) {
  sessionActive = typeof test === 'function' ? test : () => !!test
}
const embedded = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const fmt = (n) =>
  n < 1048576
    ? Math.ceil(n / 1024) + ' KB'
    : n < 1073741824
      ? (n / 1048576).toFixed(1) + ' MB'
      : (n / 1073741824).toFixed(1) + ' GB'
const field = (n) => dialog?.querySelector('[data-id="' + n + '"]')
const out = (n, text) => {
  if (field(n)) field(n).textContent = text
}
function message(s) {
  out('status', s)
}
function ask(sw, type) {
  return new Promise((resolve, reject) => {
    if (!sw) return reject(new Error('No offline worker is ready. Please reconnect and reload.'))
    const channel = new MessageChannel()
    const timer = setTimeout(
      () => {
        channel.port1.close()
        reject(new Error('This is taking longer than expected. Please retry.'))
      },
      type === 'ABOUT' ? 8000 : 60000,
    )
    channel.port1.onmessage = (e) => {
      clearTimeout(timer)
      channel.port1.close()
      e.data.error ? reject(new Error(e.data.error)) : resolve(e.data)
    }
    sw.postMessage({ type }, [channel.port2])
  })
}
function redraw() {
  if (!dialog) return
  const installed = embedded(),
    ios =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const staged = !!registration?.waiting
  for (const button of dialog.querySelectorAll('[data-action]')) button.disabled = busy
  field('install').hidden = installed || !promptEvent
  out(
    'how',
    installed
      ? 'Running from your home screen or apps menu.'
      : promptEvent
        ? 'Add ' + appName + ' to this device for quick access.'
        : ios
          ? 'In Chrome, use Share → Add to Home Screen, then launch the saved app and verify it here.'
          : 'In Chrome’s menu, choose Install ' +
            appName +
            ' or Add to Home screen when available. If already installed, open it from your apps.',
  )
  field('apply').hidden = !staged
  field('apply').disabled = busy || sessionActive()
  field('check').disabled = busy || !registration
  field('verify').disabled = busy || !registration?.active
  field('repair').disabled = busy || !registration?.active
  out(
    'next',
    staged
      ? 'Ready to install ' +
          (waitingInfo?.version || 'an update') +
          (sessionActive() ? ' after the session ends.' : '.')
      : registration?.installing
        ? 'Preparing offline files…'
        : installIssue || '',
  )
  out('title', current?.version || VERSION)
  if (!current) out('summary', issue || installIssue || 'Preparing the app and Studio…')
  let stamp
  try {
    stamp = +localStorage.getItem(key)
  } catch {}
  out('checked', stamp ? 'Last checked ' + new Date(stamp).toLocaleString() : 'No completed update check yet.')
}
async function inspect() {
  if (registration?.active) {
    try {
      current = await ask(registration.active, 'ABOUT')
      out('summary', current.count + ' app files · ' + fmt(current.bytes))
    } catch (e) {
      issue = e.message
    }
  }
  if (registration?.waiting) {
    try {
      waitingInfo = await ask(registration.waiting, 'ABOUT')
      window.dispatchEvent(new CustomEvent('tableveil-update', { detail: waitingInfo }))
    } catch {}
  }
  redraw()
}
function observe(sw) {
  if (!sw) return
  sw.addEventListener('statechange', () => {
    if (sw.state === 'redundant' && !registration?.waiting)
      installIssue = 'Download incomplete. Reconnect and check again.'
    if (sw.state === 'installed' || sw.state === 'activated') installIssue = ''
    void inspect()
  })
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  promptEvent = e
  redraw()
})
window.addEventListener('appinstalled', () => {
  promptEvent = null
  message('Installed. Verify the offline files before leaving the network.')
  redraw()
})
async function start() {
  if (!isSecureContext || !('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) {
    issue = 'Install from GitHub Pages over HTTPS or use localhost. This window cannot cache the app.'
    redraw()
    return
  }
  try {
    registration = await navigator.serviceWorker.register(new URL('sw.js', root), {
      scope: root.href,
      updateViaCache: 'none',
    })
    registration.addEventListener('updatefound', () => {
      observe(registration.installing)
      redraw()
    })
    observe(registration.installing)
    navigator.serviceWorker.addEventListener('controllerchange', () => void inspect())
    await inspect()
  } catch {
    issue = 'Could not start offline storage. Check the connection and browser permissions.'
    redraw()
  }
}
const boot = start()
async function storage() {
  if (!navigator.storage?.estimate) return
  try {
    const stats = await navigator.storage.estimate(),
      protectedData = await navigator.storage.persisted?.()
    out(
      'space',
      fmt(stats.usage || 0) +
        ' used on this origin' +
        (stats.quota ? ' · ' + fmt(Math.max(0, stats.quota - (stats.usage || 0))) + ' available' : '') +
        (protectedData ? ' · Persistent storage enabled' : ''),
    )
    field('persist').hidden = !!protectedData || !navigator.storage.persist
  } catch {}
}
async function check() {
  const response = await fetch(new URL('release.json', root), { cache: 'no-store' })
  if (!response.ok) throw new Error('Release information is unavailable. Your installed copy remains available.')
  const meta = await response.json()
  if (!meta.key || !meta.version) throw new Error('Invalid release details.')
  try {
    localStorage.setItem(key, String(Date.now()))
  } catch {}
  await registration.update()
  if (registration.installing) {
    const sw = registration.installing
    message('Verifying ' + meta.version + ' · ' + fmt(meta.bytes) + '…')
    await new Promise((resolve) => {
      const stop = setTimeout(resolve, 35000)
      const test = () => {
        if (['installed', 'activated', 'redundant'].includes(sw.state)) {
          clearTimeout(stop)
          sw.removeEventListener('statechange', test)
          resolve()
        }
      }
      sw.addEventListener('statechange', test)
      test()
    })
  }
  await inspect()
  if (registration.waiting) message('Update downloaded. Save your work before restarting.')
  else if (current?.key === meta.key) message('You have the latest build.')
  else if (registration.installing) message('Still downloading. Check back shortly.')
  else message('New build ' + meta.version + ' found. Retry when all release files are online.')
}
async function act(action) {
  if (busy) return
  busy = true
  redraw()
  try {
    if (action === 'install') {
      const prompt = promptEvent
      if (prompt) {
        promptEvent = null
        await prompt.prompt()
        const { outcome } = await prompt.userChoice
        message(
          outcome === 'accepted'
            ? 'Launch the installed app and verify its offline files.'
            : 'You can install later from the Chrome menu.',
        )
      }
    } else if (action === 'persist') {
      const accepted = await navigator.storage.persist()
      message(
        accepted
          ? 'Storage persistence enabled. Continue to keep backups.'
          : 'Your browser manages this permission. Keep a local backup of important worlds.',
      )
      await storage()
    } else if (action === 'verify' || action === 'repair') {
      message(action === 'verify' ? 'Checking every cached app file…' : 'Replacing missing or damaged app files…')
      const r = await ask(registration.active, action.toUpperCase())
      field('repair').hidden = !r.missing.length
      out(
        'summary',
        r.missing.length
          ? r.missing.length + ' of ' + r.count + ' files need repair.'
          : 'Offline files verified · ' + r.count + ' files · ' + fmt(r.bytes),
      )
      message(
        r.missing.length
          ? 'Missing or damaged files include ' +
              r.missing.slice(0, 3).join(', ') +
              '. Reconnect and repair or update.'
          : 'TableVeil, Studio and Walkthroughs are ready offline. Open saved worlds on this device to check your own imported content.',
      )
      await storage()
    } else if (action === 'check') {
      message('Checking for updates…')
      try {
        await check()
      } catch {
        message('Could not reach the release server. Retry online. Your saved copy is unchanged.')
      }
    } else if (action === 'apply') {
      if (sessionActive()) throw new Error('End the live session before restarting.')
      const sw = registration.waiting
      if (!sw) throw new Error('No update waiting. Check again.')
      message('Verifying the new build…')
      await ask(sw, 'APPLY')
      if (sw.state !== 'activated')
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Finish by closing and reopening the app.')), 12000)
          const ready = () => {
            if (sw.state === 'activated') {
              clearTimeout(timeout)
              sw.removeEventListener('statechange', ready)
              resolve()
            }
          }
          sw.addEventListener('statechange', ready)
          ready()
        })
      if (sessionActive()) message('The update will appear after your session when you reopen the app.')
      else location.reload()
    }
  } catch (e) {
    message(e.message || 'Action failed. Try again when online.')
  } finally {
    busy = false
    redraw()
  }
}
export function openInstall(activeTest) {
  if (typeof activeTest === 'function') setSessionActive(activeTest)
  if (!dialog) {
    dialog = document.createElement('dialog')
    dialog.setAttribute('aria-label', 'Installation and updates')
    dialog.id = 'tableveil-install'
    dialog.innerHTML = `<style>
    #tableveil-install{position:fixed;inset:0;z-index:10009;color-scheme:dark;padding:0;border:1px solid #ffffff28;border-radius:22px;width:min(445px,94vw);max-width:94vw;max-height:90vh;max-height:90dvh;margin:auto;text-align:left;color:#f8f7ec;background:#123633;font:15px/1.48 system-ui,sans-serif;box-shadow:0 14px 90px #0007;overflow:auto;overscroll-behavior:contain}
    #tableveil-install:not([open]),#tableveil-install [hidden]{display:none!important}
    #tableveil-install::backdrop{background:#041915a8;backdrop-filter:blur(5px)}
    #tableveil-install *{box-sizing:border-box}
    #tableveil-install section{display:block;margin:0;padding:16px 21px;background:none;border:0;border-radius:0;border-bottom:1px solid #ffffff2a}
    #tableveil-install section:last-child{border:0}
    #tableveil-install p{color:#dfede6;line-height:1.5;margin:6px 0;font:inherit;font-size:14px}
    #tableveil-install strong{color:#ffda91;font:600 15px/1.4 system-ui,sans-serif}
    #tableveil-install button{font:600 14px/1.3 system-ui,sans-serif;min-width:46px;min-height:46px;background:#204a44;color:#fff8e9;border:1px solid #ffffff40;border-radius:12px;padding:9px 12px;cursor:pointer;flex:1;align-items:center;justify-content:center;display:inline-flex;touch-action:manipulation}
    #tableveil-install button.gold{background:#ffcd80;color:#17332e;border:0;margin-top:8px;width:100%}
    #tableveil-install button[disabled]{opacity:.48;cursor:default}
    #tableveil-install button:focus-visible{outline:3px solid #f3bf6e}
    #tableveil-install .flexrow{display:flex;align-items:center;gap:10px}
    #tableveil-install .cta{display:flex;gap:6px;margin-top:14px}
    #tableveil-install [data-id=next]:not(:empty){color:#ffd587}
    #tableveil-install [data-id=status]{font-weight:600;color:#fff7e2;overflow-wrap:anywhere}
    #tableveil-install [data-id=status]:not(:empty){padding:10px 12px;background:#082a29;border-radius:9px}
    #tableveil-install small{display:block;color:#b3d3c7;margin-top:8px;font-size:12px}
    </style>
    <section><div class="flexrow"><img alt="" src="${new URL('icons/' + (studio ? 'studio' : 'mark') + '.svg', root)}" style="width:50px;height:50px;border-radius:12px"><div style="flex:1"><div style="font:24px Georgia,serif">${appName}</div><strong data-id="title">${VERSION}</strong></div><button style="flex:0;font-size:24px" aria-label="Close" data-id="close">×</button></div>
    <p data-id="how"></p><button class="gold" hidden data-id="install" data-action="install">Install ${appName}</button></section>
    <section><strong>Offline files &amp; updates</strong>
    <p data-id="summary"></p><p data-id="next"></p>
    <div class="cta"><button data-id="verify" data-action="verify">Verify offline files</button><button data-id="check" data-action="check">Check for updates</button></div>
    <button class="gold" hidden data-id="repair" data-action="repair">Repair offline files</button>
    <button class="gold" hidden data-id="apply" data-action="apply">Restart &amp; update</button>
    <p data-id="status" aria-live="polite"></p><small data-id="checked"></small></section>
    <section><strong>Local storage</strong><p>Keep private backups on your device. Clearing browser storage can erase worlds, drafts and imported designs.</p>
    <small data-id="space"></small><button hidden style="margin-top:10px" data-id="persist" data-action="persist">Request persistent storage</button></section>`
    document.body.append(dialog)
    field('close').onclick = () => dialog.close()
    dialog.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]')
      if (button) void act(button.dataset.action)
    })
  }
  if (!dialog.open) dialog.showModal()
  redraw()
  void storage()
  void boot.then(inspect)
}
