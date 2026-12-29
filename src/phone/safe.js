// Where the lock screen puts its own things. All numbers are points.
// Apple does not publish these positions: they are careful estimates with room to spare.
export const PHONES = [
  { w: 375, h: 667, scale: 2, home: true, names: 'iPhone SE (2nd, 3rd), 8, 7, 6s' },
  { w: 414, h: 736, scale: 3, home: true, names: 'iPhone 8 Plus, 7 Plus' },
  { w: 375, h: 812, scale: 3, names: 'iPhone 13 mini, 12 mini, 11 Pro, XS, X' },
  { w: 414, h: 896, scale: 2, names: 'iPhone 11, XR, 11 Pro Max, XS Max' },
  { w: 390, h: 844, scale: 3, names: 'iPhone 17e, 16e, 14, 13, 13 Pro, 12, 12 Pro' },
  { w: 393, h: 852, scale: 3, names: 'iPhone 16, 15, 15 Pro, 14 Pro' },
  { w: 402, h: 874, scale: 3, names: 'iPhone 18 Pro, 17, 17 Pro, 16 Pro' },
  { w: 420, h: 912, scale: 3, names: 'iPhone Air' },
  { w: 428, h: 926, scale: 3, names: 'iPhone 14 Plus, 13 Pro Max, 12 Pro Max' },
  { w: 430, h: 932, scale: 3, names: 'iPhone 16 Plus, 15 Plus, 15 Pro Max, 14 Pro Max' },
  { w: 440, h: 956, scale: 3, names: 'iPhone 18 Pro Max, 17 Pro Max, 16 Pro Max' }
]
export const EDGE = 26   // side margin for text

// Zones for a screen of w by h points. Sizes that are not in the list use the same rules.
export function safeAreas(w, h, widgets) {
  const known = PHONES.find((p) => p.w === w && p.h === h)
  const home = known ? !!known.home : h / w < 1.9
  const zone = (x, y, zw, zh) => ({ x, y, w: zw, h: zh })
  const clockEnd = Math.round(home ? h * 0.25 : Math.max(210, h * 0.25))
  const zones = { clock: zone(0, 0, w, clockEnd) }
  const row = home ? 84 : 92
  let bottom
  if (home) {
    bottom = h - 48                       // "Press home to open" and the page dots
    zones.hint = zone(0, bottom, w, 48)
  } else {
    bottom = h - 124
    zones.torch = zone(0, bottom, 112, 124)
    zones.camera = zone(w - 112, bottom, 112, 124)
    zones.hint = zone(0, h - 44, w, 44)   // the swipe bar
  }
  if (widgets === 'bottom' && !home) { zones.widgets = zone(0, bottom - row, w, row); bottom -= row }
  else zones.widgets = zone(0, clockEnd, w, row)
  const top = zones.widgets.y < h / 2 ? clockEnd + row : clockEnd
  return { zones, text: zone(EDGE, top, w - 2 * EDGE, bottom - 8 - top), known: !!known, home }
}
export function overlaps(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h }
