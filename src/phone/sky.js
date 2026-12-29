// Sky, stars, sun, moon and clouds. Shared by every scene.
import { clamp, lerp, mix, noise1, randomFrom, smooth } from './util.js'

// What each weather does to the light and the air, 0 to 1.
export const AIR = {
  clear: { cover: 0.16, grey: 0, dark: 0, mist: 0.12, sun: 1 },
  cloudy: { cover: 0.55, grey: 0.12, dark: 0.02, mist: 0.16, sun: 0.85 },
  overcast: { cover: 1, grey: 0.55, dark: 0.12, mist: 0.3, sun: 0 },
  fog: { cover: 0, grey: 0.5, dark: 0, mist: 1, sun: 0.35 },
  rain: { cover: 1, grey: 0.6, dark: 0.26, mist: 0.5, sun: 0 },
  snow: { cover: 0.9, grey: 0.5, dark: 0.04, mist: 0.55, sun: 0 },
  storm: { cover: 1, grey: 0.55, dark: 0.45, mist: 0.4, sun: 0 }
}
const SLATE = [96, 112, 132]

export function weatherPalette(p, kind) {
  const air = AIR[kind]
  const dull = (c, k) => {
    const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
    const grey = mix([l * 0.95, l, l * 1.07], mix(SLATE, [0, 0, 0], 1 - clamp(l / 130, 0.12, 1)), 0.3)
    return mix(mix(c, grey, air.grey * k), [10, 14, 24], air.dark * k)
  }
  // In fog the whole sky takes on the pale colour of the air near the ground.
  const veil = kind === 'fog' ? 0.5 : 0, low = dull(p.sky[2], 1.05)
  return {
    sky: [mix(dull(p.sky[0], 1), low, veil * 0.55), mix(dull(p.sky[1], 1), low, veil), low],
    glow: mix(dull(p.glow, 1), dull(p.sky[2], 1), 1 - Math.max(air.sun, 0.25)),
    haze: dull(p.haze, 1), land: dull(p.land, 0.7), cloud: dull(p.cloud, 0.9), light: p.light
  }
}

export function drawSky(pen, st) {
  const { W, pal, horizon } = st
  pen.gradient(0, 0, W, horizon + 4, [[0, pal.sky[0]], [0.52, pal.sky[1]], [1, pal.sky[2]]], 3)
}

export function drawStars(pen, st) {
  const { W, horizon } = st
  const show = clamp((-st.alt - 5) / 9, 0, 1) * (1 - AIR[st.kind].cover * 0.96) * (1 - AIR[st.kind].mist * 0.5)
  if (show < 0.03) return
  const r = randomFrom(st.seed + 11), turn = st.ms / 86400000 * 1.0027 * Math.PI * 2 * (st.lat < 0 ? 1 : -1)
  const px = W * 0.62, py = horizon * 0.34, reach = Math.hypot(W, horizon)
  const tint = [[255, 255, 255], [214, 228, 255], [255, 236, 214]]
  const spots = []
  for (let i = 0; i < 520; i++) {
    const milky = i > 250
    let a, d
    if (milky) {                    // a loose river of faint stars
      const t = r() * 2 - 1, off = (r() + r() + r() - 1.5) * W * 0.17
      const x = t * reach * 0.9, y = off + Math.sin(t * 3) * 20
      a = Math.atan2(y, x) + 0.9; d = Math.hypot(x, y)
    } else { a = r() * Math.PI * 2; d = Math.sqrt(r()) * reach * 0.9 }
    const big = Math.pow(r(), 7), size = milky ? 0.34 + r() * 0.32 : 0.5 + big * 1.2
    const x = px + Math.cos(a + turn) * d, y = py + Math.sin(a + turn) * d
    const c = tint[Math.floor(r() * 3)], low = 1 - smooth(horizon * 0.55, horizon * 0.98, y)
    if (x > 0 && x < W && y > 0 && y < horizon) spots.push([x, y, size, c, show * low * (milky ? 0.4 + r() * 0.4 : 0.5 + r() * 0.5), big])
  }
  for (const [x, y, s, c, a, big] of spots) {
    if (big > 0.45) pen.glow(x, y, s * 5, c, a * 0.35)
    pen.oval(x, y, s, s, c, a)
  }
}

// Where the sun and the moon hang. They stay under the clock and widgets on purpose.
export function skyPath(st) {
  const { W, horizon, skyTop } = st
  const d = st.day, at = (from, to) => (st.ms - from) / (to - from)
  let f
  if (d.polar || !d.sunrise) f = 0.5 + st.hours / 24
  else f = at(d.sunrise, d.sunset)
  const lift = (horizon - skyTop) * clamp(st.alt / Math.max(28, d.maxAlt), -0.3, 1)
  const sun = { x: W * lerp(0.2, 0.8, clamp(f, -0.15, 1.15)), y: horizon - 34 - lift * 0.86 }
  const night = st.hours > 0 ? st.hours - 6 : st.hours + 18           // 0 at about 18:00, 12 at 06:00
  const g = clamp(night / 12, 0, 1)
  const moon = { x: W * lerp(0.16, 0.84, g), y: lerp(horizon - 60, skyTop + 18, Math.sin(g * Math.PI)) }
  // In the southern half the sun crosses from right to left. The coast always does,
  // so that the evening sun goes down over the sea and not behind the cliff.
  if (st.lat < 0 || st.theme.scene === 'coast') { sun.x = W - sun.x; moon.x = W - moon.x }
  return { sun, moon }
}

