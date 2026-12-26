import { icon } from './icons.js'
import { VERSION } from './pwa.js'

// Scenic artwork for the landing screen. No world or DM data is drawn here.
let landscape
function artwork() {
  if (landscape) return landscape
  let s = 13,
    r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
  const fir = (x, y, h, c) =>
    `<use href="#fir" transform="translate(${Math.round(x)} ${Math.round(y)}) scale(${(h / 100).toFixed(2)})" fill="${c}"/>`
  const ridge = (x, y, count, spacing, height, c) =>
    repeat(count, (i) => fir(x + spacing * i, y(i) + r() * 12, height * (0.4 + 0.8 * r()), c))
  const tower = (x, y, w, h, roof, flag = false) => `<g transform="translate(${x} ${y})">
 <path fill="#c4825b" d="M0 0v-${h}h${w}V0Z"/><path fill="#734e49" d="M${w * 0.43} 0v-${h}H${w}V0Z"/>
 <path fill="#fcca86" d="M0 0v-${h}h4V0Z"/>
 <path fill="#553f47" d="M-5 -${h}h${w + 10}l-6 9H0Z"/>
 <path fill="#233e46" d="M-6 -${h}L${w / 2} -${h + roof} ${w + 6} -${h}Z"/>
 <path fill="#d7744c" d="M-6 -${h}L${w / 2} -${h + roof} ${w * 0.37} -${h}Z"/>
 <path stroke="#403841" stroke-width="2" d="M${w / 2} -${h + roof}v-21"/>
 ${flag ? `<path fill="#ae4536" d="M${w / 2} -${h + roof + 21}q14 -5 23 -1t24 1l-9 6 7 5q-10 3 -22 -1t-23 0Z"/>` : ''}
 ${repeat(Math.max(1, Math.floor(h / 25)), (i) => repeat(3, (j) => `<path fill="${r() > 0.6 ? '#332f3c' : '#ffe7a2'}" d="M${Math.round(((j + 0.55) * w) / 3)} -${h - 21 - i * 22}q2 -6 4 0v8h-4Z"/>`))}
 </g>`
  landscape = `<svg class="vista" viewBox="0 0 1440 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id="sk" x2="0" y2="1"><stop stop-color="#3d8786"/><stop offset=".32" stop-color="#ffc782"/><stop offset=".57" stop-color="#f7ac63"/><stop offset="1" stop-color="#2d6362"/></linearGradient>
 <radialGradient id="blaze"><stop stop-color="#fff7be"/><stop offset="1" stop-color="#ffe0a0" stop-opacity="0"/></radialGradient>
 <linearGradient id="stream" x2="0.42" y2="1"><stop stop-color="#fbe1a5"/><stop offset=".5" stop-color="#7db6a0"/><stop offset="1" stop-color="#306d71"/></linearGradient>
 <path id="fir" d="M0 0l-2 -16 -17 -1 7 -6 -4 1 8 -12 -8 3 8 -13 -5 2 7 -12 -4 1 7 -18 -3 2 6 -31 6 31 -3 -2 7 18 -4 -1 7 12 -5 -2 8 13 -8 -3 8 12 -4 -1 7 6 -17 1L2 0Z"/>
 </defs><path fill="url(#sk)" d="M0 0h1440v440H0z"/>
 <ellipse cx="851" cy="143" rx="430" ry="265" fill="url(#blaze)"/>
 <circle cx="851" cy="140" r="69" fill="#fff1bb"/>
 ${repeat(25, () => {
   const x = Math.floor(r() * 1490 - 50),
     y = Math.floor(r() * 168),
     w = Math.round(r() * 135) + 45
   return `<path d="M${x} ${y} q${w / 3} -5 ${w / 2} -2 t${w / 2} 1Z" fill="#fff1c4" opacity=".43"/>`
 })}
 <path fill="#b59077" d="M0 160L377 89 460 120 508 93 532 109 560 84 590 111 648 121 664 142 706 118 790 172 850 174 896 150 933 165 980 117 1100 158 1222 92 1270 139 1371 55 1440 89V330H0Z"/>
 <path fill="#6c7770" d="M0 215L473 124 544 167 585 153 614 166 643 149 689 167 748 182 762 192 838 204 883 184 941 172 1030 207 1300 105 1440 165V360H0Z"/>
 <path fill="#4b6964" d="M0 84L479 160 556 210 649 182 742 213 831 234 971 202 1260 201 1440 87V400H0Z"/>
 ${ridge(429, (i) => 185 + Math.sin(i / 9) * 16 + i * 0.8, 86, 5, 23, '#4b6964')}
 <path fill="#87a087" d="M0 247Q300 208 805 231T1440 200V440H0Z"/>
 <path fill="#53775f" d="M0 225L584 197Q694 238 814 245L665 300 1110 260 1440 200V440H0Z"/>
 <path fill="url(#stream)" d="M790 232Q923 232 820 254T783 286Q960 292 975 323T868 393L800 440H419Q610 369 799 350T719 303Q604 286 760 260T790 232"/>
 ${repeat(60, () => {
   let x = 650 + r() * 340,
     y = 234 + r() * 180
   return `<path d="M${x | 0} ${y | 0}h${(r() * 32) | 0}" stroke="#ffd597" opacity=".35" stroke-width="1.6"/>`
 })}
 <path fill="#39645b" d="M831 264L947 227 1073 255 1308 150 1440 200V440H978L1035 395 1160 362 1060 307Z"/>
 ${ridge(1110, (i) => 260 - i * 1.1, 72, 5, 55, '#345551')}
 <path fill="#5b5048" d="M895 266L934 223 950 214 970 175 1122 164 1206 265 1100 317 985 294Z"/>
 <path fill="#9b7651" d="M919 246L970 202 1029 205 995 257 972 240 961 270 945 246Z"/>
 ${tower(1041, 200, 49, 98, 72, true)}${tower(1003, 213, 41, 83, 41)}${tower(1092, 209, 34, 75, 56)}
 <path fill="#875449" d="M978 215v-52l69 -26 89 40v54Z"/><path fill="#34434a" d="M966 171l59 -44 81 25 30 31Z"/>
 ${tower(1059, 225, 34, 57, 61, true)}${tower(971, 225, 31, 58, 46)}${tower(1130, 221, 29, 52, 54)}
 <path fill="#674b45" d="M957 227v-28l169 -2 43 14v24Z"/><path fill="#d3a06c" d="M957 227v-30h62v28Z"/>
 ${repeat(20, (i) => `<path d="M${957 + i * 10} 198v-6h6v6" fill="${i < 6 ? '#d3a06c' : '#674b45'}"/>`)}
 <path fill="#34383b" d="M984 232v-15a8 8 0 1 1 16 0v15Z"/><path fill="#e7aa5f" d="M988 223l-41 58 4 9 43 -67Z"/>
 ${ridge(1111, (i) => 247 + i * 0.65, 70, 5, 46, '#284e49')}
 <path fill="#345450" d="M0 94L432 163 592 245 731 289 590 394 0 410Z"/>
 ${ridge(327, (i) => 175 + i * 1.65, 74, 5, 57, '#345450')}
 <path fill="#4e4640" d="M713 337Q820 305 1039 320L1024 344Q1010 325 975 349L955 363 946 366Q879 296 806 371L790 377Q764 333 726 363Z"/>
 <path fill="none" stroke="#f4be74" stroke-width="4" d="M715 335Q842 300 1039 318"/>
 ${repeat(20, (i) => `<path d="M${726 + i * 15} ${330 - i * 1.98 + i * i * 0.064}v-7h5v7" fill="#583f38"/>`)}
 <path fill="#243e3e" d="M0 129Q502 244 561 299L758 348 492 440H0ZM1004 437L1102 345 1250 248 1440 168V440Z"/>
 ${ridge(305, (i) => 277 + i * 1.5, 82, 5, 94, '#243e3e')}
 ${ridge(1045, (i) => 399 - i * 1.4, 74, 6, 118, '#193d3a')}
 ${fir(1245, 380, 248, '#173533')}${fir(1302, 342, 282, '#112e2e')}${fir(1390, 364, 390, '#122f30')}${fir(638, 397, 155, '#172f30')}
 <path fill="#0c2829" d="M0 281L570 357 709 399 778 440H0ZM935 440L1081 387 1170 332 1404 303 1440 287V440Z"/>
 ${ridge(1109, (i) => 460 - i * 1.4, 55, 7, 128, '#0c2829')}
 ${repeat(8, (i) => `<path d="M${(675 + r() * 155) | 0} ${(45 + r() * 84) | 0}q6 -1 9 4q3 -6 10 -7" stroke="#4b4640" fill="none" stroke-width="2"/>`)}
 ${repeat(40, () => `<circle cx="${(r() * 1440) | 0}" cy="${(r() * 154 + 290) | 0}" r="${r() * 1.8 + 0.6}" fill="#ffdc87" opacity=".72"/>`)}
 </svg>`
  return landscape
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const metrics = (w) =>
  `${(w.atlas?.cells ?? w.cells.length).toLocaleString('en-AU')} blocks · ${(w.atlas?.items ?? w.items.length).toLocaleString('en-AU')} pieces`
export function lobbyMarkup(world, worlds, previous, reason, largeIndex, quality = '') {
  const action = (code, symbol, title, desc) =>
    `<button class="way" data-a="${code}"><i>${icon(symbol, 24)}</i><span>${title}<small>${desc}</small></span>${icon('chevron-right', 18)}</button>`
  const recent = worlds.filter((v) => v.id !== world.id).slice(0, 2)
  return `<div class="landing">
 <header><div class="logotype"><img alt="" src="./icons/mark.svg">TableVeil</div>
 <nav><a href="./learn/#home" target="_blank" rel="noopener" aria-label="Walkthrough">${icon('circle-play')}<span>Walkthrough</span></a><button data-a="install" aria-label="Install and check for updates">${icon('download')}<span>Install & updates</span></button></nav></header>
 ${reason ? `<aside class="arrival">${icon('wifi-off')}<span>${esc(reason)}</span><button data-a="forget" aria-label="Dismiss">${icon('x', 18)}</button></aside>` : ''}
 ${previous ? `<button data-a="snapshot" class="snapshot">${icon('eye')}<span>Explore last session<small>Inactive · Read-only view on this device</small></span>${icon('arrow-right')}</button>` : ''}
 <section class="poster">${artwork()}<div class="banner"><b><i></i> ON THIS DEVICE</b>
 <h1>${esc(world.name)}</h1><p>${metrics(world)}</p><button data-a="continue">Continue ${icon('arrow-right', 21)}</button></div></section>
 <div class="home-detail">${quality}</div>
 <div class="ways">${action('new', 'folder-plus', 'New world', 'Choose a starting map')}${action('join', 'scan-qr-code', 'Join a table', 'Enter a code or scan a QR')}${action('createHero', 'sword', 'Create a hero', 'Build and save a miniature')}</div>
 <div class="shelf"><h2>Worlds</h2><button data-a="worlds">View all ${icon('arrow-right', 17)}</button></div>
 <div class="saved">${[world, ...recent].map((v, n) => `<button data-a="load:${esc(v.id)}"><i class="swatch theme${n}">${icon(['castle', 'trees', 'tent-tree'][n], 25)}</i><span>${esc(v.name)}<small>${metrics(v)}</small></span>${icon('chevron-right', 19)}</button>`).join('')}
 <button class="valley" data-a="arena:${largeIndex}"><i class="swatch">${icon('mountain-snow', 26)}</i><span>Copperleaf Valley<small>100 × 100 · 5,200 pieces</small></span><em>Demo</em></button>
 <button class="deep-demo" data-a="arena:${largeIndex + 1}"><i class="swatch">${icon('layers', 26)}</i><span>Deep Mountain<small>Split tunnels and a sunken vault</small></span><em>Demo</em></button>
 <button class="inn-demo" data-a="arena:${largeIndex + 2}"><i class="swatch">${icon('house', 26)}</i><span>The Foxglove Inn<small>From the cellar to the loft</small></span><em>Demo</em></button>
 <button class="city-demo" data-a="arena:${largeIndex + 3}"><i class="swatch">${icon('castle', 26)}</i><span>Lanternfall<small>A city on underground terraces</small></span><em>Demo</em></button>
 <button class="pass-demo" data-a="arena:${largeIndex + 4}"><i class="swatch">${icon('mountain-snow', 26)}</i><span>Needlepass<small>Crossing tunnels and a flooded dig</small></span><em>Demo</em></button>
 <button class="hill-town" data-a="arena:${largeIndex + 5}"><i class="swatch">${icon('trees', 26)}</i><span>Aldermere<small>Hill temple, lakeside town and forest</small></span><em>Town</em></button>
 <button class="eightfold" data-a="arena:${largeIndex + 6}"><i class="swatch">${icon('layers', 26)}</i><span>The Eightfold Gate<small>Eight dungeon floors · 128 rooms</small></span><em>Dungeon</em></button>
 <button class="river-city" data-a="arena:${largeIndex + 7}"><i class="swatch">${icon('castle', 26)}</i><span>Vesper-on-the-Weir<small>100 buildings inside the river walls</small></span><em>City</em></button>
 <button class="mill" data-a="mill"><i class="swatch">${icon('waves', 26)}</i><span>The Flooded Mill<small>Interiors and flooded caves</small></span><em>Demo</em></button>
 <button class="reach" data-a="atlas:1000"><i class="swatch">${icon('trees', 26)}</i><span>The Verdant Reach<small>1,000 × 1,000 · 520,000 pieces</small></span><em>Atlas</em></button></div>
 <footer><a href="./studio/" target="_blank" rel="noopener">${icon('boxes', 18)} Studio ${icon('arrow-up-right', 15)}</a><button data-a="registry">${icon('package-open', 17)} Designs</button><button data-a="install">${VERSION}</button></footer>
 </div>`
}
