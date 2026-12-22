/* TableVeil transport. A room code discovers an endpoint. Only the host grants a seat.
   Never send an unfiltered world, even to a peer with the DM role. */
import Peer from './vendor/peer.js'
import jsQR from './vendor/jsqr.js'
import qrcode from './vendor/qr.js'
import { zlibSync, unzlibSync } from './vendor/fflate.js'

const alpha = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
  // Keep room and QR discovery stable. Negotiate the new state protocol
  // during admission so older players see an actionable update message.
  wire = 1,
  protocol = 2,
  slice = 3500,
  max = 16 * 1024 * 1024
const rand = (n = 20) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => alpha[v % alpha.length]).join('')
const clean = (s) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .slice(0, 32)
const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const roleLabel = { player: 'Player', dm: 'Co-DM', table: 'Table screen' }
const methods = {
  cloud: 'PeerJS · Wi-Fi with internet',
  browser: 'This browser · second tab',
  local: 'Local PeerServer · LAN',
  manual: 'Offline · two-way pairing',
}
const first = { cloud: 'P', local: 'L', browser: 'B', manual: 'M' }
const guides = {
  cloud:
    'Use a room code or QR. PeerJS Cloud introduces devices. WebRTC carries the session directly, with no external relay.',
  local:
    'Use your own trusted HTTPS PeerServer. Everyone must reach it over the same network. No external signalling or relay.',
  browser:
    'Use a trusted tab in this browser profile. It can join without internet. Tabs share local saves, so use a separate device for public displays.',
  manual:
    'Both devices need TableVeil saved offline and a shared network that permits device-to-device traffic. Exchange an offer and answer by QR or text for each device.',
}
const fail = {
  'peer-unavailable': 'No room found. Check the code and make sure the host is online.',
  'browser-incompatible': 'WebRTC is unavailable here. Open TableVeil in a current browser.',
  'server-error': 'The signalling service is unavailable. Check your network or choose another method.',
  network: 'Signalling failed. Check internet access or select a local pairing method.',
  'socket-error': 'Could not reach the signalling service. Check your server and network.',
  'unavailable-id': 'This room code is taken. Start again for a fresh code.',
  'invalid-id': 'Invalid device identifier. Please restart the connection.',
  webrtc: 'The devices could not reach one another. Try a shared Wi-Fi network without client isolation.',
}
const hints = {
  build: 'Build shared areas',
  move: 'Move pieces & resolve requests',
  publish: 'Publish shared edits',
  tv: 'Direct the Table camera',
}
function options(values, selected) {
  return Object.entries(values)
    .map(
      ([key, title]) =>
        '<option value="' + key + '" ' + (key === selected ? 'selected' : '') + '>' + title + '</option>',
    )
    .join('')
}
function normalServer(txt) {
  let url
  try {
    url = new URL(txt)
  } catch {
    throw Error('Enter the full address of your local HTTPS PeerServer.')
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw Error('Use a trusted HTTPS address without credentials or query parameters.')
  return url.href
}
function parseInvite(raw) {
  let s = String(raw || '').trim(),
    server = ''
  if (s.includes('#join=')) s = s.slice(s.indexOf('#join=') + 1)
  if (s.startsWith('join=')) {
    const p = new URLSearchParams(s)
    s = p.get('join') || ''
    server = p.get('server') || ''
  }
  const code = s.toUpperCase().replace(/[\s-]+/g, '')
  if (!/^[PLB][A-Z2-9]{7}$/.test(code))
    throw Error('Enter the eight-character room code or paste a TableVeil invitation.')
  return { code, method: { P: 'cloud', L: 'local', B: 'browser' }[code[0]], server }
}
function qr(value) {
  try {
    const q = qrcode(0, 'M')
    q.addData(value, 'Byte')
    q.make()
    return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true })
  } catch {
    return '<small>Use the copy button for this large pairing message.</small>'
  }
}
function invite(code, server) {
  const url = new URL(location.href)
  url.search = ''
  url.hash = new URLSearchParams({ join: code, ...(server ? { server } : {}) }).toString()
  return url.toString()
}
function clipboard(value, b) {
  function feedback(ok) {
    if (!b.isConnected) return
    const original = b.textContent
    b.textContent = ok ? 'Copied' : 'Select text below'
    setTimeout(() => {
      b.textContent = original
    }, 1400)
  }
  function fallback() {
    const field = document.createElement('textarea')
    field.readOnly = true
    field.value = value
    b.parentNode.after(field)
    field.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {}
    if (ok) field.remove()
    feedback(ok)
  }
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(value).then(() => feedback(true), fallback)
  else fallback()
}
function pack(desc) {
  const data = zlibSync(new TextEncoder().encode(desc.sdp))
  return 'TV1-' + desc.type[0].toUpperCase() + '-' + btoa(String.fromCharCode(...data))
}
function unpack(txt, type) {
  let value = String(txt).trim()
  if (value.length > 12000 || !value.startsWith('TV1-' + type[0].toUpperCase() + '-'))
    throw Error('Scan or paste the ' + type + ' from the other device.')
  let sdp = ''
  try {
    sdp = new TextDecoder().decode(
      unzlibSync(
        Uint8Array.from(atob(value.slice(6)), (c) => c.charCodeAt(0)),
        { out: new Uint8Array(32768) },
      ),
    )
  } catch {}
  if (!sdp.startsWith('v=0') || !sdp.includes('m=application') || sdp.includes('m=audio') || sdp.includes('m=video'))
    throw Error('Unable to read this pairing message. Create a fresh ' + type + '.')
  return { type, sdp }
}
function iceReady(pc) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve()
    const stop = () => {
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange', check)
      resolve()
    }
    const check = () => {
      if (pc.iceGatheringState === 'complete') stop()
    }
    const timer = setTimeout(stop, 6000)
    pc.addEventListener('icegatheringstatechange', check)
  })
}
const styles = `
#tv-link-root {margin:auto;box-sizing:border-box;position:fixed;inset:0;width:min(94vw,485px);max-width:94vw;height:fit-content;max-height:90vh;max-height:90dvh;background:#fcfaf2;color:#203c37;color-scheme:light;overflow:auto;overscroll-behavior:contain;border:1px solid #d0dcd4;border-radius:22px;box-shadow:0 24px 96px #00191359;padding:0;text-align:left;font:15px/1.45 DM,system-ui,sans-serif;letter-spacing:normal;z-index:99999}
#tv-link-root:not([open]) {display:none}
#tv-link-root::backdrop {background:rgba(6,28,25,.65);backdrop-filter:blur(4px)}
#tv-link-root *{box-sizing:border-box}
#tv-link-root .tl-head {position:sticky;z-index:1;top:0;padding:14px 18px;display:flex;align-items:center;gap:12px;background:#103c36;color:#fff7ec}
#tv-link-root .tl-title{font:400 24px/1.1 Veil,Georgia,serif;flex:1;letter-spacing:-.6px}
#tv-link-root .tl-main{padding:18px 20px 22px}
#tv-link-root label{font-size:14px;color:#21443a;font-weight:600;display:block;margin:.6em 0 .3em}
#tv-link-root label:first-child{margin-top:0}
#tv-link-root input:not([type=checkbox]),#tv-link-root select,#tv-link-root textarea,#tv-link-root button{min-width:0;width:100%;min-height:46px;border-radius:12px;padding:10px 12px;margin:0;background:#fffcf7;border:1px solid #c1d1c4;color:#183831;font:inherit;font-size:16px;letter-spacing:normal;line-height:1.3}
#tv-link-root textarea{font-size:13px;word-break:break-all;min-height:64px;resize:vertical}
#tv-link-root button{cursor:pointer;font-size:14px;background:#ecf0e8;font-weight:650;touch-action:manipulation;overflow-wrap:anywhere}
#tv-link-root button:active{filter:brightness(.9)}
#tv-link-root button:disabled{opacity:.55;cursor:default}
#tv-link-root .tl-close {height:44px;width:44px;min-height:44px;padding:0;font-size:26px;line-height:1;border-color:#ffffff38;background:#ffffff0b;color:#fffbf1}
#tv-link-root button.tl-go {background:#136753;color:#fff;border-color:transparent}
#tv-link-root button.tl-alt {background:#ffd092;color:#173a35;border-color:transparent}
#tv-link-root button.tl-warn {color:#94462c;border-color:#e7cfba;background:#faf2e7}
#tv-link-root .tl-note, #tv-link-root small {display:block;color:#4b675e;font-size:13px;line-height:1.45;margin:8px 0 12px;overflow-wrap:anywhere}
#tv-link-root .tl-row {display:flex;align-items:center;gap:8px;margin-top:9px}
#tv-link-root .tl-row > *{flex:1;min-width:0}
#tv-link-root .tl-note:empty,#tv-link-root [hidden]{display:none!important}
#tv-link-root .tl-box{border:1px solid #c6d8c9;background:#ebf2e9;margin-bottom:14px;border-radius:15px;padding:13px;word-break:break-word}
#tv-link-root .tl-box label{display:flex;gap:10px;min-height:36px;align-items:center;margin:4px 0;font-weight:500}
#tv-link-root input[type=checkbox]{width:21px;height:21px;accent-color:#12604b}
#tv-link-root .tl-qr {max-width:min(62vw,220px);margin:12px auto;color:#000;line-height:0}
#tv-link-root .tl-qr svg {width:100%;background:white;height:auto}
#tv-link-root .tl-wide{max-width:min(80vw,352px)}
#tv-link-root b,#tv-link-root strong{color:#163631}
#tv-link-root .tl-code{font:700 27px/1.4 ui-monospace,monospace;display:block;text-align:center;letter-spacing:.09em}
#tv-link-root .tl-status{display:block;padding:10px 13px;border-radius:10px;background:#e6efe6;color:#275749;margin:0 0 12px;font-size:14px;overflow-wrap:anywhere}
#tv-link-root .tl-status:empty{display:none}
#tv-link-root .tl-status[data-bad="1"]{background:#f7e4cf;color:#893c28}
#tv-link-root .tl-scan video{width:100%;max-height:40vh;object-fit:cover;border-radius:12px}
#tv-link-root .tl-scan{padding:14px;background:#e9efe7;margin-bottom:12px;border-radius:14px}
#tv-link-root .tl-div{border-top:1px solid #d8e2d7;padding-top:13px;margin-top:16px}
#tv-link-root :focus-visible{outline:3px solid #eeac59;outline-offset:1px}
`

