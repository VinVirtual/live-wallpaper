// Mountains, trees, water and small details, as plain filled shapes.
import { clamp, lerp, mix, noise1, randomFrom } from './util.js'

// A mountain skyline. peaks: [x 0..1, height, half width]; returns [[x, y], ...] left to right.
export function ridge(W, base, peaks, rough, seed, step) {
  const n1 = noise1(seed), n2 = noise1(seed + 1), n3 = noise1(seed + 2), pts = []
  for (let x = -6; x <= W + 6; x += step || 3) {
    const u = x / W
    let h = 0
    for (const [px, ph, pw] of peaks) { const d = Math.abs(u - px) / pw; if (d < 1) h = Math.max(h, ph * Math.pow(1 - d, 1.12)) }
    h += rough * (n1(u * 7) * 0.55 + n2(u * 17) * 0.28 + (0.5 - Math.abs(n3(u * 38))) * 0.24)
    pts.push([x, base - Math.max(2, h)])
  }
  return pts
}
export function heightAt(line, x) {
  const step = line[1][0] - line[0][0], i = clamp((x - line[0][0]) / step, 0, line.length - 1.001), k = Math.floor(i)
  return lerp(line[k][1], line[k + 1][1], i - k)
}
export function closed(line, base) { return [...line, [line[line.length - 1][0], base], [line[0][0], base]] }

// The side of each peak that faces away from the light.
export function shadedFaces(line, base, side, seed, minHeight) {
  const r = randomFrom(seed), faces = [], reach = 9
  for (let i = reach; i < line.length - reach; i++) {
    const y = line[i][1]
    if (base - y < minHeight || line.slice(i - reach, i + reach + 1).some((p) => p[1] < y)) continue
    let j = i
    while (j + side > 0 && j + side < line.length - 1 && line[j + side][1] > line[j][1] - 1.6) j += side
    if (Math.abs(j - i) < 5) continue
    const edge = [], stepTo = side
    for (let k = i; k !== j; k += stepTo) edge.push(line[k])
    edge.push(line[j])
    // Down the crest line from the summit, then back up to the saddle: a face, not a slab.
    const drop = (base - y) * (0.62 + r() * 0.3), wide = Math.abs(line[j][0] - line[i][0]), spine = []
    for (let k = 1; k <= 10; k++) {
      const t = k / 10, sway = (r() - 0.5) * (base - y) * 0.05 * (k < 10 ? 1 : 0)
      spine.push([line[i][0] + side * wide * 0.62 * Math.pow(t, 1.35) + sway, lerp(y, y + drop, t)])
    }
    const end = spine[9], back = []
    for (let k = 1; k <= 5; k++) { const t = k / 6; back.push([lerp(line[j][0], end[0], t) + (r() - 0.5) * 5, lerp(line[j][1], end[1], t) + (r() - 0.3) * 6]) }
    faces.push([...edge, ...back, ...spine.reverse()])
    i += reach
  }
  return faces
}
// Snow from the skyline down to a ragged line.
export function snowCap(line, level, rag, seed) {
  const n = noise1(seed), m = noise1(seed + 5), low = []
  for (const [x, y] of line) {
    const teeth = Math.abs(n(x * 0.16)) * rag + Math.abs(m(x * 0.45)) * rag * 0.45
    low.push([x, Math.max(y, level + teeth - rag * 0.5)])
  }
  return [...line, ...low.reverse()]
}

