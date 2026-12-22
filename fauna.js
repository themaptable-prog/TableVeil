// TableVeil bestiary. Body proportions, critical heights and occupied ground
// are independent, so wings, antlers and tails may overhang a creature's base.
export const motionPoses = ['swim', 'dive', 'swim-up', 'tread', 'float', 'sink', 'fly', 'hover', 'fall', 'land']
export const ages = ['hatchling', 'wyrmling', 'young', 'adolescent', 'adult', 'elder', 'ancient']
const spans = [0.5, 1, 2, 3, 4, 6, 8]
const dragons = [
  ['ember-dragon', '#bd4431', '#ffbd56', 'flame'],
  ['frost-dragon', '#77b1cd', '#defdff', 'ice'],
  ['jade-drake', '#388664', '#dcee9c', 'jade'],
  ['sand-wyrm', '#b68144', '#ffd783', 'dune'],
  ['reef-dragon', '#1e9b93', '#ff8b6d', 'reef'],
  ['dusk-wyvern', '#754c76', '#ffa685', 'dusk'],
  ['storm-wyvern', '#42669d', '#8bf1fd', 'storm'],
  ['forest-drake', '#4e8043', '#d9b763', 'leaf'],
  ['rock-dragon', '#826558', '#e6b671', 'stone'],
  ['moon-dragon', '#957cbb', '#f1e6ff', 'moon'],
  ['bone-dragon', '#ccbb9c', '#7deec7', 'bone'],
  ['iron-drake', '#637688', '#f6b34e', 'iron'],
  ['ash-wyrm', '#534450', '#ff703f', 'ash'],
]
const companions = [
  // ID, name, silhouette, body colour, marking, footprint, variant
  ['cat', 'Ginger tabby', 'house-cat', '#d58a45', '#ffeace', 0.5, 0],
  ['kitten', 'Tabby kitten', 'house-cat', '#b27649', '#f3ddba', 0.25, 1],
  ['black-cat', 'Midnight cat', 'house-cat', '#373448', '#fcf0d8', 0.5, 2],
  ['snow-cat', 'Snow cat', 'house-cat', '#fff6e0', '#bb8a6b', 0.5, 3],
  ['dog', 'Shepherd dog', 'village-dog', '#b67a47', '#382e2b', 0.5, 0],
  ['puppy', 'Farm puppy', 'village-dog', '#deac72', '#fdf4e7', 0.25, 1],
  ['mastiff', 'Guard mastiff', 'village-dog', '#86604c', '#493633', 1, 2],
  ['collie', 'Herding collie', 'village-dog', '#363644', '#ffead6', 0.5, 3],
  ['mouse', 'Field mouse', 'field-mouse', '#aa7b60', '#ffe5c5', 0.125, 0],
  ['snow-mouse', 'Dormouse', 'field-mouse', '#eee4ce', '#f5bdd4', 0.125, 1],
  ['rabbit', 'Orchard rabbit', 'burrow-rabbit', '#c49570', '#fff2e0', 0.25, 0],
  ['white-rabbit', 'White rabbit', 'burrow-rabbit', '#f2efe0', '#d7b9ab', 0.25, 1],
  ['otter', 'River otter', 'river-otter', '#7d5035', '#f0cb9e', 0.5, 0],
  ['sea-otter', 'Sea otter', 'river-otter', '#513d33', '#dac7ae', 0.5, 1],
  ['bat', 'Cave bat', 'pipistrelle', '#57475b', '#dca293', 0.125, 0],
  ['moon-bat', 'Moon bat', 'pipistrelle', '#797796', '#f5c471', 0.25, 1],
]
const seafarers = [
  ['minnow', 'Silver minnow', 'shoal-fish', '#5e9db4', '#c5e5f2', 0.125],
  ['goldfish', 'Golden carp', 'shoal-fish', '#d46c32', '#fdd650', 0.25],
  ['trout', 'Speckled trout', 'shoal-fish', '#54877f', '#fdb18b', 0.5],
  ['ray', 'Reef ray', 'mantle-ray', '#477383', '#def0d6', 1],
  ['shark', 'Reef shark', 'tide-shark', '#648492', '#ecede1', 2],
  ['great-ray', 'Great spotted manta', 'mantle-ray', '#31485a', '#aac6c6', 3],
  ['great-shark', 'Great white shark', 'tide-shark', '#496471', '#e8eae4', 4],
  ['leviathan', 'Abyssal leviathan', 'tide-shark', '#30485a', '#5ce8c5', 8],
]
const nameOf = (s) => s.replace(/(^|-)([a-z])/g, (_, space, ch) => (space ? ' ' : '') + ch.toUpperCase())
export function registerFauna(add) {
  function creature(id, name, shape, color, accent, span, variant = 0, extra = {}) {
    const dragon = !!extra.strain
    const high = ['house-cat', 'village-dog', 'burrow-rabbit'].includes(shape)
    const bodyHeight = dragon
      ? shape === 'great-wyrm'
        ? 0.58
        : 0.85
      : high
        ? 0.88
        : shape === 'mantle-ray'
          ? 0.21
          : shape === 'river-otter'
            ? 0.48
            : 0.58
    add('monster', id, name, shape, color, {
      family: dragon ? 'Dragon' : 'Beast',
      variant,
      accent,
      baseWidth: span,
      baseDepth: span,
      modelSpan: span,
      bodyHeight: +(bodyHeight * span).toFixed(4),
      eyeHeight: +((dragon ? 0.63 : bodyHeight * 0.74) * span).toFixed(4),
      ...extra,
    })
  }
  for (const [id, color, accent, strain] of dragons) {
    const shape = id.endsWith('wyrm')
      ? 'great-wyrm'
      : id.endsWith('wyvern')
        ? 'wing-wyvern'
        : id.endsWith('drake')
          ? 'horn-drake'
          : 'high-dragon'
    ages.forEach((age, idx) =>
      creature(id + '-' + age, nameOf(age) + ' ' + nameOf(id), shape, color, accent, spans[idx], idx, {
        strain,
        age,
      }),
    )
  }
  for (const d of companions) creature(...d)
  for (const d of seafarers) creature(...d, 0, { pose: 'swim' })
}
const species = new Set([
  'high-dragon',
  'great-wyrm',
  'horn-drake',
  'wing-wyvern',
  ...companions.map((a) => a[2]),
  ...seafarers.map((a) => a[2]),
])
const mammals = new Set(companions.map((a) => a[2]))
export const swimming = (pose) => ['swim', 'dive', 'swim-up', 'tread', 'float', 'sink'].includes(pose)
export const flying = (pose) => ['fly', 'hover', 'fall'].includes(pose)
const signs = [-1, 1]