export class Link {
  constructor(callbacks = {}) {
    this.events = callbacks
    this.mode = 'idle'
    this.code = ''
    this.members = new Map()
    this.channels = new Set()
    this.resumes = new Map()
    this.pending = new Set()
    this.me = null
    this.connected = false
    this.attempt = 0
    this.method = 'cloud'
    this.server = ''
    this.status = ''
    this.bad = false
    this.timers = new Set()
    this.view = 'host'
    this.guest = { name: '', role: 'player' }
    this.token = ''
    this.openInvites = true
    this.root = document.createElement('dialog')
    this.root.id = 'tv-link-root'
    this.root.setAttribute('aria-label', 'TableVeil session')
    this.root.addEventListener('close', () => this.stopScan())
    document.body.appendChild(this.root)
    this.ticker = setInterval(() => this.tick(), 3500)
  }
  event(name, ...args) {
    try {
      const v = this.events[name]?.(...args)
      v?.catch?.((e) => console.error(e))
    } catch (e) {
      console.error(e)
    }
  }
  get pendingCount() {
    return this.pending.size
  }
  el(id) {
    return this.root.querySelector('#tv-link-' + id)
  }
  delay(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id)
      fn()
    }, ms)
    this.timers.add(id)
    return id
  }
  setStatus(text, bad = false) {
    this.status = text
    this.bad = bad
    const el = this.el('status')
    if (el) {
      el.textContent = text
      el.dataset.bad = bad ? '1' : '0'
    }
    this.event('onStatus')
  }
  stopScan() {
    this.camToken = null
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop())
    this.stream = null
    const el = this.el('cam')
    if (el) el.hidden = true
  }
  async scan(cb) {
    this.stopScan()
    const token = (this.camToken = rand())
    const place = this.el('cam')
    place.hidden = false
    place.innerHTML = '<video muted autoplay playsinline></video><button type="button">Cancel scan</button>'
    place.querySelector('button').onclick = () => this.stopScan()
    place.scrollIntoView({ block: 'nearest' })
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      })
      if (this.camToken !== token) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      const v = place.querySelector('video')
      v.srcObject = stream
      await v.play()
      const c = document.createElement('canvas'),
        ctx = c.getContext('2d', { willReadFrequently: true })
      const loop = () => {
        if (this.camToken !== token) return
        if (v.readyState > 1 && v.videoWidth > 0) {
          const scale = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight))
          c.width = v.videoWidth * scale
          c.height = v.videoHeight * scale
          ctx.drawImage(v, 0, 0, c.width, c.height)
          const data = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, {
            inversionAttempts: 'dontInvert',
          })
          if (data?.data) {
            this.stopScan()
            try {
              cb(data.data)
            } catch (e) {
              this.setStatus(e.message, true)
            }
            return
          }
        }
        setTimeout(loop, 180)
      }
      loop()
    } catch {
      if (this.camToken === token) {
        this.stopScan()
        this.setStatus('Camera unavailable. Allow camera access over HTTPS or use the code or copied text.', true)
      }
    }
  }
  open(view = 'host') {
    if (view === 'auto') {
      if (!location.hash.startsWith('#join=')) return false
      if (this.mode !== 'idle') {
        this.setStatus('Leave the current session before joining another one.', true)
        return false
      }
      try {
        const p = parseInvite(location.hash)
        this.view = 'join'
        this.method = p.method
        this.server = p.server
        this.code = p.code
        if (p.server) this.setStatus('Check the local signalling address before connecting.')
        try {
          history.replaceState(history.state, '', location.href.split('#')[0])
        } catch {}
      } catch (e) {
        this.view = 'join'
        this.setStatus(e.message, true)
      }
    } else if (this.mode === 'idle') {
      if (this.view !== view) {
        this.status = ''
        this.code = ''
        this.manual = null
      }
      this.view = view === 'host' ? 'host' : 'join'
    } else this.view = this.mode
    this.render()
    if (!this.root.open) this.root.showModal()
    return true
  }
  dismiss() {
    this.root.close()
    this.stopScan()
  }
  render() {
    this.stopScan()
    const host = this.view === 'host',
      active = this.mode !== 'idle',
      manual = this.method === 'manual'
    const title = host ? (active ? 'Your session' : 'Host a session') : this.me ? 'Your connection' : 'Join a session'
    let html = ''
    if (!active) {
      html =
        (host
          ? ''
          : '<label for="tv-link-name">Your name</label><input id="tv-link-name" placeholder="Name shown to the DM" maxlength="32" autocomplete="nickname" value="' +
            esc(this.guest.name) +
            '"><label for="tv-link-role">Join as</label><select id="tv-link-role">' +
            options(roleLabel, this.guest.role) +
            '</select>') +
        '<label for="tv-link-method">Connection</label><select id="tv-link-method">' +
        options(methods, this.method) +
        '</select><small id="tv-link-guide">' +
        guides[this.method] +
        '</small>' +
        '<div id="tv-link-local" ' +
        (this.method === 'local' ? '' : 'hidden') +
        '><label for="tv-link-server">PeerServer URL</label><input id="tv-link-server" type="url" autocomplete="off" placeholder="https://lan.example.org:9000/peerjs" value="' +
        esc(this.server) +
        '"><small>Check the address with your host before connecting.</small></div>'
      if (host) html += '<button class="tl-go" id="tv-link-start">Start session</button>'
      else
        html +=
          '<label id="tv-link-input-label" for="tv-link-input">' +
          (manual ? 'Host offer' : 'Room code or invitation link') +
          '</label>' +
          '<input id="tv-link-input" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="' +
          (manual ? 'Paste the TV1-O- message' : 'Enter code or paste link') +
          '" value="' +
          esc(this.code) +
          '"><div class="tl-row"><button id="tv-link-scan">Scan QR</button><button class="tl-go" id="tv-link-connect">' +
          (manual ? 'Make answer' : 'Request to join') +
          '</button></div>'
    } else if (host) {
      html = '<div id="tv-link-pending"></div>'
      if (manual) {
        html +=
          '<b>Pair without a server</b><small>Keep this screen visible. Each device needs a separate exchange. Only scan codes from devices you trust.</small>'
        if (this.manualOffer)
          html +=
            this.manualOutput(this.manualOffer, 'Show this offer to the guest') +
            '<label for="tv-link-answer">Their answer</label><textarea id="tv-link-answer" placeholder="Paste the TV1-A- message"></textarea><div class="tl-row"><button id="tv-link-scan">Scan answer</button><button class="tl-go" id="tv-link-accept">Connect</button></div>'
        if (!this.gathering)
          html +=
            '<div class="tl-row"><button id="tv-link-offer">' +
            (this.manualOffer ? 'Replace offer' : 'Create new offer') +
            '</button></div>'
      } else if (this.code) {
        const href = invite(this.code, this.method === 'local' ? this.server : '')
        html += '<b class="tl-code" id="tv-link-code">' + this.code.slice(0, 4) + '-' + this.code.slice(4) + '</b>'
        if (this.openInvites)
          html +=
            (this.method === 'browser' ? '' : '<div class="tl-qr">' + qr(href) + '</div>') +
            '<small>' +
            esc(guides[this.method]) +
            '</small><div class="tl-row"><button id="tv-link-copy">Copy code</button><button class="tl-go" id="tv-link-url">Copy invite link</button></div>'
        html +=
          '<div class="tl-row"><button id="tv-link-lock">' +
          (this.openInvites ? 'Pause invitations' : 'Resume invitations') +
          '</button></div>'
      }
      html += '<div id="tv-link-members" class="tl-div"></div>'
    } else {
      if (this.manualAnswer && !this.me) html += this.manualOutput(this.manualAnswer, 'Show your answer to the host')
      else
        html +=
          '<b>' +
          esc(this.guest.name) +
          '</b><small>' +
          esc(roleLabel[this.me?.role || this.guest.role]) +
          ' · ' +
          esc(methods[this.method]) +
          '</small>'
      if (this.me && this.connected) html += '<button class="tl-go" id="tv-link-back">Back to the table</button>'
    }
    if (active)
      html +=
        '<div class="tl-row"><button class="tl-warn" id="tv-link-stop">' +
        (host ? 'End session' : this.me ? 'Leave session' : 'Cancel connection') +
        '</button></div>'
    this.root.innerHTML =
      '<style>' +
      styles +
      '</style><div class="tl-head"><div class="tl-title">' +
      title +
      '</div><button autofocus aria-label="Close" class="tl-close" id="tv-link-close">×</button></div><div class="tl-main"><div role="status" aria-live="polite" class="tl-status" data-bad="' +
      (this.bad ? '1' : '0') +
      '" id="tv-link-status">' +
      esc(this.status) +
      '</div><div hidden class="tl-scan" id="tv-link-cam"></div>' +
      html +
      '</div>'
    const on = (id, fn) => {
      const el = this.el(id)
      if (el) el.onclick = fn
    }
    on('close', () => this.dismiss())
    on('back', () => this.dismiss())
    on('stop', () => {
      if (
        this.connected &&
        this.mode === 'host' &&
        this.members.size &&
        !confirm('End this session for every connected device?')
      )
        return
      this.close()
      this.dismiss()
    })
    on('lock', () => {
      this.openInvites = !this.openInvites
      if (!this.openInvites) for (const c of [...this.pending]) this.reject(c, 'The host paused invitations.')
      this.render()
    })
    on('copy', (e) => clipboard(this.code, e.currentTarget))
    on('url', (e) => clipboard(invite(this.code, this.method === 'local' ? this.server : ''), e.currentTarget))
    on('start', () => this.start())
    on('connect', () => this.start())
    on('scan', () =>
      this.scan((txt) => {
        if (host) {
          this.el('answer').value = txt
          this.acceptAnswer()
          return
        }
        if (txt.startsWith('TV1-O-')) this.setMethod('manual')
        else this.useCode(txt)
        this.el('input').value = txt
        this.setStatus('Scanned. Check your name, role and connection, then continue.')
      }),
    )
    on('offer', () => this.makeOffer())
    on('accept', () => this.acceptAnswer())
    on('pair-copy', (e) => clipboard(this.manualOffer || this.manualAnswer, e.currentTarget))
    if (!active) {
      this.el('method').onchange = (e) => {
        this.setMethod(e.target.value)
        if (this.el('input')) this.el('input').value = ''
        this.code = ''
        this.setStatus('')
      }
      if (!host) {
        this.el('input').oninput = (e) => {
          try {
            this.useCode(e.target.value)
          } catch {}
        }
        this.el('input').onkeydown = (e) => {
          if (e.key === 'Enter') this.start()
        }
      }
    } else if (host) this.refreshRoster()
  }
  setMethod(m) {
    this.method = m
    this.el('method').value = m
    this.el('local').hidden = m !== 'local'
    this.el('guide').textContent = guides[m]
    if (this.el('connect')) {
      this.el('input-label').textContent = m === 'manual' ? 'Host offer' : 'Room code or invitation link'
      this.el('input').placeholder = m === 'manual' ? 'Paste the TV1-O- message' : 'Enter code or paste link'
      this.el('connect').textContent = m === 'manual' ? 'Make answer' : 'Request to join'
    }
  }
  useCode(v) {
    const p = parseInvite(v)
    this.setMethod(p.method)
    if (p.server) this.el('server').value = p.server
    return p
  }
  manualOutput(value, title) {
    return (
      '<div class="tl-div"><b>' +
      title +
      '</b><div class="tl-qr tl-wide">' +
      qr(value) +
      '</div><textarea readonly aria-label="Pairing message">' +
      esc(value) +
      '</textarea><div class="tl-row"><button id="tv-link-pair-copy">Copy pairing text</button></div></div>'
    )
  }
  refreshRoster() {
    if (this.mode !== 'host' || !this.el('members')) return
    const pending = this.el('pending'),
      members = this.el('members')
    const checks = [...pending.querySelectorAll('input')].reduce((m, el) => m.set(el.id, el.checked), new Map())
    pending.replaceChildren()
    for (const c of this.pending) {
      const item = document.createElement('div')
      item.className = 'tl-box'
      const { role, name } = c.request
      item.innerHTML =
        '<b>' +
        esc(name) +
        '</b> requests ' +
        roleLabel[role] +
        ' access.' +
        (role === 'dm'
          ? Object.entries(hints)
              .map(
                ([k, v]) =>
                  '<label><input id="tl-' +
                  c.uid +
                  '-' +
                  k +
                  '" type="checkbox" ' +
                  ((checks.get('tl-' + c.uid + '-' + k) ?? ['build', 'move'].includes(k)) ? 'checked' : '') +
                  '>' +
                  v +
                  '</label>',
              )
              .join('')
          : '') +
        '<div class="tl-row"><button class="tv-link-deny">Decline</button><button class="tl-go tv-link-approve">Approve</button></div>'
      item.querySelector('.tv-link-deny').onclick = () => this.reject(c, 'The host declined the request.')
      item.querySelector('.tv-link-approve').onclick = () => {
        if (!this.pending.has(c)) return
        const caps = Object.fromEntries(
          Object.keys(hints).map((k) => [k, !!item.querySelector('#tl-' + c.uid + '-' + k)?.checked]),
        )
        this.admit(c, { id: rand(), role, name, caps })
        if (!this.pending.size) this.dismiss()
      }
      pending.append(item)
    }
    members.replaceChildren()
    const head = document.createElement('b')
    head.textContent = this.members.size ? 'Connected · ' + this.members.size : 'Waiting for devices'
    members.append(head)
    for (const m of this.members.values()) {
      const r = document.createElement('div')
      r.className = 'tl-row'
      r.innerHTML =
        '<span>' + esc(m.name) + '<small>' + roleLabel[m.role] + '</small></span><button>Disconnect</button>'
      r.querySelector('button').onclick = () => this.kick(m.id)
      members.append(r)
    }
  }
  start() {
    if (this.mode !== 'idle') return
    const host = this.view === 'host'
    const input = this.el('input')?.value.trim()
    try {
      if (!host) {
        const role = this.el('role').value
        this.guest = { role, name: clean(this.el('name').value) || roleLabel[role] }
        if (this.method !== 'manual') {
          const parsed = parseInvite(input)
          this.code = parsed.code
          this.setMethod(parsed.method)
          if (parsed.server && !this.el('server').value) this.el('server').value = parsed.server
        } else unpack(input, 'offer')
      }
      this.server = this.method === 'local' ? normalServer(this.el('server').value) : ''
      this.mode = host ? 'host' : 'join'
      this.openInvites = true
      this.attempt = 0
      this.token = ''
      this.me = null
      if (host) this.code = this.method === 'manual' ? '' : first[this.method] + rand(7)
      this.setStatus(host ? 'Starting your session…' : 'Connecting to the host…')
      this.render()
      this.connect(input)
    } catch (e) {
      if (this.mode !== 'idle') this.close(e.message)
      this.setStatus(e.message, true)
    }
  }
  connect(input) {
    if (this.method === 'browser') this.browser()
    else if (this.method === 'manual') {
      if (this.mode === 'host') {
        this.connected = true
        this.makeOffer()
      } else this.answer(input)
    } else this.peerConnection()
  }
  browser() {
    if (typeof BroadcastChannel !== 'function') throw Error('This browser cannot link tabs. Try Wi-Fi instead.')
    const prefix = 'tableveil-' + wire + '-' + this.code + '-'
    // The lobby contains only a random rendezvous ID. Payloads go via individual tab channels.
    if (this.mode === 'host') {
      this.lobby = new BroadcastChannel(prefix + 'lobby')
      this.lobby.onmessage = ({ data }) => {
        if (
          this.mode !== 'host' ||
          typeof data !== 'string' ||
          !/^[A-Z2-9]{25}$/.test(data) ||
          this.channels.size > 40
        )
          return
        const c = this.localChannel(prefix + data)
        this.ctrl(c, { t: 'knock' })
      }
      this.connected = true
      this.setStatus('Tab pairing is ready. Use the same browser profile.')
      this.refreshRoster()
    } else {
      const pair = rand(25),
        c = this.localChannel(prefix + pair),
        lobby = new BroadcastChannel(prefix + 'lobby')
      lobby.postMessage(pair)
      lobby.close()
      this.delay(() => {
        if (this.channels.has(c) && !c.waiting && !c.seat)
          this.drop(c, 'No reply from that tab. Check the code, site and browser profile.')
      }, 5000)
    }
  }
  localChannel(key) {
    const bc = new BroadcastChannel(key)
    const c = this.channel(
      (text) => bc.postMessage(text),
      () => bc.close(),
    )
    bc.onmessage = ({ data }) => this.receive(c, data)
    return c
  }
  peerConnection() {
    if (typeof RTCPeerConnection !== 'function') throw Error('WebRTC is unavailable. Try a current browser on HTTPS.')
    const host = this.mode === 'host',
      local = this.method === 'local',
      server = local && new URL(this.server)
    const opts = {
      debug: 0,
      config: { iceServers: local ? [] : [{ urls: 'stun:stun.l.google.com:19302' }] },
      ...(local ? { host: server.hostname, port: +server.port || 443, secure: true, path: server.pathname } : {}),
    }
    const machine = 'tv' + wire + '-' + this.code
    const p = (this.peer = new Peer(host ? machine : 'tvdevice-' + rand(), opts))
    const current = () => this.peer === p && this.mode !== 'idle'
    p.on('connection', (conn) => {
      if (!host || !current() || this.channels.size > 40 || conn.serialization !== 'raw') {
        conn.close()
        return
      }
      this.wrapPeer(conn)
    })
    p.on('call', (call) => call.close())
    p.on('open', () => {
      if (!current()) return
      if (host) {
        this.connected = true
        this.setStatus('Invitations are ready. Approve each device here.')
        return
      }
      if (this.channels.size) {
        if (this.connected) this.setStatus('Connected to the host.')
        return
      }
      const conn = p.connect(machine, { reliable: true, serialization: 'raw' })
      if (conn) this.wrapPeer(conn)
      else this.retry('The signalling service is unavailable.')
    })
    p.on('error', (e) => {
      if (!current()) return
      const msg = fail[e.type] || 'Could not establish a connection. Please check your network.'
      if (host && e.type === 'unavailable-id' && !this.connected && this.attempt++ < 2) {
        this.code = first[this.method] + rand(7)
        this.render()
        this.peerConnection()
        return
      }
      if (!this.connected) {
        if (host) this.terminal(msg)
        else this.retry(msg)
      } else this.setStatus(msg, true)
    })
    p.on('disconnected', () => {
      if (!current()) return
      this.setStatus('Signalling interrupted. Existing links can keep working. Retrying…', true)
      this.delay(() => {
        if (current() && p.disconnected && !p.destroyed)
          try {
            p.reconnect()
          } catch {}
      }, 2500)
    })
    this.delay(() => {
      if (!current() || this.connected || [...this.channels].some((c) => c.waiting)) return
      const why = 'No connection yet. Check the signalling service or try Wi-Fi without device isolation.'
      if (host) this.terminal(why)
      else this.retry(why)
    }, 21500)
  }
  wrapPeer(conn) {
    const c = this.channel(
      (text) => conn.send(text),
      () => conn.close(),
      () => conn.dataChannel?.bufferedAmount || 0,
    )
    conn.on('open', () => {
      if (this.mode === 'join') this.hello(c)
    })
    conn.on('data', (data) => this.receive(c, data))
    conn.on('close', () => this.drop(c))
    conn.on('error', () => this.drop(c, 'The peer channel was interrupted.'))
  }
  async rtcSetup(offer) {
    if (typeof RTCPeerConnection !== 'function') throw Error('WebRTC is unavailable on this device.')
    if (this.manualPC) {
      this.manualPC.close()
      this.manualPC = null
    }
    const pc = (this.manualPC = new RTCPeerConnection({ iceServers: [] }))
    const attach = (dc) => {
      if (dc.label !== 'tv' + wire || pc !== this.manualPC) {
        dc.close()
        return
      }
      dc.onopen = () => {
        if (pc !== this.manualPC || this.mode === 'idle') {
          pc.close()
          return
        }
        this.manualPC = null
        this.manualOffer = ''
        this.manualAnswer = ''
        const c = this.channel(
          (text) => dc.send(text),
          () => {
            dc.close()
            pc.close()
          },
          () => dc.bufferedAmount,
        )
        dc.onmessage = (e) => this.receive(c, e.data)
        dc.onclose = () => this.drop(c)
        dc.onerror = () => this.drop(c)
        this.setStatus('Direct connection ready. Waiting for approval.')
        if (this.mode === 'join') this.hello(c)
        else this.render()
      }
    }
    pc.onconnectionstatechange = () => {
      if (pc === this.manualPC && pc.connectionState === 'failed')
        this.setStatus('Direct pairing failed. Use a new offer on shared Wi-Fi without client isolation.', true)
    }
    if (!offer) {
      attach(pc.createDataChannel('tv' + wire, { ordered: true }))
      await pc.setLocalDescription(await pc.createOffer())
    } else {
      pc.ondatachannel = (e) => attach(e.channel)
      await pc.setRemoteDescription(offer)
      await pc.setLocalDescription(await pc.createAnswer())
    }
    await iceReady(pc)
    if (pc !== this.manualPC) return ''
    const desc = pc.localDescription
    if (!desc?.sdp.includes('a=candidate:'))
      throw Error('No local connection address was available. Check local network permissions, then retry.')
    return pack(desc)
  }
  async makeOffer() {
    if (this.gathering) return
    this.gathering = true
    this.manualOffer = ''
    this.setStatus('Preparing a direct offer…')
    this.render()
    try {
      this.manualOffer = await this.rtcSetup()
      if (this.mode === 'host') this.setStatus('On the guest, choose Offline pairing and scan this offer.')
    } catch (e) {
      if (this.mode === 'host') this.setStatus(e.message, true)
    } finally {
      this.gathering = false
      if (this.mode === 'host') this.render()
    }
  }
  async answer(text) {
    try {
      this.setStatus('Preparing your answer…')
      this.manualAnswer = await this.rtcSetup(unpack(text, 'offer'))
      if (this.mode === 'join') {
        this.setStatus('The host needs to scan this answer.')
        this.render()
      }
    } catch (e) {
      if (this.mode === 'join') this.terminal(e.message)
    }
  }
  async acceptAnswer() {
    const pc = this.manualPC
    if (!pc) return
    try {
      await pc.setRemoteDescription(unpack(this.el('answer').value, 'answer'))
      this.setStatus('Answer accepted. Waiting for a direct connection…')
      this.manualOffer = ''
      this.render()
    } catch {
      this.setStatus('This answer could not be applied. Check the pairing text or create a new offer.', true)
    }
  }
  channel(send, close, amount = () => 0) {
    const c = { send, close, amount, uid: rand(), last: Date.now(), created: Date.now(), queue: [], bytes: 0 }
    this.channels.add(c)
    return c
  }
  ctrl(c, obj) {
    if (!this.channels.has(c)) return false
    try {
      c.send(JSON.stringify(obj))
      return true
    } catch {
      this.drop(c)
      return false
    }
  }
  hello(c) {
    if (!this.ctrl(c, { t: 'hello', v: protocol, name: this.guest.name, role: this.guest.role, resume: this.token }))
      return
    this.setStatus('Request sent. Waiting for the host to approve.')
  }
  receive(c, text) {
    if (!this.channels.has(c) || typeof text !== 'string' || text.length > 32768) return
    let m
    try {
      m = JSON.parse(text)
    } catch {
      return
    }
    if (!m || typeof m !== 'object') return
    c.last = Date.now()
    if (m.t === 'beat') return
    if (m.t === 'bye') {
      if (this.mode === 'join')
        this.terminal(clean(m.why) || 'The host ended this session.', m.revoked === true, m.retain !== false)
      else {
        if (c.token) this.resumes.delete(c.token)
        this.drop(c)
      }
      return
    }
    if (!c.seat) {
      if (this.mode === 'host') {
        if (m.t !== 'hello' || this.pending.has(c)) return
        if (m.v !== protocol) return this.reject(c, 'Incompatible app. Please update.')
        const prev = typeof m.resume === 'string' && this.resumes.get(m.resume)
        if (prev && prev.until > Date.now()) {
          // The fresh channel may arrive before the interrupted one has timed out.
          const suspended = [...this.channels].find((other) => other !== c && other.token === m.resume)
          if (suspended) this.drop(suspended)
          this.resumes.delete(m.resume)
          this.admit(c, prev.seat)
          return
        }
        // A revoked or expired seat must leave its previous projection.
        // A subsequent invitation starts with a new admission request.
        if (m.resume) return this.reject(c, 'Your access has expired.')
        if (!this.openInvites) return this.reject(c, 'Invitations paused by the host.')
        const role = typeof m.role === 'string' && Object.hasOwn(roleLabel, m.role) ? m.role : 'player'
        c.request = { name: clean(m.name) || roleLabel[role], role }
        this.pending.add(c)
        if (this.ctrl(c, { t: 'waiting' })) {
          if (!this.root.open) this.open('host')
          else this.refreshRoster()
          this.root.scrollTop = 0
          this.setStatus('New request. Review access before admitting.')
        }
      } else if (this.mode === 'join') {
        if (m.t === 'knock' && this.method === 'browser' && !c.waiting) {
          this.hello(c)
          return
        }
        if (m.t === 'waiting') {
          c.waiting = true
          this.setStatus('Request received. Waiting for the DM.')
          return
        }
        if (
          m.t === 'ok' &&
          m.v === protocol &&
          m.seat &&
          typeof m.seat.role === 'string' &&
          Object.hasOwn(roleLabel, m.seat.role) &&
          typeof m.seat.id === 'string' &&
          typeof m.token === 'string'
        ) {
          this.attempt = 0
          this.token = m.token
          this.me = c.seat = m.seat
          this.connected = true
          this.setStatus('Connected as ' + roleLabel[this.me.role] + '.')
          this.dismiss()
          this.event('onReady', this.me)
        }
      }
      return
    }
    if (m.t !== 'data' || typeof m.s !== 'string' || m.s.length > slice) return
    if (m.i === 0) c.partial = { seq: m.n, next: 0, size: 0, chunks: [] }
    const partial = c.partial
    if (!partial || m.i !== partial.next || m.n !== partial.seq || partial.next > Math.ceil(max / slice)) {
      this.drop(c)
      return
    }
    partial.size += m.s.length
    if (partial.size > max) {
      this.drop(c)
      return
    }
    partial.chunks.push(m.s)
    partial.next++
    if (m.done) {
      c.partial = null
      let data
      try {
        data = JSON.parse(partial.chunks.join(''))
      } catch {
        return
      }
      this.event('onData', this.mode === 'host' ? c.seat.id : 'host', data)
    }
  }
  admit(c, seat) {
    if (!this.channels.has(c)) return
    this.pending.delete(c)
    c.token = rand(32)
    c.seat = seat
    this.members.set(seat.id, seat)
    this.resumes.set(c.token, { seat, until: Infinity })
    if (!this.ctrl(c, { t: 'ok', v: protocol, seat, token: c.token })) return
    this.setStatus(seat.name + ' joined the session.')
    this.refreshRoster()
    this.event('onJoin', seat)
  }
  reject(c, reason) {
    if (c.token) this.resumes.delete(c.token)
    this.ctrl(c, { t: 'bye', why: reason, revoked: true })
    this.drop(c, reason, true)
  }
  kick(id) {
    for (const [k, r] of this.resumes) if (r.seat.id === id) this.resumes.delete(k)
    const c = [...this.channels].find((c) => c.seat?.id === id)
    if (c) this.reject(c, 'The host removed your seat.')
  }
  send(id, data) {
    const c = [...this.channels].find((ch) => ch.seat && (this.mode === 'join' ? id === 'host' : ch.seat.id === id))
    if (!c || !this.connected) return false
    let s
    try {
      s = JSON.stringify(data)
    } catch {
      return false
    }
    if (!s || s.length > max) return false
    if (c.bytes + s.length > max * 2) {
      this.drop(c, 'Connection overloaded.')
      return false
    }
    c.queue.push({ s, index: 0, seq: rand(10) })
    c.bytes += s.length
    this.flush(c)
    return true
  }
  flush(c) {
    if (c.pumping || !this.channels.has(c)) return
    c.pumping = true
    const pump = () => {
      if (!this.channels.has(c)) return
      let count = 0
      while (c.queue.length && c.amount() < 196608 && count++ < 14) {
        const job = c.queue[0],
          i = job.index++,
          s = job.s.slice(i * slice, (i + 1) * slice),
          done = (i + 1) * slice >= job.s.length
        if (!this.ctrl(c, { t: 'data', i, n: job.seq, s, done })) return
        if (done) {
          c.queue.shift()
          c.bytes -= job.s.length
        }
      }
      if (c.queue.length) this.delay(pump, c.amount() >= 196608 ? 18 : 1)
      else c.pumping = false
    }
    pump()
  }
  tick() {
    const now = Date.now()
    if (this.mode === 'idle') return
    for (const [k, r] of this.resumes) if (r.until < now) this.resumes.delete(k)
    for (const c of [...this.channels]) {
      if (now - c.last > 20500) this.drop(c, 'The host stopped responding.')
      else if (!c.seat && now - c.created > 180000) {
        if (this.mode === 'host') this.reject(c, 'Invitation timed out.')
        else this.drop(c, 'Invitation timed out.')
      } else if (c.request || c.waiting || c.seat) this.ctrl(c, { t: 'beat' })
    }
  }
  drop(c, why = 'Connection interrupted.', drain = false) {
    if (!this.channels.delete(c)) return
    this.pending.delete(c)
    try {
      if (drain) setTimeout(() => c.close(), 240)
      else c.close()
    } catch {}
    if (this.mode === 'host') {
      if (c.seat) {
        this.members.delete(c.seat.id)
        const previous = this.resumes.get(c.token)
        if (previous) previous.until = Date.now() + 120000
        this.event('onLeave', c.seat.id)
      }
      this.refreshRoster()
      this.event('onStatus')
    } else if (this.mode === 'join') this.retry(why)
  }
  retry(reason) {
    if (this.retrying || this.mode !== 'join') return
    if (!this.me || this.attempt >= 6 || this.method === 'manual') {
      this.terminal(reason)
      return
    }
    this.retrying = true
    this.connected = false
    this.attempt++
    const peer = this.peer
    this.peer = null
    for (const c of this.channels) {
      this.channels.delete(c)
      try {
        c.close()
      } catch {}
    }
    peer?.destroy()
    this.setStatus('Connection lost. Retrying ' + this.attempt + ' of 6…', true)
    this.delay(
      () => {
        this.retrying = false
        if (this.mode === 'join' && !this.connected)
          try {
            this.connect()
          } catch (e) {
            this.terminal(e.message)
          }
      },
      Math.min(900 * this.attempt, 5500),
    )
  }
  terminal(reason, revoked = false, retain = true) {
    const view = this.view
    const showStage = !!this.me && this.events.stageOnClose
    this.close(reason, false, revoked, retain)
    this.setStatus(reason, true)
    if (!showStage) this.open(view)
  }
  close(reason = 'Session ended.', notify = true, revoked = false, retain = true) {
    const old = this.mode,
      seat = this.me
    this.mode = 'idle'
    this.connected = false
    this.retrying = false
    const peer = this.peer
    this.peer = null
    for (const timer of this.timers) clearTimeout(timer)
    this.timers.clear()
    this.dismiss()
    this.lobby?.close()
    this.lobby = null
    this.manualPC?.close()
    this.manualPC = null
    this.manualAnswer = ''
    this.manualOffer = ''
    this.gathering = false
    for (const c of this.channels) {
      if (notify)
        try {
          // If a queued projection has not finished (e.g. a blackout or
          // unassignment), the last displayed one may no longer be allowed.
          c.send(JSON.stringify({ t: 'bye', why: reason, retain: !c.queue.length }))
        } catch {}
      setTimeout(() => {
        try {
          c.close()
        } catch {}
      }, 250)
    }
    this.channels.clear()
    this.resumes.clear()
    this.members.clear()
    this.pending.clear()
    if (peer) setTimeout(() => peer.destroy(), 350)
    this.code = ''
    this.status = ''
    this.token = ''
    this.me = null
    if (old !== 'idle') this.event('onClose', reason, { mode: old, seat, voluntary: notify, revoked, retain })
    this.event('onStatus')
  }
}
