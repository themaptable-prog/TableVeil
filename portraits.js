// TableVeil • local miniature gallery and waiting room.
// Only the selected appearance crosses the boundary to onpick. Dioramas stay here.
import * as T from './vendor/three.js'
import { OrbitControls } from './vendor/orbit.js'
import { choices, model } from './models.js'

const key = 'tableveil.heroes.1:' + new URL('.', import.meta.url).pathname
const h = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ')
const fields = {
  heightScale: ['Height', 0.7, 1.4],
  widthScale: ['Width', 0.7, 1.4],
  headScale: ['Head size', 0.8, 1.25],
  eyeSpacing: ['Eye spacing', 0.75, 1.3],
  noseScale: ['Nose', 0.6, 1.5],
  mouthScale: ['Mouth', 0.7, 1.3],
  browTilt: ['Brow tilt', -1, 1, 0],
  hairLength: ['Hair length', 0.3, 1.5],
}
const pigments = { color: '#337b75', accent: '#f7c769', hair: '#603b2d', skin: '#dca173', eyeColor: '#34433f' }
const tint = (v, f) => (/^#[0-9a-f]{6}$/i.test(v) ? v : f)
const clamp = (v, a, b, d = 0) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d)
const stages = {
  Glen: [
    '#70a76d',
    '#163e3a',
    ['pine', -1.07, -0.74, 0.87],
    ['pine-5', -1.42, -0.48, 0.56],
    ['oak', 1.23, -0.97, 0.78],
    ['rock', 1.31, 0.31, 0.55],
    ['bush', -0.99, 0.53, 0.61],
    ['flower', 0.85, 0.68, 0.54],
    ['fern', -0.75, -0.86, 0.68],
  ],
  'Night camp': [
    '#817052',
    '#21283b',
    ['tent', -0.9, -0.92, 0.67],
    ['spruce', 1.08, -0.96, 0.9],
    ['pine', 1.56, -0.36, 0.43],
    ['log', -1.1, 0.4, 0.64],
    ['firepit', 1.05, 0.51, 0.66],
    ['rock', 1.38, 0.4, 0.33],
  ],
  Observatory: [
    '#727693',
    '#342c50',
    ['portal', 0, -1.3, 0.9],
    ['crystal-2', -1.1, -0.39, 1.1],
    ['crystal-1', 1.11, -0.31, 1.25],
    ['obelisk-3', -0.99, 0.56, 0.45],
    ['obelisk-3', 0.99, 0.56, 0.45],
  ],
  Courtyard: [
    '#b9a07c',
    '#584839',
    ['arch', 0, -1.31, 1.26],
    ['streetlight', -1.16, -0.23, 1],
    ['bench', 1.09, -0.52, 0.68],
    ['barrel', 0.99, 0.46, 0.61],
    ['planter', -0.93, 0.47, 0.6],
  ],
  'Winter pass': [
    '#e3eff6',
    '#254963',
    ['spruce-3', -1.13, -0.56, 0.99],
    ['spire', 1.18, -0.92, 0.97],
    ['pine', 0.93, -0.8, 0.73],
    ['boulder', 1.13, 0.44, 0.45],
    ['rock', -0.86, 0.71, 0.38],
  ],
  'Plain plinth': ['#698477', '#193832'],
}
const css = `
*{box-sizing:border-box}
dialog{border:1px solid #476b60;border-radius:22px;outline:none;background:#123632;color:#fff8e9;padding:0;width:min(1000px,97vw);height:min(800px,93dvh);max-width:none;max-height:none;overflow:hidden;box-shadow:0 24px 130px #031712aa;color-scheme:dark;font:15px/1.35 system-ui,sans-serif;overscroll-behavior:contain}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:#041916bd;backdrop-filter:blur(7px)}
header,footer,.row,.viewtools,.tabs{display:flex;align-items:center;gap:7px}
header{background:#10312e;justify-content:space-between;padding:8px 16px;flex-shrink:0}
h2{font:normal 26px Georgia,serif;letter-spacing:-.6px;margin:0}
small{color:#acd7c5;display:block;font-size:12px}
button,input,select{font:inherit;min-width:0;max-width:100%;color:inherit;min-height:45px;border:1px solid #ffffff35;background:#1c4640;border-radius:10px;padding:7px 10px;touch-action:manipulation}
button{font-size:14px;font-weight:600;cursor:pointer}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ffcb76;outline-offset:1px}
button:hover{background:#295851}
button:disabled{opacity:.55}
button[aria-pressed=true],.gold,.gold:hover{background:#ffce85;color:#142f2b}
main{display:grid;min-height:0;flex:1;grid-template-columns:minmax(0,1fr) minmax(352px,43%)}
.stage{min-height:0;min-width:0;position:relative;background:radial-gradient(ellipse at 50% 42%,#48856777,#071d1f88);overflow:hidden}
canvas{display:block;width:100%;height:100%;touch-action:none}
.viewtools{position:absolute;bottom:12px;left:10px;right:10px;justify-content:center;gap:5px;pointer-events:none}
.viewtools button{pointer-events:auto;min-width:45px;background:#0b2626dc;border-color:#bbefce44;border-radius:50px;backdrop-filter:blur(5px)}
.viewtools button[aria-pressed=true]{background:#ffce85}
aside{background:#123632;display:flex;flex-direction:column;min-height:0;min-width:0}
.tabs{flex:none;gap:2px;border-bottom:1px solid #ffffff21;padding:6px 5px}
.tabs button{flex:1;padding:5px 0;font-size:13px;background:none;border:0;color:#bdd9cb;border-radius:6px}
.tabs button[aria-pressed=true]{color:#ffd38e;background:#28504a}
.panel{overflow:auto;overscroll-behavior:contain;flex:1;padding:16px 15px 25px;scrollbar-width:thin;scrollbar-color:#598974 transparent}
.row>*{flex:1;min-width:0}
.row:has([data-act=add], [data-act=remove]){align-items:end}
.row>[data-act=add],.row>[data-act=remove]{flex:0 0 100px}
.row:has([data-key=preset])>label:first-child{flex:2.6}
.row+.row,.row+p,.row+.hint,.hint+.row{margin-top:10px}
label{display:block;min-width:0;color:#bad9ca;font-size:12px;line-height:1.6}
label select,label input,.row>select,.row>input{display:block;color:#fff8ed;font-size:16px;font-weight:400;width:100%;padding-inline:9px}
select option{background:#153a36}
input[type=color]{padding:3px}
input[type=range]{padding:0;margin:0;accent-color:#ffce85}
output{float:right;color:#ffce85}
h3{font-size:13px;color:#ffcf8a;margin:16px 0 8px}
.hint{font-size:13px;color:#b8d8ca;margin-top:10px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
footer{padding:10px 14px max(10px,env(safe-area-inset-bottom));flex:none;border-top:1px solid #ffffff29;justify-content:flex-end}
footer button{padding:7px 15px}
footer span{flex:1;color:#b1d8c8;font-size:13px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#close{border:0;font-size:24px;min-width:46px;padding:0}
#flash{position:absolute;top:8px;left:50%;transform:translateX(-50%);background:#092725e8;color:#ffe2a6;font-size:13px;width:max-content;max-width:92%;padding:10px 14px;text-align:center;border-radius:17px;z-index:2;pointer-events:none}
#flash:empty{display:none}
.saved{display:flex;gap:8px;align-items:center;justify-content:space-between;border-top:1px solid #ffffff22;padding:11px 0}
.saved b{border-left:5px solid var(--hero);padding-left:10px;max-width:100%;overflow-wrap:anywhere;display:block}
.saved b small{font-weight:400}
.danger{color:#ffc2b7}
@media(max-width:710px) and (orientation:portrait),(max-width:530px){
dialog{width:100vw;height:100dvh;border:0;border-radius:0}
main{display:grid;grid-template-columns:1fr;grid-template-rows:min(35dvh,345px) 1fr}
header{padding:3px 11px}
h2{font-size:22px}
.tabs{padding:3px}
.tabs button{font-size:12px}
.panel{padding:9px 12px 20px}
.viewtools{left:auto;right:5px;top:0;bottom:0;flex-direction:column;gap:3px}
.viewtools button{min-width:43px;padding:0 3px;font-size:12px;min-height:40px}
footer{padding:7px 8px max(7px,env(safe-area-inset-bottom));gap:6px}
footer button{padding:6px 10px;font-size:13px}
footer span{font-size:12px}
}
@media(max-height:520px){dialog{width:100vw;height:100dvh;border:0;border-radius:0}header{padding:2px 8px}h2{font-size:20px}header small{display:none}main{grid-template-columns:minmax(0,1fr) minmax(298px,48%)}footer{padding:4px 9px}.viewtools{bottom:4px;gap:2px}.viewtools button{padding:3px;font-size:12px;min-width:36px}}
@media(max-height:520px) and (max-width:530px){main{grid-template-columns:1fr;grid-template-rows:28dvh 1fr}.viewtools{flex-direction:row}.viewtools button{min-height:38px}}
`
let end
export function closePortrait() {
  end?.()
}
export function openPortrait(
  registry,
  { initial, button = 'Choose hero', onpick = () => {}, waiting = false, saveOnPick = false } = {},
) {
  closePortrait()
  const defs = registry.list(),
    get = (id) => registry.get(id)
  const host = document.createElement('div')
  host.id = 'tv-portraits'
  document.body.append(host)
  const root = host.attachShadow({ mode: 'open' }),
    $ = (id) => root.getElementById(id)
  root.innerHTML = `<style>${css}</style><dialog aria-label="Character creator">
 <header><div><h2>${waiting ? 'Waiting room' : 'Character creator'}</h2><small>${waiting ? 'Pose your miniature while the DM prepares the table.' : 'TableVeil · Local character gallery'}</small></div><button id="close" aria-label="Close">×</button></header>
 <main><div class="stage" id="stage"><canvas aria-label="Orbit with one finger. Pinch to zoom."></canvas>
 <div class="viewtools"><button id="spin" aria-pressed="false">Spin</button><button id="minus" aria-label="Zoom out">−</button><button id="plus" aria-label="Zoom in">+</button><button id="frame">Frame</button></div>
 <div role="status" id="flash"></div></div>
 <aside><div id="tabs" class="tabs"></div><div id="panel" class="panel"></div></aside></main>
 <footer><span id="who"></span><button id="save">Save</button><button id="choose" class="gold">${h(button)}</button></footer></dialog>`
  const dialog = root.querySelector('dialog'),
    stage = $('stage'),
    canvas = root.querySelector('canvas')
  dialog.showModal()
  let tab = 'Hero',
    selection = 0,
    id = '',
    dirty = false,
    pendingDelete = '',
    flashTimer,
    renderId,
    ended = false,
    library = [],
    a,
    s
  function notify(text, ms = 3000) {
    clearTimeout(flashTimer)
    $('flash').textContent = text
    flashTimer = setTimeout(() => ($('flash').textContent = ''), ms)
  }
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(v)) library = v.filter((o) => o?.a?.name && o.id)
  } catch {}
  function sanitize(v = {}) {
    const src = get(v.asset)?.kind === 'hero' ? get(v.asset) : get('hero')
    const data = { ...src, ...v }
    const out = { asset: src.id, name: String(data.name || src.name).slice(0, 32) }
    for (const k of ['pose', 'head', 'body', 'arms', 'legs', 'face'])
      out[k] = choices[k].includes(data[k]) ? data[k] : choices[k][0]
    for (const [k, [, min, max, d = 1]] of Object.entries(fields)) out[k] = clamp(data[k], min, max, d)
    for (const [k, c] of Object.entries(pigments)) out[k] = tint(data[k], c)
    for (const k of ['weapon', 'armour'])
      out[k] =
        get(data[k])?.kind === k || (k === 'weapon' && ['torch', 'lantern'].includes(get(data[k])?.shape))
          ? data[k]
          : 'none'
    return out
  }
  function setScene(name = 'Glen') {
    const [ground, sky, ...items] = stages[name]
    s = { name, ground, sky, items: items.map(([asset, x, z, scale]) => ({ asset, x, z, scale, r: 0 })) }
    selection = 0
  }
  function load(entry) {
    id = entry?.id || ''
    a = sanitize(entry?.a || {})
    setScene()
    if (entry?.s && Object.hasOwn(stages, entry.s.name) && Array.isArray(entry.s.items)) {
      s.ground = tint(entry.s.ground, s.ground)
      s.sky = tint(entry.s.sky, s.sky)
      s.name = entry.s.name
      s.items = entry.s.items
        .filter((o) => ['prop', 'light'].includes(get(o?.asset)?.kind))
        .slice(0, 12)
        .map((o) => ({
          asset: o.asset,
          x: clamp(o.x, -1.7, 1.7),
          z: clamp(o.z, -1.7, 1.7),
          r: clamp(o.r, -180, 180),
          scale: clamp(o.scale, 0.1, 1.75, 1),
        }))
    }
    dirty = false
  }
  load(initial ? { a: initial } : library[0])
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.015, 60)
  let renderer, controls, actor, observer
  try {
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1))
  } catch {
    notify('3D preview requires WebGL 2. Editing and saving still work.', 12000)
  }
  const set = new T.Group()
  scene.add(set)
  scene.add(new T.HemisphereLight(0xffffed, 0xffd3be, 1.85))
  const sun = new T.DirectionalLight(0xffe4bd, 2.1)
  sun.position.set(3, 4, 4)
  scene.add(sun)
  const rim = new T.DirectionalLight(0xb8f8ee, 1.65)
  rim.position.set(-2, 3, -4)
  scene.add(rim)
  function dispose(obj) {
    if (!obj) return
    obj.traverse((o) => {
      o.geometry?.dispose()
      for (const m of [o.material].flat()) m?.dispose()
    })
    obj.removeFromParent()
  }
  function draw() {
    if (!renderer || ended || renderId) return
    renderId = requestAnimationFrame(() => {
      renderId = 0
      if (ended) return
      controls.update()
      renderer.render(scene, camera)
      if (controls.autoRotate) draw()
    })
  }
  function frame(mode = 'all') {
    if (!controls || !actor) return
    const bounds = new T.Box3().setFromObject(actor),
      size = bounds.getSize(new T.Vector3()),
      high = Math.max(1.1, size.y),
      close = mode === 'face'
    const scale = a.heightScale * (a.body === 'stout' ? 0.908 : 1)
    const dist = close
      ? 1.36 * a.headScale * Math.max(1, scale, a.widthScale / camera.aspect)
      : Math.max(high * 2.35, (size.x * 2.2) / camera.aspect, 3.65)
    controls.target.set(0, close ? 0.99 * scale : Math.max(0.5, high * 0.47), close ? 0.09 : 0)
    camera.position
      .copy(controls.target)
      .add(new T.Vector3(close ? 0.13 : 0.34, close ? 0.05 : 0.24, 1).normalize().multiplyScalar(dist))
    controls.update()
    draw()
  }
  if (renderer) {
    controls = new OrbitControls(camera, canvas)
    controls.minDistance = 0.65
    controls.maxDistance = 13
    controls.maxPolarAngle = 1.56
    controls.enablePan = false
    controls.autoRotateSpeed = 1.3
    controls.addEventListener('change', draw)
    const size = () => {
      const w = stage.clientWidth,
        hh = stage.clientHeight
      if (!w || !hh) return
      renderer.setSize(w, hh, false)
      camera.aspect = w / hh
      camera.updateProjectionMatrix()
      draw()
    }
    observer = new ResizeObserver(size)
    observer.observe(stage)
    size()
  }
  function redrawHero() {
    dispose(actor)
    actor = model(get(a.asset), tab === 'Face' ? { ...a, pose: 'stand', weapon: 'none' } : a, get)
    scene.add(actor)
    draw()
  }
  function scenery() {
    stage.style.background = 'radial-gradient(ellipse at 49% 43%, ' + s.sky + ' 3%,#0a2224 105%)'
    ;[...set.children].forEach(dispose)
    for (const [col, rad, y, height] of [
      [0x1d3937, 1.92, -0.245, 0.22],
      [0xc59e58, 1.95, -0.151, 0.025],
      [s.ground, 1.94, -0.072, 0.142],
    ]) {
      const mesh = new T.Mesh(
        new T.CylinderGeometry(rad, rad * 0.977, height, 16),
        new T.MeshStandardMaterial({ color: col, flatShading: true }),
      )
      mesh.position.y = y
      set.add(mesh)
    }
    function contact(x, z, r) {
      const mesh = new T.Mesh(
        new T.CircleGeometry(r, 12),
        new T.MeshBasicMaterial({ color: 0x1b2119, transparent: true, opacity: 0.23, depthWrite: false }),
      )
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(x, 0.009, z)
      mesh.scale.y = 0.69
      set.add(mesh)
    }
    contact(0, 0, 0.44)
    for (const [i, o] of s.items.entries()) {
      const d = get(o.asset)
      if (!d) continue
      const item = model(d, {}, get)
      item.position.set(o.x, 0, o.z)
      item.rotation.y = (o.r * Math.PI) / 180
      item.scale.setScalar(o.scale)
      set.add(item)
      contact(o.x, o.z, 0.41 * o.scale)
      if (tab === 'Scene' && selection === i) {
        const ring = new T.Mesh(new T.RingGeometry(0.39, 0.43, 24), new T.MeshBasicMaterial({ color: 0xffce85 }))
        ring.rotation.x = -Math.PI / 2
        ring.position.set(o.x, 0.022, o.z)
        set.add(ring)
      }
    }
    draw()
  }
  function close() {
    if (ended) return
    ended = true
    end = null
    clearTimeout(flashTimer)
    cancelAnimationFrame(renderId)
    observer?.disconnect()
    controls?.dispose()
    dispose(scene)
    renderer?.dispose()
    renderer?.forceContextLoss()
    dialog.close()
    host.remove()
  }
  end = close
  dialog.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  $('close').onclick = close
  $('frame').onclick = () => frame(tab === 'Face' ? 'face' : 'all')
  $('spin').onclick = () => {
    if (!controls) return
    controls.autoRotate = !controls.autoRotate
    $('spin').setAttribute('aria-pressed', controls.autoRotate)
    draw()
  }
  for (const [k, f] of [
    ['plus', 0.74],
    ['minus', 1.35],
  ])
    $(k).onclick = () => {
      if (controls) {
        camera.position.sub(controls.target).multiplyScalar(f).add(controls.target)
        controls.update()
        draw()
      }
    }
  function options(values, pick) {
    return values
      .map((o) => {
        const value = typeof o === 'string' ? o : o.id,
          name = typeof o === 'string' ? cap(o) : o.name
        return (
          '<option value="' +
          h(value) +
          '" ' +
          (String(pick) === String(value) ? 'selected' : '') +
          '>' +
          h(name) +
          '</option>'
        )
      })
      .join('')
  }
  const row = (...parts) => '<div class="row">' + parts.join('') + '</div>'
  const combo = (name, k, v = choices[k], chosen = a[k]) =>
    '<label>' + name + '<select data-key="' + k + '">' + options(v, chosen) + '</select></label>'
  const paint = (name, k, v = a[k]) =>
    '<label>' + name + '<input type="color" data-key="' + k + '" value="' + h(v) + '"></label>'
  const scale = (k, [name, min, max] = fields[k], v = a[k], step = 0.025) =>
    '<label>' +
    name +
    '<output>' +
    Number(v.toFixed(3)) +
    '</output><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" data-key="' +
    k +
    '" value="' +
    v +
    '"></label>'
  function syncName() {
    $('who').textContent = (a.name.trim() || 'New hero') + (dirty ? ' •' : '')
  }
  function modify() {
    dirty = true
    syncName()
  }
  function store(entries) {
    try {
      localStorage.setItem(key, JSON.stringify(entries))
      library = entries
      return true
    } catch {
      notify('Storage is full or unavailable. Your edits still work for this session.')
      return false
    }
  }
  function commit(fork = false) {
    a.name = a.name.trim() || get(a.asset).name
    const newID = !fork && id ? id : crypto.randomUUID?.() || 'hero-' + Date.now()
    const entry = { id: newID, a: structuredClone(a), s: structuredClone(s) }
    if (!store([entry, ...library.filter((o) => o.id !== newID)])) return
    id = newID
    dirty = false
    syncName()
    notify('Saved ' + a.name + ' and the scene on this device.')
    if (tab === 'Saved') render()
  }
  $('save').onclick = () => commit()
  $('choose').onclick = () => {
    if (saveOnPick) {
      commit()
      if (dirty || !id) return
    }
    const pick = sanitize({ ...a, name: a.name.trim() || get(a.asset).name })
    close()
    onpick(pick)
  }
  function render() {
    syncName()
    $('tabs').innerHTML = ['Hero', 'Body', 'Face', 'Gear', 'Scene', 'Saved']
      .map((k) => '<button data-tab="' + k + '" aria-pressed="' + (k === tab) + '">' + k + '</button>')
      .join('')
    const heroDefs = defs.filter((d) => d.kind === 'hero')
    let pane = ''
    if (tab === 'Hero') {
      pane = row(
        '<label>Name<input data-key="name" autocomplete="off" maxlength="32" value="' + h(a.name) + '"></label>',
        combo('Starting style', 'asset', heroDefs),
      )
      pane +=
        '<h3>Pose</h3><div class="grid">' +
        choices.pose
          .map((k) => '<button data-pose="' + k + '" aria-pressed="' + (a.pose === k) + '">' + cap(k) + '</button>')
          .join('') +
        '</div>'
      pane +=
        '<p class="hint">Drag the model to orbit. Pinch or use + and − to zoom. Choosing a starting style resets its outfit and proportions.</p>'
      if (waiting) pane += '<p class="hint">Your scene stays on this device. Only the miniature goes to the DM.</p>'
    }
    if (tab === 'Body') {
      pane =
        row(combo('Build', 'body'), combo('Legs', 'legs')) +
        row(combo('Arms', 'arms'), paint('Skin', 'skin')) +
        row(scale('heightScale'), scale('widthScale')) +
        row(scale('headScale'))
    }
    if (tab === 'Face') {
      pane =
        row(combo('Head', 'head'), combo('Expression', 'face')) +
        row(paint('Hair', 'hair'), paint('Eyes', 'eyeColor'), paint('Skin', 'skin')) +
        row(scale('eyeSpacing'), scale('noseScale')) +
        row(scale('mouthScale'), scale('browTilt')) +
        row(scale('hairLength'))
    }
    if (tab === 'Gear') {
      const wep = defs.filter((d) => d.kind === 'weapon' || ['torch', 'lantern'].includes(d.shape))
      pane =
        row(combo('Weapon or light', 'weapon', ['none', ...wep])) +
        row(combo('Armour', 'armour', ['none', ...defs.filter((d) => d.kind === 'armour')])) +
        row(paint('Clothing', 'color'), paint('Trim', 'accent')) +
        '<p class="hint">Choose None for armour to see the whole outfit.</p>'
    }
    if (tab === 'Scene') {
      const item = s.items[selection]
      pane = row(
        combo('Scenery preset', 'preset', Object.keys(stages), s.name),
        paint('Ground', 'ground', s.ground),
        paint('Sky', 'sky', s.sky),
      )
      if (item) {
        const objects = s.items.map((o, i) => ({ id: i, name: i + 1 + '. ' + get(o.asset)?.name }))
        pane += row(
          combo('Selected prop', 'selected', objects, selection),
          '<button data-act="remove" class="danger">Remove</button>',
        )
        pane +=
          row(
            scale('x', ['Left / right', -1.7, 1.7], item.x, 0.05),
            scale('z', ['Back / front', -1.7, 1.7], item.z, 0.05),
          ) + row(scale('r', ['Turn °', -180, 180], item.r, 5), scale('scale', ['Size', 0.1, 1.75], item.scale, 0.05))
      }
      const available = defs.filter((d) => ['light', 'prop'].includes(d.kind) && (!d.variant || d.variant === 0))
      pane += row(
        combo('New prop', 'newprop', available, 'rock'),
        '<button data-act="add" ' + (s.items.length >= 12 ? 'disabled' : '') + '>Add prop</button>',
      )
      pane +=
        '<p class="hint">' +
        s.items.length +
        ' of 12 props. A preset replaces the current scenery. Save the miniature to keep its stage.</p>'
    }
    if (tab === 'Saved') {
      pane = row('<button data-act="new">New hero</button>', '<button data-act="duplicate">Save as copy</button>')
      pane += '<p class="hint">Saved on this device. Save your edits before switching characters.</p>'
      pane += library
        .map(
          (item, i) =>
            '<div class="saved"><b style="--hero:' +
            tint(item.a.color, '#ffcb83') +
            '">' +
            h(item.a.name) +
            '<small>' +
            h(get(item.a.asset)?.name || 'Hero') +
            ' · ' +
            h(item.s?.name || 'Glen') +
            '</small></b><button data-load="' +
            i +
            '">Use</button><button class="danger" data-delete="' +
            i +
            '">' +
            (item.id === pendingDelete ? 'Confirm' : 'Delete') +
            '</button></div>',
        )
        .join('')
      if (!library.length) pane += '<p>Save a miniature to begin your gallery.</p>'
    }
    $('panel').innerHTML = pane
  }
  function switchTo(next) {
    const changedFace = (tab === 'Face') !== (next === 'Face')
    tab = next
    pendingDelete = ''
    render()
    $('panel').scrollTop = 0
    set.visible = next !== 'Face'
    if (changedFace) redrawHero()
    scenery()
    frame(next === 'Face' ? 'face' : 'all')
    if (next === 'Scene' && controls) {
      camera.position.copy(controls.target).add(new T.Vector3(1.3, 2.4, 6.35))
      controls.update()
      draw()
    }
  }
  $('tabs').onclick = (e) => {
    if (e.target.dataset.tab) switchTo(e.target.dataset.tab)
  }
  $('panel').onclick = (e) => {
    const t = e.target.dataset
    if (t.pose) {
      a.pose = t.pose
      modify()
      for (const b of $('panel').querySelectorAll('[data-pose]')) b.setAttribute('aria-pressed', b === e.target)
      redrawHero()
      frame()
    } else if (t.act === 'new' || t.load != null) {
      load(t.act === 'new' ? null : library[+t.load])
      redrawHero()
      switchTo('Hero')
    } else if (t.act === 'duplicate') {
      commit(true)
    } else if (t.delete != null) {
      const item = library[+t.delete]
      if (item.id === pendingDelete) {
        if (store(library.filter((o) => o !== item))) {
          if (item.id === id) id = ''
          notify('Removed from the gallery.')
          pendingDelete = ''
        }
      } else pendingDelete = item.id
      render()
    } else if (t.act === 'add' || t.act === 'remove') {
      if (t.act === 'remove') {
        s.items.splice(selection, 1)
        selection = Math.max(0, selection - 1)
      } else if (s.items.length < 12) {
        const asset = $('panel').querySelector('[data-key="newprop"]').value
        s.items.push({ asset, x: 0.85, z: 0.42, scale: 0.62, r: 0 })
        selection = s.items.length - 1
      }
      modify()
      render()
      scenery()
    }
  }
  $('panel').oninput = (e) => {
    const input = e.target,
      k = input.dataset.key
    if (!k || k === 'newprop') return
    const val = input.type === 'range' ? +input.value : input.value
    if (input.type === 'range') input.previousElementSibling.textContent = val
    if (k === 'selected') {
      selection = +val
      render()
      scenery()
      return
    }
    modify()
    if (k === 'name') {
      a.name = val
      syncName()
      return
    }
    if (k === 'asset') {
      a = sanitize({ asset: val, name: a.name === get(a.asset).name ? get(val).name : a.name })
      render()
      redrawHero()
      frame()
      return
    }
    if (tab === 'Scene') {
      if (k === 'preset') {
        setScene(val)
        render()
      } else if (k === 'sky' || k === 'ground') s[k] = val
      else if (s.items[selection]) s.items[selection][k] = val
      scenery()
      return
    }
    a[k] = val
    redrawHero()
  }
  render()
  redrawHero()
  scenery()
  frame()
}