export function drawFauna(v, k) {
  if (v.kind !== 'monster' || !species.has(v.shape)) return false
  const { group, clamp, get, worn, weapon, armour } = k
  const n = clamp(v.modelSpan, 0.0625, 32, 1)
  const mini = v.pose === 'prone' ? 0.4 : ['sit', 'kneel', 'land'].includes(v.pose) ? 0.79 : 1
  group(
    0,
    0,
    0,
    0,
    0,
    0,
    () => {
      if (mammals.has(v.shape)) companion(v, k)
      else if (seafarers.some((d) => d[2] === v.shape)) fish(v, k)
      else dragon(v, k)
      const hand = get(v.weapon),
        coat = get(v.armour)
      if (hand) group(0.196, 0.24, 0.193, v.pose === 'attack' ? 1.18 : 0, 0, -0.26, () => worn(hand, weapon), 0.56)
      if (coat) group(0, 0.341, 0.043, 0, 0, 0, () => worn(coat, armour), 1.02, 0.89, 1.28)
    },
    n * clamp(v.widthScale, 0.5, 2, 1),
    n * clamp(v.heightScale, 0.5, 2, 1) * mini,
    n,
  )
  return true
}

// Long tails and fins share a tapered polyline with rounded joints.
function taper(k, points, width, colors) {
  const { limb, bud } = k
  for (let i = 0; i < points.length - 1; i++) {
    const c = colors[i % colors.length],
      w = width[i]
    limb(c, ...points[i], ...points[i + 1], w, width[i + 1] / w)
    if (i) bud(c, ...points[i], w, w, w)
  }
}