// One conifer as a single outline. side: 0 whole tree, 1 or -1 only that half (for the lit edge).
export function pine(x, base, h, seed, side) {
  const r = randomFrom(seed), tiers = clamp(Math.round(h / 9), 5, 15), w = h * (0.17 + r() * 0.05), left = [], right = []
  for (let i = 0; i < tiers; i++) {
    const t = (i + 1) / tiers, y = base - h + h * 0.95 * Math.pow(t, 0.94), reach = w * Math.pow(t, 0.82)
    const inner = reach * 0.44, drop = h / tiers * 0.34
    const a = reach * (0.78 + r() * 0.4), b = reach * (0.78 + r() * 0.4)
    left.push([x - a, y + drop * r()], [x - inner, y - drop * 0.5])
    right.push([x + b, y + drop * r()], [x + inner, y - drop * 0.5])
  }
  const top = [x, base - h], stem = h * 0.016 + 0.4, foot = [[x + stem, base - h * 0.05], [x + stem, base + 2], [x - stem, base + 2], [x - stem, base - h * 0.05]]
  if (side === 1) return [top, ...right.slice(0, -1), [x + w * 0.12, base - h * 0.06]]
  if (side === -1) return [top, ...left.slice(0, -1), [x - w * 0.12, base - h * 0.06]]
  return [top, ...right.slice(0, -1), ...foot, ...left.slice(0, -1).reverse()]
}
// A round-headed tree for spring blossom and autumn leaves.
export function crown(x, base, h, seed) {
  const r = randomFrom(seed), out = []
  for (let i = 0; i < 11; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * h * 0.24; out.push([x + Math.cos(a) * d, base - h * 0.66 + Math.sin(a) * d * 1.15, h * (0.1 + r() * 0.07), h * (0.09 + r() * 0.06)]) }
  return out
}
export function forest(W, seed, count, from, to, baseAt, hMin, hMax) {
  const r = randomFrom(seed), n = noise1(seed + 3), trees = []
  for (let i = 0; i < count; i++) {
    const u = lerp(from, to, (i + r() * 0.9) / count), k = clamp(0.5 + n(u * 6) * 0.55 + (r() - 0.5) * 0.4, 0, 1)
    trees.push({ x: u * W, base: baseAt(u * W), h: lerp(hMin, hMax, k), seed: Math.floor(r() * 1e9), pick: r() })
  }
  return trees
}

// Still water: the sky upside down, then thin ripples.
export function drawWater(pen, st, top, bottom) {
  const { W, pal } = st, deep = mix(mix(pal.sky[0], pal.land, 0.45), pal.sky[1], 0.25)
  pen.gradient(0, top, W, bottom - top, [[0, mix(pal.sky[2], pal.haze, 0.22)], [0.4, mix(pal.sky[1], pal.haze, 0.2)], [1, deep]], 3)
}
export function mirrored(line, water, squash) { return line.map(([x, y]) => [x, water + (water - y) * squash]) }
export function ripples(pen, st, top, bottom, c, alpha, salt, near) {
  const r = randomFrom(st.seed + salt), rows = []
  for (let i = 0; i < 90; i++) {
    const t = Math.pow(r(), 1.3), y = lerp(top + 1, bottom, t), w = lerp(8, 60, t) * (0.4 + r()), x = near === undefined ? r() * st.W : near + (r() + r() - 1) * lerp(16, 64, t)
    rows.push([[x - w / 2, y], [x - w / 4, y - 0.35 - t * 0.5], [x + w / 4, y - 0.35 - t * 0.5], [x + w / 2, y], [x + w / 4, y + 0.3 + t * 0.5], [x - w / 4, y + 0.3 + t * 0.5]])
  }
  pen.path(rows.slice(0, 45), c, alpha)
  pen.path(rows.slice(45), c, alpha * 0.55)
}
// Grass along the top edge of a hill.
export function grass(line, seed, tall, skip) {
  const r = randomFrom(seed), out = []
  for (let x = line[0][0]; x < line[line.length - 1][0]; x += 1.5 + r() * 2.4) {
    if (skip && r() < skip) continue
    const y = heightAt(line, x), h = tall * (0.35 + r() * 0.8), lean = (r() - 0.45) * h * 0.7
    out.push([[x - 0.7, y + 2], [x + lean, y - h], [x + 0.8, y + 2]])
  }
  return out
}