export function drawSun(pen, st) {
  const air = AIR[st.kind], { sun } = st.path, { W, pal } = st
  const near = 1 - smooth(6, 30, st.alt)
  const up = smooth(-11, -1, st.alt)
  if (up > 0.01) {
    // Yellow light over blue sky turns green, so the glow pales as the sun climbs.
    const pale = smooth(2, 9, st.alt)
    pen.glow(sun.x, Math.min(sun.y, st.horizon - 10), W * lerp(0.42, 1.05, near), mix(pal.glow, [255, 218, 210], 0.25 + pale * 0.6), up * lerp(0.2, 0.78, near) * (1 - pale * 0.35) * (0.3 + 0.7 * air.sun), lerp(1, 0.62, near))
  }
  if (st.alt < -1.5 || air.sun === 0) return
  const disc = mix(pal.glow, [255, 253, 244], lerp(0.85, 0.55, near)), r = lerp(17, 23, near)
  pen.glow(sun.x, sun.y, r * 4.2, mix(pal.glow, [255, 236, 224], 0.75), 0.55 * air.sun)
  pen.oval(sun.x, sun.y, r, r, st.kind === 'fog' ? mix(pal.sky[2], [255, 255, 255], 0.6) : disc, st.kind === 'fog' ? 0.8 : air.sun)
}

export function drawMoon(pen, st) {
  const air = AIR[st.kind], show = clamp((-st.alt - 3) / 7, 0, 1) * (st.kind === 'cloudy' ? 0.9 : air.sun)
  const lit = (1 - Math.cos(st.moon * Math.PI * 2)) / 2
  if (show < 0.03 || lit < 0.02) return
  const { x, y } = st.path.moon, r = 19, c = [250, 246, 230]
  pen.glow(x, y, r * 6, mix(st.pal.sky[2], [226, 232, 250], 0.6), 0.34 * show * lit)
  pen.oval(x, y, r, r, mix(st.pal.sky[1], c, 0.2), show * show * 0.9)
  // The lit part: half a circle on the bright side, half an ellipse for the shadow line.
  const right = (st.moon < 0.5) === (st.lat >= 0) ? 1 : -1, k = Math.cos(st.moon * Math.PI * 2) * (st.moon < 0.5 ? 1 : 1)
  const pts = [], tilt = -0.42 * right
  for (let i = 0; i <= 28; i++) { const a = -Math.PI / 2 + Math.PI * i / 28; pts.push([Math.cos(a) * r * right, Math.sin(a) * r]) }
  for (let i = 28; i >= 0; i--) { const a = -Math.PI / 2 + Math.PI * i / 28; pts.push([Math.cos(a) * r * k * right, Math.sin(a) * r]) }
  const turn = ([a, b]) => [x + a * Math.cos(tilt) - b * Math.sin(tilt), y + a * Math.sin(tilt) + b * Math.cos(tilt)]
  pen.path([pts.map(turn)], c, show)
  if (lit > 0.4) for (const [a, b, s] of [[-5, -5, 4.4], [5, -1, 3], [-1, 6, 3.6], [7, 7, 1.8], [-9, 3, 2.2]]) { const q = turn([a, b]); pen.oval(q[0], q[1], s, s * 0.9, mix(c, [150, 160, 190], 0.5), 0.3 * show * smooth(0.4, 0.8, lit)) }
}