function companion(v, k) {
  const { tint, group, ball, bud, beam, limb, cone, gem, panel, PI, ivory, black } = k
  const t = v.shape,
    c = v.color,
    a = v.accent || ivory,
    b = tint(c, 0.51),
    light = tint(c, 1.34)
  const dog = t === 'village-dog',
    rabbit = t === 'burrow-rabbit',
    mouse = t === 'field-mouse',
    otter = t === 'river-otter',
    bat = t === 'pipistrelle'
  const cat = t === 'house-cat',
    baby = (cat || dog) && v.variant === 1,
    guard = dog && v.variant === 2
  const swim = swimming(v.pose),
    air = flying(v.pose)
  const back = otter ? 0.243 : mouse ? 0.286 : bat ? 0.332 : 0.377,
    headY = otter ? 0.337 : mouse ? 0.363 : bat ? 0.51 : dog ? 0.6 : 0.561
  const headZ = otter ? 0.397 : bat ? 0.144 : 0.296
  const rig = (dog && guard ? 1.2 : baby ? 1.18 : 1) * k.clamp(v.headScale, 0.65, 1.4, 1)
  // Chest, hip, and spine.
  ball(
    c,
    0,
    back,
    -0.04,
    mouse ? 0.481 : guard ? 0.412 : 0.343,
    mouse ? 0.413 : 0.338,
    otter ? 0.838 : bat ? 0.351 : 0.653,
  )
  ball(c, 0, back - 0.015, -0.206, guard ? 0.453 : 0.358, 0.364, rabbit ? 0.485 : 0.345)
  ball(c, 0, back + 0.029, 0.168, guard ? 0.394 : 0.348, guard ? 0.415 : 0.346, 0.397)
  ball(a, 0, back - 0.016, 0.245, 0.27, 0.26, 0.291)
  if ((cat && v.variant < 2) || (dog && v.variant === 0))
    for (let j = 0; j < 4; j++) {
      const z = -0.267 + j * 0.107
      for (const e of signs)
        limb(b, 0, back + 0.166, z, 0.167 * e, back + 0.039, z - 0.051, dog ? 0.086 : 0.039, 0.26)
    }
  for (const side of signs)
    for (const front of [-1, 1]) {
      if (front === 1 && bat) continue
      const x = 0.108 * side,
        z = front * 0.211,
        reach = swim
          ? 0.111 * front * side - 0.071
          : v.pose === 'run' || v.pose === 'attack'
            ? 0.112 * side * front
            : 0
      const toe = swim || air ? back * 0.42 : 0.046
      const knee = [x * 1.14, back * 0.537, z + 0.074 * front + 0.3 * reach]
      const heel = [x * (swim ? 1.68 : 1.165), toe + 0.018, z + reach]
      ball(c, x, back * 0.843, z, 0.15 * (guard ? 1.27 : 1), back * 0.743, 0.2)
      if (rabbit && front < 0) ball(c, x * 1.26, back * 0.613, z, 0.204, 0.34, 0.278, -0.3)
      limb(c, x, back * 0.881, z, ...knee, guard ? 0.165 : 0.125, 0.69)
      limb(light, ...knee, ...heel, guard ? 0.125 : 0.089, 0.76)
      bud(
        otter ? b : a,
        heel[0],
        toe,
        heel[2] + 0.036,
        0.116,
        0.09,
        rabbit && front < 0 ? 0.292 : otter ? 0.178 : 0.153,
      )
      if (!k.low)
        for (let j = -1; j <= 1; j++)
          bud(otter ? b : a, heel[0] + j * 0.031, toe * 0.874, heel[2] + 0.088, 0.045, 0.048, 0.059)
    }
  if (bat) {
    for (const e of signs) {
      const root = [0.121 * e, back + 0.051, 0],
        wrist = [0.411 * e, back + (air ? 0.47 : 0.339), 0.052]
      const joints = [
        [0.852 * e, back + 0.211, -0.03],
        [0.672 * e, back - 0.052, -0.068],
        [0.426 * e, back - 0.187, -0.135],
        [0.121 * e, back - 0.141, -0.112],
      ]
      limb(b, ...root, ...wrist, 0.074, 0.63)
      for (let j = 0; j < 3; j++) {
        const p = joints[j],
          q = joints[j + 1]
        limb(b, ...wrist, ...p, 0.038, 0.313)
        panel(j % 2 ? c : light, wrist, p, q)
      }
      panel(c, wrist, joints[3], root)
    }
  }
  if (rabbit) ball(a, 0, back, -0.432, 0.188, 0.169, 0.18)
  else if (!bat) {
    if (cat) {
      const tail = swim
        ? [
            [0, back, -0.304],
            [0.084, 0.343, -0.55],
            [0.19, 0.273, -0.708],
            [0.078, 0.271, -0.854],
            [-0.039, 0.285, -0.88],
          ]
        : [
            [0, back, -0.304],
            [-0.033, 0.439, -0.457],
            [-0.112, 0.636, -0.518],
            [-0.089, 0.738, -0.488],
            [-0.028, 0.777, -0.447],
          ]
      taper(k, tail, [0.094, 0.089, 0.077, 0.067, 0.047], [c, b, c, a])
      bud(a, ...tail[4], 0.063, 0.063, 0.063)
    } else if (otter || mouse)
      taper(
        k,
        [
          [0, back, -0.314],
          [0.073, back * 0.765, -0.48],
          [0.158, 0.082, -0.65],
          [0.26, 0.054, -0.691],
          [0.349, 0.047, -0.657],
        ],
        mouse ? [0.051, 0.044, 0.036, 0.021, 0.008] : [0.18, 0.137, 0.091, 0.067, 0.011],
        mouse ? ['#b46b66', '#dfaa97'] : [c, b],
      )
    else
      taper(
        k,
        [
          [0, back, -0.31],
          [-0.118, 0.468, -0.431],
          [-0.19, 0.582, -0.494],
          [-0.189, 0.655, -0.456],
        ],
        [0.106, 0.132, 0.091, 0.033],
        [c, light, a],
      )
  }
  limb(c, 0, back + 0.021, 0.169, 0, headY, headZ, 0.28, 0.944)
  group(
    0,
    headY,
    headZ,
    swim ? -0.396 : dog ? 0.04 : 0,
    0,
    baby ? 0.111 : 0,
    () => {
      const pointy = cat || bat || (dog && v.variant === 0)
      ball(c, 0, 0, 0, 0.422, 0.372, mouse ? 0.418 : 0.355)
      const eyeY = 0.034,
        eyeZ = 0.152
      for (const side of signs) {
        if (pointy) {
          cone(c, side * 0.141, 0.183, -0.021, 0.192, bat ? 0.327 : 0.215, 0.185, 0, 0, -side * 0.214)
          cone('#dc8e83', side * 0.142, 0.183, 0.016, 0.123, bat ? 0.234 : 0.146, 0.134, 0, 0, -side * 0.214)
        } else if (rabbit) {
          ball(c, side * 0.076, 0.231, -0.034, 0.147, 0.435, 0.091, -0.319, 0, -side * 0.197)
          bud('#eaa598', side * 0.079, 0.236, -0.003, 0.087, 0.324, 0.052, -0.319, 0, -side * 0.197)
        } else if (dog) {
          const floppy = guard || baby
          ball(
            v.variant === 3 ? c : b,
            side * 0.18,
            floppy ? 0.021 : 0.158,
            -0.021,
            0.14,
            floppy ? 0.284 : 0.225,
            0.187,
            floppy ? 0.399 : -0.241,
            0,
            -side * (floppy ? 0.223 : 0.304),
          )
          bud(b, side * 0.119, eyeY, 0.084, 0.166, 0.174, 0.149)
          bud(a, side * 0.119, eyeY + 0.052, 0.15, 0.081, 0.041, 0.044)
        } else {
          const radius = mouse ? 0.229 : 0.132
          ball(c, side * 0.168, 0.145, -0.036, radius, radius, 0.072)
          bud(mouse ? '#dca39a' : a, side * 0.168, 0.145, -0.011, radius * 0.721, radius * 0.746, 0.046)
        }
        const eye = 0.083 * (baby ? 1.16 : 1)
        ball(black, side * 0.092, eyeY, eyeZ, eye, eye * 1.09, 0.057)
        if (cat) ball(v.eyeColor || '#88c372', side * 0.092, eyeY, eyeZ + 0.011, eye * 0.866, eye * 0.889, 0.047)
        if (cat) bud(black, side * 0.092, eyeY, eyeZ + 0.036, 0.018, 0.051, 0.013)
        bud('#ffffff', side * 0.092 - 0.009, eyeY + 0.016, eyeZ + 0.028, 0.019, 0.021, 0.019)
        bud(a, side * 0.048, -0.053, 0.152, 0.152, 0.12, dog ? 0.234 : 0.14)
        if ((mouse || cat || otter) && !k.low)
          for (let j = -1; j <= 1; j++)
            beam(ivory, side * 0.056, -0.064, 0.196, side * (0.261 - 0.012 * j), -0.045 + j * 0.028, 0.221, 0.005)
        if (cat && v.variant < 2) limb(b, side * 0.071, 0.153, 0.077, side * 0.066, 0.084, 0.145, 0.031, 0.28)
      }
      if (dog) {
        bud(a, 0, -0.041, 0.19, 0.17, 0.126, 0.181)
        bud('#db8179', 0, -0.121, 0.21, 0.069, 0.093, 0.061, -0.14)
      }
      bud(
        mouse || cat || rabbit ? '#c47978' : black,
        0,
        -0.032,
        dog ? 0.275 : mouse ? 0.226 : 0.211,
        guard ? 0.135 : dog ? 0.091 : 0.062,
        0.052,
        0.043,
      )
    },
    rig,
  )
  if (dog || (cat && v.variant === 2)) {
    ball(dog ? '#974437' : '#2e8684', 0, headY - 0.116, 0.24, 0.355, 0.087, 0.328)
    gem('#f4bc54', 0, headY - 0.175, 0.401, 0.058, 0.084, 0.036)
  }
}

