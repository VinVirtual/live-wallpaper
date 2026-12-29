// Puts one picture together: what time and weather it is, what to write, then every layer in order.
/* global DrawContext, Size, Rect, Font, Color, Image, Data */
import { clamp, contrast, ensureContrast, hashText, mix, parseHex, toHex } from './util.js'
import { hourAngle, moonPhase, nextSunEvent, sunAltitude, sunDay } from './sun.js'
import { paletteAt, phaseOf } from './phase.js'
import { cleanText, fitText, textWidth } from './text.js'
import { safeAreas } from './safe.js'
import { wordsFor } from './words.js'
import { drawClouds, drawMoon, drawSky, drawStars, drawStreaks, drawSun, skyPath, weatherPalette } from './sky.js'
import { PALETTES, SCENES } from './scenes.js'
import { drawAir } from './effects.js'
import { makePen } from './pen.js'

export const MIN_CONTRAST = 4.5   // WCAG AA for normal text
const WANT_CONTRAST = 7
const INK = [255, 251, 243]
export const MAX_NOTE = 220

// Calendar date and clock time at the place, whatever the phone's own time zone is.
export function localParts(ms, timezone) {
  const d = new Date(ms)
  if (timezone) {
    try {
      const f = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      const p = {}
      for (const x of f.formatToParts(d)) p[x.type] = Number(x.value)
      return { year: p.year, month: p.month, day: p.day, hour: p.hour % 24, minute: p.minute }
    } catch (e) { /* unknown zone: use the phone's clock */ }
  }
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes() }
}
export function clockText(ms, timezone, clock) {
  const { hour, minute } = localParts(ms, timezone), mm = String(minute).padStart(2, '0')
  if (clock === '12h') return (hour % 12 || 12) + ':' + mm + (hour < 12 ? ' am' : ' pm')
  return String(hour).padStart(2, '0') + ':' + mm
}
export function seasonOf(month, lat) {
  const names = ['winter', 'spring', 'summer', 'autumn']
  if (Math.abs(lat) < 23.5) return 'summer'           // no four seasons in the tropics
  return names[(Math.floor((month % 12) / 3) + (lat < 0 ? 2 : 0)) % 4]
}
// The first entry whose date range holds today. A range may run over New Year.
export function dateEntry(dates, month, day) {
  const now = month * 100 + day, num = (s) => { const [m, d] = s.split('-'); return Number(m) * 100 + Number(d) }
  return (dates || []).find((e) => { const a = num(e.from), b = num(e.to || e.from); return a <= b ? now >= a && now <= b : now >= a || now <= b }) || null
}
export function pickNote(notes, phase, kind, day) {
  const fits = notes.filter((n) => (!n.phases || n.phases.includes(phase)) && (!n.weather || (kind && n.weather.includes(kind))))
  const special = fits.filter((n) => n.phases || n.weather), pool = special.length ? special : fits
  return pool.length ? pool[((day % pool.length) + pool.length) % pool.length].text : ''
}

export function makeState(theme, ms, weather, screen, spoken) {
  const { lat, lon, timezone } = theme.place, date = localParts(ms, timezone)
  const alt = sunAltitude(ms, lat, lon), hours = hourAngle(ms, lon), phase = phaseOf(alt, hours)
  const kind = weather ? weather.kind : 'clear', entry = dateEntry(theme.dates, date.month, date.day)
  const words = wordsFor(theme.language, theme.strings)
  const dayNumber = Math.floor(Date.UTC(date.year, date.month - 1, date.day) / 86400000)
  const note = cleanText(spoken || (entry && entry.note) || pickNote(theme.notes, phase, weather && weather.kind, dayNumber), MAX_NOTE)
  const parts = []
  if (weather) parts.push(words[kind] + ' ' + weather.temp + '°')
  if (theme.sunTimes !== false) {
    const next = nextSunEvent(ms, lat, lon), polar = sunDay(ms, lat, lon).polar
    if (polar) parts.push(polar === 'day' ? words.polarDay : words.polarNight)
    else if (next) parts.push(words[next.kind] + ' ' + clockText(next.at, timezone, theme.clock))
  }
  const own = theme.palettes || {}, palettes = {}
  for (const p of Object.keys(PALETTES)) {
    const src = { ...PALETTES[p], ...(own[p] || {}) }
    palettes[p] = {}
    for (const k of Object.keys(src)) palettes[p][k] = k === 'sky' ? src.sky.map(parseHex) : parseHex(src[k])
  }
  const W = screen.w, H = screen.h, layout = theme.layout || {}, safe = safeAreas(W, H, layout.widgets || 'top')
  const st = {
    theme, ms, lat, lon, date, alt, hours, phase, kind, weather, W, H, safe, moon: moonPhase(ms), day: sunDay(ms, lat, lon),
    season: seasonOf(date.month, lat), effect: entry && entry.effect, seed: theme.seed === undefined ? hashText(theme.name) : theme.seed,
    pal: weatherPalette(paletteAt(palettes, alt, hours), kind), caption: parts.join('  ·  ')
  }
  st.whiteGround = st.season === 'winter' || kind === 'snow'
  placeText(st, note, theme.font || 'serif-italic', layout.lift || 0)
  st.skyTop = safe.zones.widgets.y < H / 2 ? safe.zones.widgets.y + safe.zones.widgets.h : safe.zones.clock.h + 8
  st.crest = Math.min(H * 0.71, st.text.y - 44)
  st.horizon = Math.min(H * 0.605, st.crest - H * 0.095)
  // The ground under the words is moved away from the ink until the words are easy to read.
  st.textBack = ensureContrast(mix(st.pal.land, st.whiteGround ? mix(st.pal.haze, [44, 66, 104], 0.7) : [0, 0, 0], st.whiteGround ? 0.42 : 0.08), INK, WANT_CONTRAST)
  st.path = skyPath(st)
  return st
}

