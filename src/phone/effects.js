// Falling and flying things. Nothing is drawn where the text sits.
import { clamp, lerp, mix, randomFrom } from './util.js'

export const EFFECTS = ['petals', 'leaves', 'fireflies', 'fireworks', 'snow']

function clear(st, x, y, pad) { const t = st.text; return !(x > t.x - pad && x < t.x + t.w + pad && y > t.y - pad && y < t.y + t.h + pad) }

function rain(pen, st, heavy) {
  const r = randomFrom(st.seed + Math.floor(st.ms / 60000)), slant = heavy ? 0.3 : 0.16
  const c = mix(st.pal.cloud, [225, 236, 250], 0.55)
  for (const [n, len, width, a] of [[90, 12, 0.5, 0.26], [60, 22, 0.8, 0.3], [heavy ? 40 : 22, 38, 1.1, 0.3]]) {
    const drops = []
    for (let i = 0; i < n; i++) { const x = r() * st.W * 1.2, y = r() * st.H, l = len * (0.7 + r() * 0.6); if (clear(st, x, y, 8) && clear(st, x - l * slant, y + l, 8)) drops.push([[x, y], [x - l * slant, y + l]]) }
    pen.lines(drops, width, c, a)
  }
  const rings = []
  for (let i = 0; i < 26; i++) { const y = lerp(st.horizon + 8, st.crest - 4, r()), w = lerp(2, 8, (y - st.horizon) / 80); rings.push([r() * st.W, y, w]) }
  for (const [x, y, w] of rings) pen.lines([Array.from({ length: 13 }, (_, i) => [x + Math.cos(i / 6 * Math.PI) * w, y + Math.sin(i / 6 * Math.PI) * w * 0.28])], 0.5, c, 0.4)
}
function snow(pen, st, amount) {
  const r = randomFrom(st.seed + 301), c = mix([255, 255, 255], st.pal.sky[1], 0.1), t = st.ms / 60000
  for (const [n, size, a, speed] of [[110, 0.8, 0.6, 5], [60, 1.5, 0.75, 9], [22, 2.6, 0.7, 15]]) {
    for (let i = 0; i < n * amount; i++) {
      const x = r() * st.W + Math.sin(t * 0.3 + i) * 6, y = (r() * st.H + t * speed) % st.H, s = size * (0.6 + r() * 0.7)
      if (clear(st, x, y, 6)) { if (size > 2) pen.oval(x, y, s * 1.5, s * 1.5, c, a * 0.22); pen.oval(x, y, s, s, c, a) }
    }
  }
}
function lightning(pen, st) {
  const r = randomFrom(st.seed + 401 + Math.floor(st.ms / 3600000)), x0 = st.W * (0.2 + r() * 0.3), top = st.horizon - (st.horizon - st.skyTop) * 1.02
  const bolt = (x, y, end, spread) => { const p = [[x, y]]; while (y < end) { y += 7 + r() * 12; x += (r() - 0.5) * spread; p.push([x, Math.min(y, end)]) } return p }
  const main = bolt(x0, top, st.horizon - 26, 22), fork = main[Math.floor(main.length * 0.4)], side = bolt(fork[0], fork[1], fork[1] + 52, 26)
  const c = [236, 240, 255]
  pen.glow(x0, top + 26, st.W * 0.6, [176, 190, 240], 0.5, 1, true)
  for (const [w, a] of [[7, 0.1], [3.6, 0.22], [1.5, 1]]) pen.lines([main], w, c, a)
  pen.lines([side], 0.8, c, 0.85)
}
function tumble(pen, st, colors, shape) {
  const r = randomFrom(st.seed + 501), t = st.ms / 60000
  for (let i = 0; i < 42; i++) {
    const near = r(), s = lerp(1.6, 4.4, near), x = (r() * st.W + t * (3 + near * 5)) % (st.W + 20) - 10, y = st.skyTop * 0.4 + (r() * (st.H - st.skyTop * 0.4) + t * (2 + near * 4)) % (st.H - st.skyTop * 0.4)
    const a = r() * 6.3 + t * 0.2, flat = 0.35 + r() * 0.6, c = colors[Math.floor(r() * colors.length)]
    if (!clear(st, x, y, 8)) continue
    const p = shape.map(([u, v]) => { const m = u * s, n = v * s * flat; return [x + m * Math.cos(a) - n * Math.sin(a), y + m * Math.sin(a) + n * Math.cos(a)] })
    pen.path([p], mix(c, st.pal.land, 0.35 * clamp(-st.alt / 12, 0, 1)), 0.55 + near * 0.4)
  }
}
const PETAL = [[-1, 0], [-0.5, -0.6], [0.3, -0.62], [1, -0.2], [0.75, 0], [1, 0.2], [0.3, 0.62], [-0.5, 0.6]]
const LEAF = [[-1.3, 0], [-0.7, -0.55], [0.1, -0.62], [1.1, 0], [0.1, 0.62], [-0.7, 0.55]]

function fireflies(pen, st) {
  if (st.alt > 0) return
  const r = randomFrom(st.seed + 601), t = st.ms / 60000
  for (let i = 0; i < 34; i++) {
    const x = r() * st.W + Math.sin(t * 0.4 + i) * 8, y = lerp(st.horizon - 6, st.crest + 26, r()) + Math.cos(t * 0.3 + i * 2) * 5, on = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.5 + i * 1.7))
    if (!clear(st, x, y, 6)) continue
    pen.glow(x, y, 8, [214, 244, 120], 0.5 * on)
    pen.oval(x, y, 1.2, 1.2, [248, 255, 206], on)
  }
}
function fireworks(pen, st) {
  if (st.alt > -4) return
  const r = randomFrom(st.seed + 701 + Math.floor(st.ms / 600000)), hues = [[255, 214, 128], [255, 138, 128], [140, 208, 255], [206, 164, 255]]
  for (let k = 0; k < 4; k++) {
    const x = st.W * (0.16 + k * 0.22 + r() * 0.08), y = lerp(st.skyTop + 34, st.horizon - 90, r()), R = 30 + r() * 26, c = hues[k], rays = [], dots = []
    pen.glow(x, y, R * 1.7, c, 0.3)
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * Math.PI * 2 + r() * 0.1, len = R * (0.72 + r() * 0.3), p = []
      for (let j = 3; j <= 9; j++) { const u = j / 9; p.push([x + Math.cos(a) * len * u, y + Math.sin(a) * len * u + u * u * 7]) }
      rays.push(p); dots.push(p[p.length - 1])
    }
    pen.lines(rays, 0.8, c, 0.65)
    for (const [a, b] of dots) pen.oval(a, b, 1.1, 1.1, [255, 250, 232], 0.95)
  }
}

export function drawAir(pen, st) {
  if (st.kind === 'storm') { lightning(pen, st); rain(pen, st, true) }
  if (st.kind === 'rain') rain(pen, st, false)
  if (st.kind === 'snow') snow(pen, st, 1)
  else if (st.effect === 'snow') snow(pen, st, 0.6)
  if (st.effect === 'petals') tumble(pen, st, [[250, 206, 218], [255, 228, 234], [240, 172, 196]], PETAL)
  if (st.effect === 'leaves') tumble(pen, st, [[222, 140, 48], [200, 88, 42], [232, 184, 78]], LEAF)
  if (st.effect === 'fireflies') fireflies(pen, st)
  if (st.effect === 'fireworks') fireworks(pen, st)
}