function fish(v, k) {
  const { tint, ball, bud, limb, panel, cone, halo, ivory, black } = k
  const ray = v.shape === 'mantle-ray',
    shark = v.shape === 'tide-shark',
    giant = v.modelSpan >= 8
  const c = v.color,
    a = v.accent || ivory,
    b = tint(c, 0.574),
    l = tint(c, 1.334)
  const y = ray ? 0.143 : 0.232
  ball(c, 0, y, 0.062, 0.334, ray ? 0.151 : shark ? 0.293 : 0.364, 0.921)
  ball(a, 0, y - (ray ? 0.024 : 0.078), 0.059, 0.299, ray ? 0.103 : 0.214, 0.862)
  // A shark has a longer snout, a separate lower jaw and an asymmetric tail.
  if (shark) {
    ball(c, 0, y + 0.018, 0.367, 0.272, 0.176, 0.382)
    ball(a, 0, y - 0.079, 0.344, 0.233, 0.091, 0.341)
    ball(black, 0, y - 0.055, 0.486, 0.21, 0.066, 0.128)
    for (let j = -3; j <= 3; j++)
      cone(ivory, 0.023 * j, y - 0.047, 0.547 - j * j * 0.0017, 0.024, 0.043, 0.024, Math.PI)
  }
  const sway = v.pose === 'swim' ? 0.112 : v.pose === 'dive' ? -0.142 : 0.054
  const tail = [
    [0, y, -0.135],
    [sway * 0.291, y, -0.347],
    [sway, y, -0.548],
    [sway * 0.882, y, -0.702],
  ]
  taper(k, tail, ray ? [0.062, 0.037, 0.016, 0.006] : [0.277, 0.151, 0.074, 0.049], [c, b, c])
  if (!ray) {
    const j = tail[2]
    panel(c, j, [sway, y + (shark ? 0.282 : 0.171), shark ? -0.875 : -0.764], tail[3])
    panel(b, j, tail[3], [sway, y - (shark ? 0.141 : 0.171), -0.749])
    const peak = [0, y + (shark ? 0.411 : 0.24), shark ? -0.069 : -0.158]
    panel(shark ? c : a, [0, y + 0.124, 0.121], peak, [0, y + 0.1, -0.133])
    limb(l, 0, y + 0.124, 0.121, ...peak, 0.021, 0.137)
    if (shark)
      panel(c, [sway * 0.25, y + 0.054, -0.323], [sway * 0.64, y + 0.152, -0.453], [sway * 0.6, y + 0.03, -0.478])
    else
      for (let n = 0; n < 4; n++)
        limb(l, 0, y + 0.171, 0.061 - n * 0.049, 0, y + 0.24, -0.111 - n * 0.031, 0.014, 0.45)
  }
  for (const sign of signs) {
    if (ray) {
      const wing = [0.754 * sign, y + (v.pose === 'swim' ? 0.162 : 0.041), -0.175]
      const root = [0.072 * sign, y + 0.02, 0.361]
      const tip = [0.123 * sign, y, -0.287]
      panel(c, root, wing, tip)
      limb(l, ...root, ...wing, 0.089, 0.123)
      panel(b, tip, [0, y, -0.427], root)
      limb(c, 0.109 * sign, y, 0.31, 0.213 * sign, y + 0.022, 0.539, 0.096, 0.292)
      for (let j = 0; j < 8; j++)
        bud(a, sign * (0.211 + j * 0.032), y + 0.033 + j * 0.01, 0.154 - j * 0.028, 0.032, 0.019, 0.043)
    } else {
      const fin = [(shark ? 0.517 : 0.264) * sign, y - (shark ? 0.131 : 0.109), shark ? -0.23 : -0.038]
      panel(shark ? c : a, [0.088 * sign, y, 0.137], fin, [0.097 * sign, y - 0.076, -0.064])
      limb(l, 0.136 * sign, y - 0.021, 0.111, ...fin, 0.041, 0.137)
      if (shark) {
        for (let j = 0; j < 4; j++)
          limb(
            b,
            (0.163 - 0.003 * j) * sign,
            y + 0.058,
            0.106 + j * 0.037,
            (0.151 - 0.002 * j) * sign,
            y - 0.063,
            0.082 + j * 0.037,
            0.014,
            0.73,
          )
      } else {
        bud(a, 0.14 * sign, y + 0.002, 0.056, 0.058, 0.059, 0.47)
        for (let j = 0; j < 6; j++)
          bud(
            j % 2 ? l : b,
            (0.148 - 0.002 * Math.abs(3 - j)) * sign,
            y + 0.069,
            0.183 - j * 0.051,
            0.031,
            0.036,
            0.029,
          )
      }
    }
    ball(black, (shark ? 0.134 : 0.107) * sign, y + 0.034, 0.392, 0.051, 0.046, 0.062)
    bud(ivory, (shark ? 0.149 : 0.12) * sign, y + 0.04, 0.412, 0.016, 0.016, 0.021)
    if (giant)
      for (let j = 0; j < 8; j++)
        halo(() =>
          bud(
            a,
            sign * (0.103 + 0.059 * Math.sin(j * 0.469)),
            y + 0.071,
            0.301 - j * 0.08,
            0.035,
            0.051 - j * 0.003,
            0.043,
          ),
        )
  }
}