function placeText(st, note, font, lift) {
  const area = st.safe.text, width = Math.min(area.w, 380), small = st.H < 700
  const fit = note ? fitText(note, font, small ? [18, 17, 16, 15] : [21, 20, 19, 18, 17, 16], width, 4) : { size: 0, lines: [], cut: false }
  let capSize = 13.5
  while (capSize > 10 && textWidth(st.caption, 'system', capSize) > width) capSize -= 0.5
  const line = Math.round(fit.size * 1.34 * 2) / 2, capH = st.caption ? Math.round(capSize * 1.4) : 0, gap = note && st.caption ? 9 : 0
  const h = fit.lines.length * line + gap + capH, room = area.h * 0.55
  const y = Math.round(area.y + area.h - h - clamp(lift, 0, Math.max(0, room - h)))
  st.text = { x: area.x + (area.w - width) / 2, y, w: width, h }
  st.words = [
    ...fit.lines.map((text, i) => ({ text, font, size: fit.size, x: st.text.x, y: y + i * line, w: width, h: line })),
    ...(st.caption ? [{ text: st.caption, font: 'system', size: capSize, x: st.text.x, y: y + fit.lines.length * line + gap, w: width, h: capH }] : [])
  ]
  st.cut = fit.cut
}

function drawArt(pen, st, z) {
  for (const a of st.theme.art || []) {
    if (a.z !== z || (a.phases && !a.phases.includes(st.phase)) || (a.weather && !a.weather.includes(st.kind))) continue
    const image = Image.fromData(Data.fromBase64String(a.data))
    if (!image) continue
    const s = pen.scale, w = st.W * a.width, h = w * a.ratio, x = st.W * a.x - w / 2, y = st.H * a.y - h
    pen.ctx.drawImageInRect(image, new Rect(x * s, y * s, w * s, h * s))
  }
}
// Front art may cover the ground, so the words get a plate dark enough for a pure white picture.
function plate(pen, st) {
  const front = (st.theme.art || []).some((a) => a.z === 'front')
  if (!front || !st.words.length) return
  const c = mix(st.textBack, [0, 0, 0], 0.4)
  let alpha = 0.5
  while (alpha < 0.96 && contrast(mix([255, 255, 255], c, alpha), captionInk(st)) < MIN_CONTRAST) alpha += 0.02
  const t = st.text, x0 = t.x - 12, y0 = t.y - 10, w = t.w + 24, h = t.h + 20, r = 18, pts = []
  for (const [cx, cy, from] of [[x0 + w - r, y0 + r, -90], [x0 + w - r, y0 + h - r, 0], [x0 + r, y0 + h - r, 90], [x0 + r, y0 + r, 180]]) {
    for (let i = 0; i <= 8; i++) { const a = (from + i * 11.25) * Math.PI / 180; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]) }
  }
  pen.path([pts], c, alpha)
}
function captionInk(st) { return mix(INK, st.textBack, 0.14) }

function phoneFont(kind, size) {
  if (kind === 'serif') return new Font('Georgia', size)
  if (kind === 'serif-italic') return new Font('Georgia-Italic', size)
  return Font.mediumSystemFont(size)
}
function drawWords(pen, st) {
  const { ctx, scale: s } = pen
  ctx.setTextAlignedCenter()
  for (const w of st.words) {
    ctx.setFont(phoneFont(w.font, w.size * s))
    ctx.setTextColor(new Color(toHex(w.font === 'system' ? captionInk(st) : INK), 1))
    // A little extra width: a line must never wrap a second time inside its box.
    ctx.drawTextInRect(w.text, new Rect((w.x - 12) * s, w.y * s, (w.w + 24) * s, (w.h + 6) * s))
  }
}

export function drawWallpaper(st, scale, withoutText) {
  const ctx = new DrawContext()
  ctx.size = new Size(Math.round(st.W * scale), Math.round(st.H * scale))
  ctx.respectScreenScale = false
  ctx.opaque = true
  const pen = makePen(ctx, scale)
  drawSky(pen, st); drawStars(pen, st); drawStreaks(pen, st); drawMoon(pen, st); drawSun(pen, st); drawClouds(pen, st)
  drawArt(pen, st, 'back')
  SCENES[st.theme.scene](pen, st)
  drawArt(pen, st, 'front')
  drawAir(pen, st)
  plate(pen, st)
  if (!withoutText) drawWords(pen, st)
  return ctx.getImage()
}
