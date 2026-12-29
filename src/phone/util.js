// Small helpers: seeded random numbers, easing and colour maths. Colours are [r, g, b], 0 to 255.
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v }
export function lerp(a, b, t) { return a + (b - a) * t }
export function smooth(a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export function hashText(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
// The same seed always gives the same numbers, so the scenery never moves between two runs.
export function randomFrom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Smooth 1D noise, -1 to 1.
export function noise1(seed) {
  const r = randomFrom(seed), v = []
  for (let i = 0; i < 256; i++) v.push(r() * 2 - 1)
  return (x) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return lerp(v[i & 255], v[(i + 1) & 255], s) }
}

export function parseHex(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) }
export function toHex(c) { return '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('') }
export function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)] }

// WCAG relative luminance and contrast ratio.
export function luminance(c) {
  const f = (v) => { const s = clamp(v, 0, 255) / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4) }
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
// Moves a background colour away from the text colour until the contrast is reached.
export function ensureContrast(back, text, wanted) {
  const target = luminance(text) > 0.4 ? [0, 0, 0] : [255, 255, 255]
  for (let i = 0; i <= 40; i++) { const c = mix(back, target, i / 40); if (contrast(c, text) >= wanted) return c }
  return target
}