function dragon(v, k) {
  const { group, tint, ball, bud, limb, cone, panel, gem, box, halo, black, ivory } = k
  const c = v.color,
    a = v.accent || '#ffb458',
    b = tint(c, 0.516),
    l = tint(c, 1.316)
  const stage = Math.max(0, ages.indexOf(v.age)),
    age = stage / 6,
    baby = stage < 2
  const t = v.shape,
    breed = v.strain
  const sea = breed === 'reef',
    snake = t === 'great-wyrm',
    wyvern = t === 'wing-wyvern',
    drake = t === 'horn-drake'
  const metal = breed === 'iron',
    spectral = breed === 'bone' || breed === 'moon',
    crystal = breed === 'ice' || breed === 'stone'
  const wet = swimming(v.pose),
    aloft = flying(v.pose)
  const broad = drake || breed === 'stone'
  const hp = v.pose === 'attack' ? 0.037 : v.pose === 'guard' ? 0.069 : 0
  const chest = snake ? 0.248 : broad ? 0.312 : 0.34
  const size = 0.876 + 0.167 * age
  const headScale = (1.147 - 0.247 * age) * k.clamp(v.headScale, 0.65, 1.4, 1)
  const headH = chest + (wet ? 0.047 : aloft ? 0.123 : 0.182 + age * 0.086) - hp
  const headZ = wet || aloft ? 0.453 : 0.367 + hp
  const crest = 0.043 + 0.093 * age
  // Ribcage, overlapping scutes and a tapered neck.
  if (!snake) {
    ball(c, 0, chest, -0.048, (broad ? 0.51 : 0.384) * size, 0.355 * size, 0.728)
    ball(l, 0, chest + 0.019, 0.145, 0.415, 0.369, 0.399)
    ball(tint(a, 0.722), 0, chest - 0.073, 0.133, 0.335, 0.301, 0.462)
    for (let j = 0; j < 4; j++)
      bud(j % 2 ? l : c, 0, chest + 0.013, 0.211 - j * 0.128, 0.468 - j * 0.017, 0.199, 0.137, -0.181)
  }
  const neck = [
    [0, chest, 0.03],
    [0, chest + 0.057, 0.175],
    [0, chest + 0.075 + (headH - chest) * 0.27, 0.243],
    [0, headH - 0.028, headZ - 0.071],
    [0, headH, headZ],
  ]
  taper(k, neck, [0.292, 0.238, 0.194, 0.151, 0.155], [c, tint(c, 1.074), l, c])
  for (let j = 1; j < 4; j++) {
    const [x, y, z] = neck[j]
    bud(a, x, y - 0.042, z + 0.043, 0.126, 0.125, 0.143)
  }
  const tail = []
  const widths = []
  const count = snake ? 16 : 11
  for (let j = 0; j <= count; j++) {
    const u = j / count,
      stretch = 0.613 + age * 0.272
    const x = (snake ? 0.289 : 0.154) * Math.sin(u * (wet ? 6.87 : 4.68)) * Math.min(1, 4 * u)
    const z = snake ? 0.047 - u * 1.128 : -0.123 - u * stretch * (wet ? 1.12 : 0.956)
    const y = chest - (wet || aloft ? 0.043 : chest * 0.718) * u + Math.sin(u * 8) * 0.041
    tail.push([x, y, z])
    widths.push((snake ? 0.319 : 0.35) * Math.pow(1 - u, 1.24) + 0.011)
  }
  taper(k, tail, widths, [c, tint(c, 0.923), c, tint(c, 0.855)])
  for (let j = 1; j < tail.length - 1; j++) {
    const [x, y, z] = tail[j],
      h = (1 - j / count) * crest
    const col = spectral ? ivory : j % 2 ? a : l
    if (snake && j % 2 === 0) ball(a, x, y, z, widths[j] * 1.034, widths[j] * 1.025, 0.035)
    if (j % 2 === 0 || age > 0.33) cone(col, x, y + widths[j] * 0.545 + h * 0.27, z, 0.055, h + 0.021, 0.083, -0.513)
  }
  if (sea || breed === 'dusk' || snake) {
    const f = tail.at(-1)
    for (const side of signs) panel(a, tail.at(-4), f, [f[0] + side * 0.139, f[1] + 0.028, f[2] - 0.019])
  } else gem(a, ...tail.at(-1), 0.058, 0.064, 0.143)
  // Legs bend independently and trail behind the body in water or flight.
  if (!snake)
    for (const q of signs)
      for (const side of signs) {
        if (q === 1 && wyvern) continue
        const action = wet || aloft,
          reach = v.pose === 'run' ? side * q * 0.097 : wet ? side * 0.058 : 0
        const shoulder = [side * 0.147, chest - 0.004, q * 0.177]
        const elbow = [side * 0.244, chest * 0.631, q * 0.215 + reach]
        const ankle = [side * 0.225, action ? chest * 0.49 : 0.071, q * 0.247 + reach - (action ? 0.101 : 0)]
        bud(l, ...shoulder, 0.203, 0.226, 0.228)
        limb(c, ...shoulder, ...elbow, 0.177, 0.69)
        limb(b, ...elbow, ...ankle, 0.109, 0.809)
        ball(c, ...ankle, 0.13, 0.137, 0.17)
        for (let j = -1; j <= 1; j++) {
          const x = ankle[0] + j * 0.039,
            y = ankle[1] - 0.034,
            z = ankle[2] + 0.067
          bud(l, x, y, z, 0.051, 0.057, 0.084)
          cone(ivory, x, y - 0.004, z + 0.058, 0.026, 0.062, 0.032, 1.721)
        }
        if (metal || crystal)
          gem(a, elbow[0] * 1.147, elbow[1] + 0.047, elbow[2], 0.091, 0.139, 0.119, 0.5, 0, -side * 0.626)
      }
  // Membranes share bone endpoints. Flight unfolds the wing fingers, while
  // swimming folds them against the ribs and keeps the tail free to steer.
  for (const side of signs) {
    const spread = wet ? 0.135 : aloft ? 1 : v.pose === 'guard' ? 0.86 : 0.562
    const span = (wyvern ? 1.352 : 1.03) * spread * (0.721 + 0.35 * age)
    const root = [side * 0.128, chest + 0.067, 0.096],
      back = [side * 0.117, chest + 0.044, -0.232]
    const wrist = [side * (0.151 + 0.325 * span), chest + (wet ? 0.153 : aloft ? 0.236 : 0.337), 0.094]
    if (!drake && !snake) {
      const fingers = [
        [side * (0.215 + 0.851 * span), wrist[1] - (aloft ? 0.124 : -0.113), -0.178],
        [side * (0.21 + 0.699 * span), wrist[1] - 0.031, -0.398],
        [side * (0.156 + 0.42 * span), wrist[1] - 0.129, -0.531],
        [side * (0.134 + 0.127 * span), wrist[1] - 0.208, -0.493],
        back,
      ]
      limb(c, ...root, ...wrist, 0.093, 0.543)
      limb(ivory, ...wrist, wrist[0] + side * 0.035, wrist[1] + 0.069, 0.13, 0.034, 0.061)
      for (let j = 0; j < fingers.length - 1; j++) {
        const lft = fingers[j],
          rgt = fingers[j + 1]
        const dip = [(lft[0] + rgt[0]) * 0.5, (lft[1] + rgt[1]) * 0.5 + 0.028, (lft[2] + rgt[2]) * 0.5 + 0.054]
        limb(l, ...wrist, ...lft, 0.048, 0.161)
        panel(tint(c, 0.625), wrist, lft, dip)
        panel(j % 2 ? tint(a, 0.71) : tint(c, 1.046), wrist, dip, rgt)
        if (!baby && !k.low) limb(a, ...lft, ...dip, 0.011, 0.5)
      }
      panel(b, wrist, back, root)
      if (wyvern && !aloft && !wet) {
        const claw = [side * 0.332, 0.026, 0.247]
        limb(c, ...root, ...claw, 0.092, 0.581)
        bud(a, ...claw, 0.093, 0.056, 0.135)
      }
    } else {
      for (let j = 0; j < 4; j++) {
        const x = side * ((snake ? 0.091 : 0.17) + j * 0.018)
        gem(
          j % 2 ? l : a,
          x,
          chest + 0.096,
          0.088 - j * 0.087,
          0.061,
          0.214 + age * 0.048,
          0.115,
          -0.741,
          0,
          -side * 0.546,
        )
      }
      if (breed === 'leaf') {
        panel(l, root, [0.412 * side, chest + 0.198, -0.147], back)
        panel(c, root, [0.376 * side, chest + 0.25, -0.068], back)
      }
    }
  }
  // Different crest and horn structures identify each strain in silhouette.
  group(
    0,
    headH,
    headZ,
    wet ? 0.181 : 0,
    0,
    0,
    () => {
      const snout = 0.114 + age * 0.087
      ball(c, 0, 0, 0, 0.352, 0.281, 0.302)
      ball(l, 0, -0.011, 0.087, 0.271, 0.187, 0.314)
      bud(b, 0, -0.074, snout, 0.231, 0.051, 0.193)
      bud(a, 0, -0.108, snout - 0.012, 0.215, 0.066, 0.186, -0.127)
      ball(c, 0, -0.023, snout, 0.251, 0.123, 0.159)
      for (const side of signs) {
        const eye = [side * 0.113, 0.038, 0.098]
        ball(black, ...eye, baby ? 0.094 : 0.078, 0.071, 0.088)
        halo(() => bud(v.eyeColor || a, side * 0.117, 0.033, 0.137, baby ? 0.066 : 0.051, 0.054, 0.037))
        bud(black, side * 0.12, 0.032, 0.152, 0.013, 0.044, 0.018)
        limb(l, side * 0.061, 0.066, 0.135, side * 0.177, 0.097, 0.031, 0.057, 0.601)
        bud(b, side * 0.071, 0.009, snout + 0.057, 0.051, 0.031, 0.036)
        if (!baby)
          for (let j = 0; j < 2 + (stage > 4 ? 1 : 0); j++)
            cone(ivory, side * 0.098, -0.086, snout + 0.053 - j * 0.052, 0.019, 0.053, 0.022, Math.PI)
        const hornBase = [side * 0.095, 0.082, -0.048]
        const hornTip = [
          side * (0.139 + age * 0.104),
          0.182 + age * (breed === 'ice' ? 0.221 : 0.122),
          -0.132 - age * 0.207,
        ]
        const hornMid = [side * (0.13 + 0.062 * age), 0.139 + 0.103 * age, -0.084 - age * 0.134]
        taper(k, [hornBase, hornMid, hornTip], [0.094, 0.061, 0.004], [spectral ? b : ivory, spectral ? a : ivory])
        if ((breed === 'jade' || breed === 'leaf') && age > 0.24) {
          limb(ivory, ...hornMid, side * 0.317, 0.294, -0.093, 0.036, 0.051)
          limb(ivory, ...hornMid, side * 0.174, 0.312, -0.182, 0.027, 0.045)
        }
        if (sea || breed === 'dusk' || breed === 'moon' || snake) {
          const jaw = [side * 0.113, -0.061, -0.009]
          const joint = [side * (0.196 + 0.085 * age), 0.046, -0.237]
          panel(a, hornBase, jaw, joint)
          panel(tint(a, 0.714), jaw, joint, [side * 0.163, -0.093, -0.164])
          limb(l, ...jaw, ...joint, 0.029, 0.241)
        }
        if (metal) box(a, side * 0.146, -0.032, 0.014, 0.116, 0.196, 0.087, -0.342, 0, side * 0.127)
        for (let j = 0; j < (crystal ? 4 : stage > 3 ? 3 : 1); j++) {
          const x = side * (0.108 + j * 0.022)
          gem(a, x, 0.069 - j * 0.025, -0.067, 0.071, 0.099 + age * 0.121, 0.064, -0.767, 0, -side * 0.776)
        }
        if (sea || breed === 'jade' || breed === 'moon') {
          const tendril = [
            [side * 0.084, -0.061, snout],
            [side * 0.162, -0.112, snout + 0.03],
            [side * 0.254, -0.081, snout - 0.034],
            [side * 0.255, -0.071, snout - 0.093],
          ]
          taper(k, tendril, [0.019, 0.013, 0.008, 0.002], [a])
        }
      }
      if (stage > 1) gem(a, 0, 0.092, 0.071, 0.042 + 0.041 * age, 0.117 + age * 0.037, 0.086, -0.442)
      if (breed === 'flame' || breed === 'ash' || breed === 'storm')
        for (const side of signs)
          halo(() => limb(a, side * 0.032, -0.069, snout + 0.092, side * 0.102, -0.069, snout + 0.052, 0.012, 0.612))
    },
    headScale,
  )
  for (let j = 0; j < 4; j++) {
    const [x, y, z] = neck[j]
    cone(j % 2 ? l : a, x, y + 0.126, z - 0.061, 0.046, crest + 0.032, 0.078, -0.479)
  }
}