// One heap of cloud: a flat base, a bumpy top, three soft edges and a lit crown.
function cumulus(pen, r, x, y, w, base, top, alpha) {
  const h = w * (0.2 + r() * 0.09), puffs = [], n = 9 + Math.floor(r() * 5), peak = 0.3 + r() * 0.4
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), hump = Math.pow(Math.sin(Math.PI * clamp(t * 0.96 + 0.02 + (0.5 - peak) * Math.sin(Math.PI * t) * 0.6, 0, 1)), 0.8)
    const rad = w * (0.055 + 0.085 * hump) * (0.8 + r() * 0.45)
    puffs.push([x + (t - 0.5) * w * 0.86, y - h * hump * (0.55 + r() * 0.45), rad * 1.15, rad])
  }
  const belly = [x, y, w * 0.52, h * 0.2]
  const grow = (k, dy) => [...puffs, belly].map((p) => [p[0], p[1] + (dy || 0), p[2] * k, p[3] * k])
  pen.blobs(grow(1.2), base, alpha * 0.16)
  pen.blobs(grow(1.1), base, alpha * 0.26)
  pen.blobs(grow(1), base, alpha * 0.8)
  pen.blobs(puffs.map((p) => [p[0], p[1] - p[3] * 0.13, p[2] * 0.86, p[3] * 0.82]), mix(base, top, 0.5), alpha * 0.55)
  pen.blobs(puffs.map((p) => [p[0] + p[2] * 0.06, p[1] - p[3] * 0.27, p[2] * 0.62, p[3] * 0.56]), top, alpha * 0.55)
}
// Long thin streaks, high up.
function cirrus(pen, r, x, y, w, c, alpha) {
  for (let i = 0; i < 5; i++) {
    const l = w * (0.35 + r() * 0.65), cx = x + (r() - 0.5) * w * 0.5, cy = y + (i - 2) * 6 + r() * 4, t = 1.2 + r() * 2.6, up = [], down = []
    for (let k = 0; k <= 14; k++) { const u = k / 14, b = Math.sin(Math.PI * u), wave = Math.sin(u * 5 + i) * 2.4 - u * 7; up.push([cx + (u - 0.5) * l, cy + wave - t * b]); down.unshift([cx + (u - 0.5) * l, cy + wave + t * b * 0.7]) }
    pen.path([[...up, ...down]], c, alpha * (0.35 + r() * 0.4))
  }
}
function drifting(st, x, speed) { const span = st.W * 1.9, v = (x * span + st.ms / 3600000 * speed) % span; return (v + span) % span - st.W * 0.45 }
function cloudLight(st) { return mix(st.pal.cloud, st.pal.glow, 0.25 * smooth(-10, 0, st.alt) * (1 - smooth(8, 25, st.alt)) * (0.3 + AIR[st.kind].sun * 0.7)) }
// Drawn behind the sun and the moon, so a thin streak never cuts them into slices.
export function drawStreaks(pen, st) {
  const { W, horizon } = st, r = randomFrom(st.seed + 22), lit = cloudLight(st)
  for (let i = 0; i < 6; i++) cirrus(pen, r, drifting(st, r(), 5), lerp(horizon * 0.12, horizon * 0.72, i / 5) + r() * 20, W * (0.5 + r() * 0.5), lit, (st.kind === 'clear' ? 0.5 : 0.35) * (1 - AIR[st.kind].grey))
}
export function drawClouds(pen, st) {
  const { W, pal, horizon, skyTop } = st, air = AIR[st.kind], r = randomFrom(st.seed + 23), lit = cloudLight(st)
  const drift = (x, speed) => drifting(st, x, speed)
  const base = mix(pal.cloud, pal.sky[1], 0.5)
  if (air.cover > 0.85) {
    // A closed ceiling: rows of wide clouds, darker towards the top of the screen.
    const lid = mix(mix(pal.cloud, pal.sky[0], 0.6), [16, 22, 36], air.dark * 0.45)
    pen.gradient(0, 0, W, horizon * 0.86, [[0, lid, 0.94], [0.55, lid, 0.86], [1, lid, 0]], 4)
    for (let row = 0; row < 6; row++) {
      const y = lerp(horizon * 0.05, horizon * 0.66, row / 5), far = row / 5
      const c = mix(mix(pal.cloud, pal.sky[0], 0.72 - far * 0.3), [16, 22, 36], air.dark * (0.55 - far * 0.3))
      for (let i = 0; i < 4; i++) {
        const w = W * lerp(1.05, 0.55, far) * (0.8 + r() * 0.5)
        cumulus(pen, r, drift(r(), 9 - row), y + r() * 26, w, c, mix(c, pal.cloud, 0.34), 0.62)
      }
    }
  } else {
    const n = Math.round(air.cover * 13)
    for (let i = 0; i < n; i++) {
      const far = st.kind === 'clear' ? 0.6 + r() * 0.4 : r(), y = lerp(skyTop - 6, horizon - 66, far)
      cumulus(pen, r, drift((i + r() * 0.6) / Math.max(n, 1), 14 - far * 8), y, W * lerp(0.52, 0.2, far) * (0.75 + r() * 0.5), mix(base, pal.sky[2], far * 0.45), lit, lerp(0.92, 0.6, far))
    }
  }
}

// Low bands of mist, strongest at `y`.
export function mistBand(pen, st, y, h, alpha, c) {
  if (alpha < 0.02) return
  pen.gradient(0, y - h, st.W, h * 1.7, [[0, c, 0], [0.55, c, alpha], [0.7, c, alpha], [1, c, 0]], 4)
}
export function wisps(pen, st, y, count, alpha, c, salt) {
  const r = randomFrom(st.seed + salt), n = noise1(st.seed + salt)
  for (let i = 0; i < count; i++) {
    const w = st.W * (0.35 + r() * 0.7), span = st.W + w
    const x = ((r() * span + st.ms / 3600000 * (6 + r() * 6)) % span + span) % span - w / 2
    const yy = y + (r() - 0.5) * 34, t = 4 + r() * 8
    for (const k of [1.5, 1.1, 0.7]) {
      const up = [], down = []
      for (let j = 0; j <= 18; j++) { const u = j / 18, b = Math.pow(Math.sin(Math.PI * u), 0.8); up.push([x + (u - 0.5) * w, yy - t * b * k * (0.8 + 0.4 * n(u * 5 + i * 9))]); down.unshift([x + (u - 0.5) * w, yy + t * b * k * 0.55]) }
      pen.path([[...up, ...down]], c, alpha * 0.34)
    }
  }
}
