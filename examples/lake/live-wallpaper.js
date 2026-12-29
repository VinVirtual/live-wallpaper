// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: mountain;
//
// Made by live-wallpaper (MIT licence). Change the theme file and build again, not this file.
// Weather data by Open-Meteo.com, CC BY 4.0.

const THEME = {"name":"Mountain lake","scene":"lake","place":{"lat":60.39,"lon":5.32,"timezone":"Europe/Oslo"},"units":"celsius","clock":"24h","language":"en","strings":{},"weather":true,"sunTimes":true,"notes":[{"text":"The hills are patient. Walk slowly and look twice."},{"text":"Small steps still climb the mountain."},{"text":"Leave a little room in the day."},{"text":"Rain on the lake is a kind of applause.","weather":["rain"]},{"text":"The kettle is on. The road can wait.","weather":["snow","storm"]},{"text":"Enough for today. The light is still on.","phases":["night"]}],"dates":[{"from":"12-31","to":"01-01","note":"A clean page.","effect":"fireworks"},{"from":"05-01","to":"05-20","effect":"petals"},{"from":"06-20","to":"07-05","effect":"fireflies"},{"from":"10-05","to":"10-31","effect":"leaves"}],"palettes":{},"art":[],"layout":{},"font":"serif-italic","output":"base64","quality":"normal"}

// ---- util ----
// Small helpers: seeded random numbers, easing and colour maths. Colours are [r, g, b], 0 to 255.
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v }
function lerp(a, b, t) { return a + (b - a) * t }
function smooth(a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

function hashText(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
// The same seed always gives the same numbers, so the scenery never moves between two runs.
function randomFrom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Smooth 1D noise, -1 to 1.
function noise1(seed) {
  const r = randomFrom(seed), v = []
  for (let i = 0; i < 256; i++) v.push(r() * 2 - 1)
  return (x) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return lerp(v[i & 255], v[(i + 1) & 255], s) }
}

function parseHex(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) }
function toHex(c) { return '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('') }
function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)] }

// WCAG relative luminance and contrast ratio.
function luminance(c) {
  const f = (v) => { const s = clamp(v, 0, 255) / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4) }
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
// Moves a background colour away from the text colour until the contrast is reached.
function ensureContrast(back, text, wanted) {
  const target = luminance(text) > 0.4 ? [0, 0, 0] : [255, 255, 255]
  for (let i = 0; i <= 40; i++) { const c = mix(back, target, i / 40); if (contrast(c, text) >= wanted) return c }
  return target
}

// ---- sun ----
// Sun and moon, worked out on the phone. No network, no location permission.
// Low-precision solar formulas (Meeus, "Astronomical Algorithms", chapter 25). Everything is in
// UTC milliseconds, so daylight saving cannot shift it: only the printed clock time changes.
const DAY_MS = 86400000
const SUNRISE_ALT = -0.833   // upper edge of the sun on a flat horizon, with refraction
const TWILIGHT_ALT = -6      // civil twilight
const RAD = Math.PI / 180

function solar(ms) {
  const T = (ms / DAY_MS + 2440587.5 - 2451545) / 36525
  const L0 = 280.46646 + T * (36000.76983 + T * 0.0003032)
  const M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * RAD
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
  const C = Math.sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M) * (0.019993 - 0.000101 * T) + Math.sin(3 * M) * 0.000289
  const node = (125.04 - 1934.136 * T) * RAD
  const lon = (L0 + C - 0.00569 - 0.00478 * Math.sin(node)) * RAD
  const tilt = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(node)) * RAD
  const decl = Math.asin(Math.sin(tilt) * Math.sin(lon))
  const y = Math.tan(tilt / 2) ** 2, l = L0 * RAD
  const eot = 4 / RAD * (y * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * l) - 0.5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M))
  return { decl, eot }              // radians, minutes
}

// Hours since the nearest solar noon, -12 to 12.
function hourAngle(ms, lon) {
  const h = (ms % DAY_MS) / 3600000 + solar(ms).eot / 60 + lon / 15 - 12
  return h - 24 * Math.round(h / 24)
}
function sunAltitude(ms, lat, lon) {
  const { decl } = solar(ms), p = lat * RAD
  return Math.asin(Math.sin(p) * Math.sin(decl) + Math.cos(p) * Math.cos(decl) * Math.cos(hourAngle(ms, lon) * 15 * RAD)) / RAD
}
function nearestNoon(ms, lon) {
  let t = ms
  for (let i = 0; i < 3; i++) t -= hourAngle(t, lon) * 3600000
  return t
}
// When the sun passes `alt` before (dir -1) or after (dir 1) this noon. Null when it never does.
function sunCrossing(noon, lat, lon, alt, dir) {
  const p = clampLat(lat) * RAD
  let t = noon, cosH = 0
  for (let i = 0; i < 6; i++) {
    const { decl } = solar(t)
    cosH = (Math.sin(alt * RAD) - Math.sin(p) * Math.sin(decl)) / (Math.cos(p) * Math.cos(decl))
    const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD / 15
    t = noon + dir * H * 3600000 + (solar(noon).eot - solar(t).eot) * 60000
  }
  return cosH > 1 || cosH < -1 ? null : t
}
function clampLat(lat) { return Math.max(-89.9, Math.min(89.9, lat)) }

// The solar day around `ms`. polar is 'day' (sun never sets), 'night' (never rises) or null.
function sunDay(ms, lat, lon) {
  const noon = nearestNoon(ms, lon)
  const at = (alt, dir) => sunCrossing(noon, lat, lon, alt, dir)
  const sunrise = at(SUNRISE_ALT, -1), sunset = at(SUNRISE_ALT, 1)
  const maxAlt = sunAltitude(noon, lat, lon)
  const polar = sunrise !== null && sunset !== null ? null : maxAlt > SUNRISE_ALT ? 'day' : 'night'
  return { noon, sunrise: polar ? null : sunrise, sunset: polar ? null : sunset, dawn: at(TWILIGHT_ALT, -1), dusk: at(TWILIGHT_ALT, 1), maxAlt, polar }
}
// The next sunrise or sunset after `ms`, looking one day ahead. Null in polar day and night.
function nextSunEvent(ms, lat, lon) {
  const noon = nearestNoon(ms, lon)       // step from noon to noon: stepping from midnight can skip a day
  for (const d of [-1, 0, 1]) {
    const s = sunDay(noon + d * DAY_MS, lat, lon)
    if (s.sunrise !== null && s.sunrise > ms) return { kind: 'sunrise', at: s.sunrise }
    if (s.sunset !== null && s.sunset > ms) return { kind: 'sunset', at: s.sunset }
  }
  return null
}

// Moon age as a fraction of its cycle: 0 new, 0.25 first quarter, 0.5 full. Good to a few hours.
function moonPhase(ms) {
  const T = (ms / DAY_MS + 2440587.5 - 2451545) / 36525
  const D = 297.8501921 + 445267.1114034 * T, M = (357.5291092 + 35999.0502909 * T) * RAD
  const Mm = (134.9633964 + 477198.8675055 * T) * RAD, F = (93.272095 + 483202.0175233 * T) * RAD, d = D * RAD
  const diff = D + 6.289 * Math.sin(Mm) - 2.1 * Math.sin(M) + 1.274 * Math.sin(2 * d - Mm) + 0.658 * Math.sin(2 * d) + 0.214 * Math.sin(2 * Mm) - 0.114 * Math.sin(2 * F)
  return (((diff % 360) + 360) % 360) / 360
}

// ---- phase ----
// Which part of the day it is, from the height of the sun, and the colours that go with it.

const PHASES = ['night', 'dawn', 'sunrise', 'morning', 'day', 'golden', 'dusk']
const DARK_ALT = -9     // below this it is night
const LOW_ALT = 7       // below this the light is warm
const MIDDAY_HOURS = 2  // "day" starts this long before solar noon

// Boundaries belong to the later phase: at exactly sunrise it is already 'sunrise'.
function phaseOf(alt, hours) {
  const rising = hours < 0
  if (alt < DARK_ALT) return 'night'
  if (alt < SUNRISE_ALT) return rising ? 'dawn' : 'dusk'
  if (alt < LOW_ALT) return rising ? 'sunrise' : 'golden'
  return rising && hours < -MIDDAY_HOURS ? 'morning' : 'day'
}
function phaseAt(ms, lat, lon) { return phaseOf(sunAltitude(ms, lat, lon), hourAngle(ms, lon)) }

// The start time of each phase in the solar day around `ms`. Phases that do not happen are left out.
function phaseTimes(ms, lat, lon) {
  const noon = nearestNoon(ms, lon)
  const list = [
    ['dawn', sunCrossing(noon, lat, lon, DARK_ALT, -1)], ['sunrise', sunCrossing(noon, lat, lon, SUNRISE_ALT, -1)],
    ['morning', sunCrossing(noon, lat, lon, LOW_ALT, -1)], ['day', noon - MIDDAY_HOURS * 3600000],
    ['golden', sunCrossing(noon, lat, lon, LOW_ALT, 1) ?? noon], ['dusk', sunCrossing(noon, lat, lon, SUNRISE_ALT, 1) ?? noon],   // a low sun turns at noon
    ['night', sunCrossing(noon, lat, lon, DARK_ALT, 1)]
  ]
  // A start only counts if the phase really holds a moment later (short winter days have no 'morning').
  const out = list.filter(([p, t]) => t !== null && phaseAt(t + 30000, lat, lon) === p).map(([phase, at]) => ({ phase, at }))
  // In light nights the day begins at solar midnight with a phase that had no crossing of its own.
  const midnight = noon - 12 * 3600000 + 60000, first = phaseAt(midnight, lat, lon)
  return first === 'night' || out.some((p) => p.phase === first) ? out : [{ phase: first, at: midnight }, ...out]
}

const RISING = [[-13, 'night'], [-6, 'dawn'], [1.5, 'sunrise'], [15, 'morning']]
const SETTING = [[-13, 'night'], [-5, 'dusk'], [2.5, 'golden'], [16, 'day']]
function ramp(stops, alt) {
  if (alt <= stops[0][0]) return [stops[0][1], stops[0][1], 0]
  for (let i = 1; i < stops.length; i++) {
    if (alt <= stops[i][0]) return [stops[i - 1][1], stops[i][1], (alt - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])]
  }
  const last = stops[stops.length - 1][1]
  return [last, last, 0]
}
function mixPalette(a, b, t) {
  const out = {}
  for (const k of Object.keys(a)) out[k] = k === 'sky' ? a.sky.map((c, i) => mix(c, b.sky[i], t)) : mix(a[k], b[k], t)
  return out
}
// Colours for this exact moment. They change smoothly, so a run at any time looks right.
function paletteAt(palettes, alt, hours) {
  const pick = ([a, b, t]) => mixPalette(palettes[a], palettes[b], t)
  let up = pick(ramp(RISING, alt))
  up = mixPalette(up, palettes.day, smooth(-4.5, -1.5, hours) * clamp((alt - LOW_ALT) / 12, 0, 1))
  const down = pick(ramp(SETTING, alt))
  // Morning turns into evening around solar noon, and back around solar midnight.
  const h = Math.abs(hours), side = hours < 0 ? 0 : 1
  const w = h < 1 ? smooth(-1, 1, hours) : h > 11 ? lerp(side, 0.5, smooth(11, 12, h)) : side
  return mixPalette(up, down, w)
}

// ---- weather ----
// Weather from Open-Meteo: no key, no account. Never throws: the worst case is "no weather".

const WEATHERS = ['clear', 'cloudy', 'overcast', 'fog', 'rain', 'snow', 'storm']
const FRESH_MS = 20 * 60000        // reuse without asking again
const STALE_MS = 3 * 3600000       // still shown when the network fails
const TIMEOUT_S = 8

// WMO weather interpretation codes, as documented by Open-Meteo.
function weatherKind(code) {
  if (!Number.isInteger(code) || code < 0 || code > 99) return null
  if (code <= 1) return 'clear'
  if (code === 2) return 'cloudy'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return null
}
// Two decimals is about a kilometre: enough for weather, and it does not give away an address.
function weatherUrl(place, units) {
  return 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat.toFixed(2) + '&longitude=' + place.lon.toFixed(2) +
    '&current=temperature_2m,weather_code&temperature_unit=' + (units === 'fahrenheit' ? 'fahrenheit' : 'celsius')
}
function readWeather(json) {
  const c = json && json.current
  if (!c) return null
  const kind = weatherKind(c.weather_code), temp = c.temperature_2m
  if (!kind || typeof temp !== 'number' || !(temp > -130 && temp < 160)) return null
  return { kind, temp: Math.round(temp) }
}
function readCache(text, url, now) {
  try {
    const c = JSON.parse(text)
    const age = now - c.at
    if (c.url !== url || !(age >= -60000 && age <= STALE_MS)) return null
    if (!WEATHERS.includes(c.kind) || !Number.isInteger(c.temp)) return null
    return { kind: c.kind, temp: c.temp, age: Math.max(0, age) }
  } catch (e) { return null }
}
/* global FileManager, Request, Timer */
async function getWeather(theme, now) {
  if (!theme.weather) return null
  const url = weatherUrl(theme.place, theme.units)
  let files = null, path = '', cached = null
  try {
    files = FileManager.local()
    path = files.joinPath(files.cacheDirectory(), 'live-wallpaper-' + hashText(url) + '.json')
    if (files.fileExists(path)) cached = readCache(files.readString(path), url, now)
  } catch (e) { files = null }
  if (cached && cached.age <= FRESH_MS) return cached
  try {
    const req = new Request(url)
    req.timeoutInterval = TIMEOUT_S
    // timeoutInterval only counts idle time, so a slow trickle needs its own limit.
    const timer = new Timer()
    const limit = new Promise((done) => { timer.timeInterval = (TIMEOUT_S + 2) * 1000; timer.schedule(() => done(null)) })
    const json = await Promise.race([req.loadJSON(), limit])
    timer.invalidate()
    const status = req.response ? req.response.statusCode : 0
    const fresh = status === 200 ? readWeather(json) : null
    if (fresh) {
      try { if (files) files.writeString(path, JSON.stringify({ url, at: now, kind: fresh.kind, temp: fresh.temp })) } catch (e) { /* a full disk must not stop the picture */ }
      return fresh
    }
  } catch (e) { /* offline: fall through to the older answer */ }
  return cached
}

// ---- text ----
// Text fitting. Scriptable cannot measure text, so the script carries letter widths:
// one character per letter, (code - 48) * 0.02 em, rounded up, for U+0020 to U+017F.
// 'serif' is Georgia (measured from Gelasio, which has the same widths by design).
// 'system' is the iPhone system font, estimated from Inter with a margin.
const WIDTHS = {
  'serif': '<AEPOYT;CCHP>C>HOFLLLKMINM@@PPPH_RQPVQNUYDJSN_WUOUSLOVRaTONCHCPPIILGMHAJM??K?\\NKMLEFBMIUIIFFCFP000000000000000000000000000000000<ALOMOCII_IMP0_PEPIIIMI>=IIMeeeHRRRRRRaPQQQQDDDDVWUUUUUPUVVVVOOLIIIIIIUGHHHH????KNKKKKKPKMMMMILIRIRIRIPGPGPGPGVRVMQHQHQHQHQHUJUJUJUJYMYMD?D?D?D?D?^MJ?SKKN?N?NBNGN?WNWNWNNUMUKUKUKbYSESESELFLFLFLFOBOBOBVMVMVMVMVMVMaUOIONFNFNF?',
  'serif-italic': '<AEPOYT;CCHP>C>HOFLLLKMINMCCPPPH_RQPVQNUYDJSN_WUOUSLOVRaTONCHCPPIMLGMHAML??K?\\NKMLGFBMKYILFFCFP000000000000000000000000000000000<ALOMOCII_IMP0_NEPIIIMI>=IIMiiiHRRRRRRaPQQQQDDDDVWUUUUUPUVVVVOOKMMMMMMVGHHHH????LNKKKKKPKMMMMLLLRMRMRMPGPGPGPGVMVMQHQHQHQHQHUMUMUMUMYLYLD?D?D?D?D?^MJ?SKLN?N?NDNKN?WNWNWNMWMUKUKUKbZSGSGSGLFLFLFLFOBOBOBVMVMVMVMVMVMaYOLONFNFNF?',
  'system': '<<FOP\\O=@@IP<F<APCMOPMNKNN<<PPPKaRPTSNLUT<KQK\\TVOVPPOSR`QQO@A@GG=KMKMKAML;;J;[LLMMAIALKWJKID@DP000000000000000000000000000000000<<KNTK=KL]FLP0PDFPDD=ML<>=GLVWZKRRRRRRaTNNNN<<<<UTVVVVVPVSSSSQONKKKKKK\\KKKKK;;;;LLLLLLLPLLLLLKMKRKRKRKTKTKTKTKSRUMNKNKNKNKNKUMUMUMUMTLVL<;<;<;<;<;XFK;QJJK;K;KAKBM;TLTLTLNTLVLVLVLb_PAPAPAPIPIPIPIOAODOASLSLSLSLSLSL`WQKQOIOIOI>'
}
const MARGIN = { 'serif': 1.02, 'serif-italic': 1.02, 'system': 1.06 }

const WIDE = /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/
const ZERO = /^[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe00-\ufe0f]$/

// Splits text into units that must never be cut in half (emoji, letters with accents).
function clusters(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
  return Array.from(text)
}
function textWidth(text, font, size) {
  const table = WIDTHS[font] || WIDTHS.system
  let em = 0
  for (const c of clusters(text)) {
    const code = c.codePointAt(0)
    if (ZERO.test(c)) continue
    if (code >= 32 && code < 384) em += (table.charCodeAt(code - 32) - 48) * 0.02
    else if (code >= 0x2010 && code <= 0x2027) em += code === 0x2014 || code === 0x2026 ? 1 : 0.56
    else if (WIDE.test(c)) em += 1.02
    else if (code > 0xffff || c.length > 1) em += 1.3
    else em += 0.8
  }
  return em * size * (MARGIN[font] || 1.06)
}

function breakable(paragraph) {
  // Words, except that Chinese, Japanese and Korean may break between any two characters
  // but never put closing punctuation at the start of a line.
  const out = []
  for (const word of paragraph.split(/\s+/)) {
    if (!word) continue
    let first = true, run = ''
    for (const c of clusters(word)) {
      const closing = /^[、。，．！？：；」』）】〉》ー]/.test(c)
      if (WIDE.test(c) && !closing) { if (run) { out.push({ text: run, space: first }); first = false } run = c }
      else if (WIDE.test(run.slice(-1)) && !closing) { out.push({ text: run, space: first }); first = false; run = c }
      else run += c
    }
    if (run) out.push({ text: run, space: first })
  }
  return out
}
function fill(paragraph, font, size, width) {
  const lines = []
  let line = ''
  const push = () => { if (line) lines.push(line); line = '' }
  for (const part of breakable(paragraph)) {
    const joined = line ? line + (part.space ? ' ' : '') + part.text : part.text
    if (textWidth(joined, font, size) <= width) { line = joined; continue }
    push()
    if (textWidth(part.text, font, size) <= width) { line = part.text; continue }
    for (const c of clusters(part.text)) {          // one very long word, such as a link
      if (line && textWidth(line + c, font, size) > width) push()
      line += c
    }
  }
  push()
  return lines
}
function wrapText(text, font, size, width) {
  return text.split('\n').flatMap((p) => {
    const lines = fill(p, font, size, width)
    if (lines.length < 2) return lines
    // Even out the lines: the narrowest width that still needs the same number of lines.
    let lo = width * 0.5, hi = width
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (fill(p, font, size, m).length > lines.length) lo = m; else hi = m }
    return fill(p, font, size, hi)
  })
}
// The largest size that fits. When even the smallest does not, the last line ends in an ellipsis.
function fitText(text, font, sizes, width, maxLines) {
  let last = null
  for (const size of sizes) {
    const lines = wrapText(text, font, size, width)
    if (lines.length <= maxLines) return { size, lines, cut: false }
    last = { size, lines }
  }
  const lines = last.lines.slice(0, maxLines)
  let tail = clusters(lines[maxLines - 1])
  while (tail.length && textWidth(tail.join('') + '…', font, last.size) > width) tail = tail.slice(0, -1)
  lines[maxLines - 1] = tail.join('').replace(/[\s,.;:]+$/, '') + '…'
  return { size: last.size, lines, cut: true }
}
// Drops characters that could break the layout or hide text: controls and direction overrides.
function cleanText(value, max) {
  if (typeof value !== 'string') return ''
  const t = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim()
  const c = clusters(t)
  return c.length > max ? c.slice(0, max - 1).join('') + '…' : t
}

// ---- safe ----
// Where the lock screen puts its own things. All numbers are points.
// Apple does not publish these positions: they are careful estimates with room to spare.
const PHONES = [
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
const EDGE = 26   // side margin for text

// Zones for a screen of w by h points. Sizes that are not in the list use the same rules.
function safeAreas(w, h, widgets) {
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
function overlaps(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h }

// ---- words ----
// The few words the picture needs. A theme can replace any of them with "strings".
const KEYS = ['clear', 'cloudy', 'overcast', 'fog', 'rain', 'snow', 'storm', 'sunrise', 'sunset', 'polarDay', 'polarNight']
const LIST = {
  en: 'Clear|Partly cloudy|Overcast|Fog|Rain|Snow|Thunderstorm|Sunrise|Sunset|The sun stays up|The sun stays down',
  es: 'Despejado|Parcialmente nublado|Nublado|Niebla|Lluvia|Nieve|Tormenta|Amanecer|Atardecer|El sol no se pone|El sol no sale',
  fr: 'Ciel dégagé|Éclaircies|Couvert|Brouillard|Pluie|Neige|Orage|Lever|Coucher|Le soleil ne se couche pas|Le soleil ne se lève pas',
  de: 'Klar|Teils bewölkt|Bedeckt|Nebel|Regen|Schnee|Gewitter|Sonnenaufgang|Sonnenuntergang|Die Sonne geht nicht unter|Die Sonne geht nicht auf',
  pt: 'Céu limpo|Parcialmente nublado|Nublado|Nevoeiro|Chuva|Neve|Trovoada|Nascer do sol|Pôr do sol|O sol não se põe|O sol não nasce',
  it: 'Sereno|Parzialmente nuvoloso|Coperto|Nebbia|Pioggia|Neve|Temporale|Alba|Tramonto|Il sole non tramonta|Il sole non sorge',
  nl: 'Helder|Half bewolkt|Bewolkt|Mist|Regen|Sneeuw|Onweer|Zonsopkomst|Zonsondergang|De zon gaat niet onder|De zon komt niet op',
  id: 'Cerah|Cerah berawan|Berawan|Kabut|Hujan|Salju|Badai petir|Matahari terbit|Matahari terbenam|Matahari tidak terbenam|Matahari tidak terbit',
  ms: 'Cerah|Separa berawan|Mendung|Kabus|Hujan|Salji|Ribut petir|Matahari terbit|Matahari terbenam|Matahari tidak terbenam|Matahari tidak terbit',
  ja: '晴れ|晴れ時々曇り|曇り|霧|雨|雪|雷雨|日の出|日の入り|太陽は沈みません|太陽は昇りません',
  zh: '晴|多云|阴|雾|雨|雪|雷雨|日出|日落|太阳不落|太阳不升'
}
const LANGUAGES = Object.keys(LIST)
const STRING_KEYS = KEYS
function wordsFor(language, own) {
  const list = (LIST[language] || LIST.en).split('|'), out = {}
  KEYS.forEach((k, i) => { out[k] = own && own[k] ? own[k] : list[i] })
  return out
}

// ---- pen ----
// A thin layer over Scriptable's DrawContext. Everything outside this file draws in points.
/* global Color, Rect, Point, Path */

function makePen(ctx, scale) {
  const px = (v) => v * scale
  const color = (c, a) => new Color(toHex(c), a === undefined ? 1 : clamp(a, 0, 1))
  const visible = (a) => a === undefined || a > 0.003
  const pen = {
    ctx,
    scale,
    // Filled rectangle on whole pixels, so neighbouring strips leave no seam.
    rect(x, y, w, h, c, a) {
      if (!visible(a)) return
      const x0 = Math.round(px(x)), y0 = Math.round(px(y))
      ctx.setFillColor(color(c, a))
      ctx.fillRect(new Rect(x0, y0, Math.round(px(x + w)) - x0, Math.round(px(y + h)) - y0))
    },
    oval(cx, cy, rx, ry, c, a) {
      if (!visible(a)) return
      ctx.setFillColor(color(c, a))
      ctx.fillEllipse(new Rect(px(cx - rx), px(cy - ry), px(rx * 2), px(ry * 2)))
    },
    path(shapes, c, a) {            // shapes: lists of [x, y], all in one colour and one fill
      if (!visible(a) || !shapes.length) return
      const p = new Path()
      for (const s of shapes) { p.addLines(s.map((q) => new Point(px(q[0]), px(q[1])))); p.closeSubpath() }
      ctx.addPath(p)
      ctx.setFillColor(color(c, a))
      ctx.fillPath()
    },
    blobs(ovals, c, a) {            // [cx, cy, rx, ry] joined into one shape, so overlaps do not show
      if (!visible(a) || !ovals.length) return
      const p = new Path()
      for (const o of ovals) p.addEllipse(new Rect(px(o[0] - o[2]), px(o[1] - o[3]), px(o[2] * 2), px(o[3] * 2)))
      ctx.addPath(p)
      ctx.setFillColor(color(c, a))
      ctx.fillPath()
    },
    lines(list, width, c, a) {      // open lines, one stroke
      if (!visible(a) || !list.length) return
      const p = new Path()
      for (const l of list) p.addLines(l.map((q) => new Point(px(q[0]), px(q[1]))))
      ctx.addPath(p)
      ctx.setStrokeColor(color(c, a))
      ctx.setLineWidth(px(width))
      ctx.strokePath()
    },
    // Vertical gradient. stops: [[position 0 to 1, colour, alpha], ...]
    gradient(x, y, w, h, stops, step) {
      const n = Math.max(1, Math.round(px(h) / (step || 4)))
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        let j = 1
        while (j < stops.length - 1 && t > stops[j][0]) j++
        const a = stops[j - 1], b = stops[j]
        const f = clamp((t - a[0]) / ((b[0] - a[0]) || 1), 0, 1), e = f * f * (3 - 2 * f)
        const k = a[2] === undefined ? undefined : a[2] + (b[2] - a[2]) * e
        pen.rect(x, y + h * i / n, w, h / n, mix(a[1], b[1], e), k)
      }
    },
    // Soft light: rings that add up to `strength` in the middle. fine: smaller steps, for light on a dark sky.
    glow(cx, cy, r, c, strength, squash, fine) {
      if (strength < 0.02) return
      // Rings fainter than about 2% shift the colour, because each one is rounded to whole steps.
      const total = -Math.log(1 - clamp(strength, 0, 0.98)), n = clamp(Math.round(total / (strength > 0.35 && !fine ? 0.03 : 0.021)), 4, 60), each = 1 - Math.exp(-total / n)
      for (let i = 0; i < n; i++) { const k = Math.pow(1 - i / n, 1.7); pen.oval(cx, cy, r * k, r * k * (squash || 1), c, each) }
    }
  }
  return pen
}

// ---- sky ----
// Sky, stars, sun, moon and clouds. Shared by every scene.

// What each weather does to the light and the air, 0 to 1.
const AIR = {
  clear: { cover: 0.16, grey: 0, dark: 0, mist: 0.12, sun: 1 },
  cloudy: { cover: 0.55, grey: 0.12, dark: 0.02, mist: 0.16, sun: 0.85 },
  overcast: { cover: 1, grey: 0.55, dark: 0.12, mist: 0.3, sun: 0 },
  fog: { cover: 0, grey: 0.5, dark: 0, mist: 1, sun: 0.35 },
  rain: { cover: 1, grey: 0.6, dark: 0.26, mist: 0.5, sun: 0 },
  snow: { cover: 0.9, grey: 0.5, dark: 0.04, mist: 0.55, sun: 0 },
  storm: { cover: 1, grey: 0.55, dark: 0.45, mist: 0.4, sun: 0 }
}
const SLATE = [96, 112, 132]

function weatherPalette(p, kind) {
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

function drawSky(pen, st) {
  const { W, pal, horizon } = st
  pen.gradient(0, 0, W, horizon + 4, [[0, pal.sky[0]], [0.52, pal.sky[1]], [1, pal.sky[2]]], 3)
}

function drawStars(pen, st) {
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
function skyPath(st) {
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

function drawSun(pen, st) {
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

function drawMoon(pen, st) {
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
function drawStreaks(pen, st) {
  const { W, horizon } = st, r = randomFrom(st.seed + 22), lit = cloudLight(st)
  for (let i = 0; i < 6; i++) cirrus(pen, r, drifting(st, r(), 5), lerp(horizon * 0.12, horizon * 0.72, i / 5) + r() * 20, W * (0.5 + r() * 0.5), lit, (st.kind === 'clear' ? 0.5 : 0.35) * (1 - AIR[st.kind].grey))
}
function drawClouds(pen, st) {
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
function mistBand(pen, st, y, h, alpha, c) {
  if (alpha < 0.02) return
  pen.gradient(0, y - h, st.W, h * 1.7, [[0, c, 0], [0.55, c, alpha], [0.7, c, alpha], [1, c, 0]], 4)
}
function wisps(pen, st, y, count, alpha, c, salt) {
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

// ---- land ----
// Mountains, trees, water and small details, as plain filled shapes.

// A mountain skyline. peaks: [x 0..1, height, half width]; returns [[x, y], ...] left to right.
function ridge(W, base, peaks, rough, seed, step) {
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
function heightAt(line, x) {
  const step = line[1][0] - line[0][0], i = clamp((x - line[0][0]) / step, 0, line.length - 1.001), k = Math.floor(i)
  return lerp(line[k][1], line[k + 1][1], i - k)
}
function closed(line, base) { return [...line, [line[line.length - 1][0], base], [line[0][0], base]] }

// The side of each peak that faces away from the light.
function shadedFaces(line, base, side, seed, minHeight) {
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
function snowCap(line, level, rag, seed) {
  const n = noise1(seed), m = noise1(seed + 5), low = []
  for (const [x, y] of line) {
    const teeth = Math.abs(n(x * 0.16)) * rag + Math.abs(m(x * 0.45)) * rag * 0.45
    low.push([x, Math.max(y, level + teeth - rag * 0.5)])
  }
  return [...line, ...low.reverse()]
}

// One conifer as a single outline. side: 0 whole tree, 1 or -1 only that half (for the lit edge).
function pine(x, base, h, seed, side) {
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
function crown(x, base, h, seed) {
  const r = randomFrom(seed), out = []
  for (let i = 0; i < 11; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * h * 0.24; out.push([x + Math.cos(a) * d, base - h * 0.66 + Math.sin(a) * d * 1.15, h * (0.1 + r() * 0.07), h * (0.09 + r() * 0.06)]) }
  return out
}
function forest(W, seed, count, from, to, baseAt, hMin, hMax) {
  const r = randomFrom(seed), n = noise1(seed + 3), trees = []
  for (let i = 0; i < count; i++) {
    const u = lerp(from, to, (i + r() * 0.9) / count), k = clamp(0.5 + n(u * 6) * 0.55 + (r() - 0.5) * 0.4, 0, 1)
    trees.push({ x: u * W, base: baseAt(u * W), h: lerp(hMin, hMax, k), seed: Math.floor(r() * 1e9), pick: r() })
  }
  return trees
}

// Still water: the sky upside down, then thin ripples.
function drawWater(pen, st, top, bottom) {
  const { W, pal } = st, deep = mix(mix(pal.sky[0], pal.land, 0.45), pal.sky[1], 0.25)
  pen.gradient(0, top, W, bottom - top, [[0, mix(pal.sky[2], pal.haze, 0.22)], [0.4, mix(pal.sky[1], pal.haze, 0.2)], [1, deep]], 3)
}
function mirrored(line, water, squash) { return line.map(([x, y]) => [x, water + (water - y) * squash]) }
function ripples(pen, st, top, bottom, c, alpha, salt, near) {
  const r = randomFrom(st.seed + salt), rows = []
  for (let i = 0; i < 90; i++) {
    const t = Math.pow(r(), 1.3), y = lerp(top + 1, bottom, t), w = lerp(8, 60, t) * (0.4 + r()), x = near === undefined ? r() * st.W : near + (r() + r() - 1) * lerp(16, 64, t)
    rows.push([[x - w / 2, y], [x - w / 4, y - 0.35 - t * 0.5], [x + w / 4, y - 0.35 - t * 0.5], [x + w / 2, y], [x + w / 4, y + 0.3 + t * 0.5], [x - w / 4, y + 0.3 + t * 0.5]])
  }
  pen.path(rows.slice(0, 45), c, alpha)
  pen.path(rows.slice(45), c, alpha * 0.55)
}
// Grass along the top edge of a hill.
function grass(line, seed, tall, skip) {
  const r = randomFrom(seed), out = []
  for (let x = line[0][0]; x < line[line.length - 1][0]; x += 1.5 + r() * 2.4) {
    if (skip && r() < skip) continue
    const y = heightAt(line, x), h = tall * (0.35 + r() * 0.8), lean = (r() - 0.45) * h * 0.7
    out.push([[x - 0.7, y + 2], [x + lean, y - h], [x + 0.8, y + 2]])
  }
  return out
}

// ---- scenes ----
// The scenes. Each one draws everything between the sky and the text.

const PALETTES = {
  night: { sky: ['#060a1c', '#101c40', '#2b3f6e'], glow: '#6f8ac8', haze: '#1d2c52', land: '#070d19', cloud: '#33436e', light: '#ffcf7d' },
  dawn: { sky: ['#1a2452', '#5b558f', '#eda695'], glow: '#ffb58c', haze: '#5d5a88', land: '#11172b', cloud: '#a287ae', light: '#ffcf7d' },
  sunrise: { sky: ['#35568f', '#c093a6', '#ffcf9a'], glow: '#ffd890', haze: '#8d82a2', land: '#1a2233', cloud: '#ffcdb4', light: '#ffd58c' },
  morning: { sky: ['#2f70b2', '#7fb6da', '#f0e6d2'], glow: '#fff1c8', haze: '#8babc4', land: '#15332f', cloud: '#ffffff', light: '#ffe3ae' },
  day: { sky: ['#2465ae', '#5fa6d8', '#cfe9f2'], glow: '#fffbe4', haze: '#7fa8c4', land: '#14362f', cloud: '#ffffff', light: '#ffe3ae' },
  golden: { sky: ['#34548c', '#c98d8c', '#ffc97a'], glow: '#ffc465', haze: '#9c7d88', land: '#221f2d', cloud: '#ffd3a4', light: '#ffd58c' },
  dusk: { sky: ['#12193f', '#5a4080', '#ee8070'], glow: '#ff8f68', haze: '#4e4072', land: '#0e1124', cloud: '#87608f', light: '#ffcf7d' }
}
const SNOW = [238, 243, 250], AUTUMN = [[214, 132, 44], [196, 92, 40], [226, 172, 66]], BLOSSOM = [[244, 190, 204], [250, 214, 220], [232, 160, 184]]

// Colours of things under the present light.
function lightOn(st, c) {
  const day = smooth(-9, 12, st.alt), warm = (1 - smooth(6, 22, st.alt)) * smooth(-8, 0, st.alt)
  const lit = mix(mix(st.pal.land, st.pal.haze, 0.55), c, lerp(0.16, 0.86, day))
  return mix(lit, st.pal.glow, warm * 0.22 * AIR[st.kind].sun)
}
function sunSide(st) { const s = st.alt > -8 ? st.path.sun.x : st.path.moon.x; return s < st.W / 2 ? -1 : 1 }

function mountain(pen, st, line, base, c, opt) {
  const side = -sunSide(st)
  pen.path([closed(line, base)], c)
  if (opt.snow !== undefined) {
    const white = mix(lightOn(st, SNOW), c, 0.1)
    pen.path([snowCap(line, opt.snow, opt.rag, opt.seed + 9)], white, opt.white)
  }
  pen.path(shadedFaces(line, base, side, opt.seed + 4, opt.min), mix(c, st.pal.sky[0], 0.5), opt.shade)
}
function trees(pen, list, c, lit, side, litAlpha) {
  for (let i = 0; i < list.length; i += 24) pen.path(list.slice(i, i + 24).map((t) => pine(t.x, t.base, t.h, t.seed, 0)), c)
  if (lit) for (let i = 0; i < list.length; i += 24) pen.path(list.slice(i, i + 24).map((t) => pine(t.x, t.base, t.h, t.seed, side)), lit, litAlpha)
}

// The near hill. Text sits on it, so its colour is chosen for contrast, not for looks alone.
function foreground(pen, st, bump) {
  const { W, H, crest, pal, textBack } = st, side = sunSide(st)
  const line = ridge(W, crest + 14, bump, 5, st.seed + 70, 4)
  const turf = lightOn(st, st.season === 'autumn' ? [140, 112, 62] : [84, 122, 70])
  const rim = mix(mix(pal.land, st.whiteGround ? pal.haze : turf, 0.42), pal.glow, 0.06 * AIR[st.kind].sun)
  const white = st.whiteGround ? 0.62 : 0
  const top = mix(rim, lightOn(st, SNOW), white)
  pen.path(grass(line, st.seed + 71, st.whiteGround ? 5 : 9, 0.1), mix(top, pal.land, 0.35))
  pen.path([closed(line, H + 2)], top)
  const from = st.text.y - 34
  pen.gradient(0, from, W, 28, [[0, st.textBack, 0], [1, textBack, 1]], 2)
  pen.rect(0, from + 28, W, H - from - 28, textBack)
  // A darker rise below the words, behind the torch and camera buttons.
  const low = st.text.y + st.text.h + 10, night = mix(textBack, [0, 0, 0], 0.3)
  if (H - low > 40) {
    const rise = ridge(W, low + 44, [[0, 34, 0.55], [1, 26, 0.5]], 4, st.seed + 76, 4)
    pen.path(grass(rise, st.seed + 77, 15, 0.25), mix(textBack, night, 0.7))
    pen.path([closed(rise, H + 2)], night)
    pen.gradient(0, low + 60, W, H - low - 60, [[0, night, 0], [1, mix(night, [0, 0, 0], 0.45), 1]], 4)
  }
  return { line, side, top }
}
function flowers(pen, st, line, colors, count) {
  const r = randomFrom(st.seed + 74)
  for (let i = 0; i < count; i++) {
    const x = r() * st.W, y = heightAt(line, x) + 1 + r() * 12, s = 0.9 + r() * 0.9
    if (y < st.text.y - 6) pen.oval(x, y - 3, s, s, lightOn(st, colors[i % colors.length]), 0.9)
  }
}

function cabin(pen, st, x, base, s) {
  const { pal } = st, wall = mix(lightOn(st, [128, 82, 56]), pal.land, 0.25), dark = mix(wall, pal.land, 0.6)
  const roof = st.whiteGround ? lightOn(st, SNOW) : mix(lightOn(st, [92, 60, 58]), pal.land, 0.35)
  const lamp = clamp(1 - smooth(-3, 9, st.alt) + (AIR[st.kind].dark > 0.1 ? 0.7 : 0), 0, 1)
  const q = (a, b) => [x + a * s, base + b * s]
  if (lamp > 0.1) pen.glow(x - 2 * s, base - 5 * s, 30 * s, pal.light, 0.4 * lamp)
  pen.path([[q(-11, 0), q(-11, -9), q(5, -9), q(5, 0)]], wall)
  pen.path([[q(5, 0), q(5, -9), q(9.5, -15), q(14, -9), q(14, 0)]], dark)
  pen.lines([1.8, 3.6, 5.4, 7.2].map((v) => [q(-11, -v), q(5, -v)]), 0.35, dark, 0.6)
  pen.path([[q(6, -20), q(6, -13), q(3.4, -13), q(3.4, -20)]], dark)
  pen.path([[q(-13, -8.2), q(-8.5, -16), q(9.5, -16), q(5, -8.2)]], roof)
  pen.path([[q(9.5, -16), q(15.4, -8.2), q(14.4, -8.2), q(9, -15)]], mix(roof, dark, 0.45))
  const glass = mix(mix(pal.sky[1], dark, 0.35), pal.light, lamp)
  for (const [a, b, w, h] of [[-9, -6.8, 3.4, 3.4], [-0.6, -6.8, 3.4, 3.4], [8.2, -7, 2.8, 3.4]]) {
    pen.path([[q(a, b), q(a + w, b), q(a + w, b + h), q(a, b + h)]], glass)
    pen.lines([[q(a + w / 2, b), q(a + w / 2, b + h)], [q(a, b + h / 2), q(a + w, b + h / 2)]], 0.4, dark)
  }
  pen.path([[q(-4.6, 0), q(-4.6, -6), q(-1.8, -6), q(-1.8, 0)]], dark)
  // Smoke on cold or dark days, drifting with the hour.
  if (st.whiteGround || st.alt < 4) {
    const wave = st.ms / 3600000
    for (let i = 0; i < 9; i++) { const t = i / 9; pen.oval(x + (4.7 + Math.sin(t * 5 + wave * 2) * 2.4 * t + t * 9) * s, base - (21 + t * 24) * s, (1.1 + t * 3.4) * s, (1 + t * 2.4) * s, mix(pal.cloud, pal.sky[2], 0.4), 0.3 * (1 - t)) }
  }
  return lamp
}

function lake(pen, st) {
  const { W, H, pal, horizon, crest, skyTop } = st, air = AIR[st.kind], tall = horizon - skyTop, sd = st.seed
  const haze = mix(pal.haze, pal.sky[2], 0.3 + air.mist * 0.25), side = sunSide(st)
  const cold = st.season === 'winter' || st.kind === 'snow'
  const l1 = ridge(W, horizon, [[0.05, tall * 0.5, 0.42], [0.36, tall * 0.36, 0.3], [0.92, tall * 0.56, 0.4]], tall * 0.09, sd + 1, 3)
  const l2 = ridge(W, horizon, [[0.55, tall * 0.8, 0.36], [0.4, tall * 0.53, 0.3], [0.73, tall * 0.58, 0.3], [0.86, tall * 0.4, 0.3]], tall * 0.11, sd + 5, 2.5)
  const l3 = ridge(W, horizon, [[-0.04, tall * 0.46, 0.46], [0.22, tall * 0.25, 0.26]], tall * 0.07, sd + 9, 3)
  const l4 = ridge(W, horizon, [[1.06, tall * 0.4, 0.5], [0.74, tall * 0.17, 0.3]], tall * 0.06, sd + 13, 3)
  const c1 = mix(haze, pal.sky[1], 0.12), c2 = mix(pal.haze, pal.land, 0.26), c3 = mix(pal.haze, pal.land, 0.46), c4 = mix(pal.haze, pal.land, 0.6)
  const mist = mix(pal.sky[2], pal.cloud, 0.35)
  mountain(pen, st, l1, horizon, c1, { snow: horizon - tall * (cold ? 0.12 : 0.36), rag: tall * 0.1, seed: sd + 1, white: 0.4, shade: 0.2, min: tall * 0.25 })
  mistBand(pen, st, horizon - tall * 0.1, tall * 0.34, 0.25 + air.mist * 0.55, mist)
  mountain(pen, st, l2, horizon, c2, { snow: horizon - tall * (cold ? 0.16 : st.season === 'summer' ? 0.52 : 0.42), rag: tall * 0.17, seed: sd + 5, white: 0.9, shade: 0.42, min: tall * 0.3 })
  mistBand(pen, st, horizon - tall * 0.03, tall * 0.3, 0.3 + air.mist * 0.5, mist)
  if (st.kind === 'fog') mistBand(pen, st, horizon - tall * 0.3, tall * 0.55, 0.5, mist)
  // Two wooded shoulders in front of the big mountain.
  for (const [line, c, salt, from, to] of [[l3, c3, 20, -0.02, 0.5], [l4, c4, 21, 0.45, 1.02]]) {
    pen.path([closed(line, horizon)], c)
    const f = forest(W, sd + salt, 90, from, to, (x) => lerp(heightAt(line, x), horizon, 0.03) + 3, 6, 13)
    trees(pen, f, c, null)
    const inner = forest(W, sd + salt + 30, 80, from, to, (x) => lerp(heightAt(line, x), horizon, 0.45) + 3, 7, 13)
    trees(pen, inner, mix(c, pal.land, 0.22), cold ? lightOn(st, SNOW) : null, side, 0.25)
  }
  mistBand(pen, st, horizon - 1, tall * 0.2, 0.2 + air.mist * 0.55, mist)

  // Water, with everything above it upside down and squeezed.
  drawWater(pen, st, horizon, crest + 30)
  const wet = (c, k) => mix(c, mix(pal.sky[1], pal.land, 0.4), k)
  pen.path([closed(mirrored(l1, horizon, 0.5), horizon)], wet(c1, 0.3), 0.55)
  pen.path([closed(mirrored(l2, horizon, 0.5), horizon)], wet(c2, 0.25), 0.75)
  pen.path([closed(mirrored(l3, horizon, 0.62), horizon)], wet(c3, 0.2), 0.85)
  pen.path([closed(mirrored(l4, horizon, 0.62), horizon)], wet(c4, 0.2), 0.85)
  const shore = forest(W, sd + 24, 58, 0.5, 1.04, () => horizon + 2.5, 12, 30).filter((t) => Math.abs(t.x / W - 0.735) > 0.062)
  const shore2 = forest(W, sd + 25, 34, -0.04, 0.3, () => horizon + 2, 10, 24)
  const near = mix(pal.land, pal.haze, 0.2)
  pen.path([...shore, ...shore2].map((t) => pine(t.x, horizon, t.h, t.seed, 0).map(([x, y]) => [x, horizon + (horizon - y) * 0.72 + 3])), wet(near, 0.18), 0.8)
  ripples(pen, st, horizon + 3, crest + 20, mix(pal.sky[2], pal.cloud, 0.4), 0.2, 40)
  // A lit path on the water under the sun or the moon.
  const moonUp = st.alt < -6, spot = moonUp ? st.path.moon : st.path.sun
  const shine = moonUp ? 0.5 * (1 - Math.cos(st.moon * 2 * Math.PI)) / 2 : smooth(-5, 1, st.alt)
  ripples(pen, st, horizon + 2, crest + 18, mix(pal.glow, [255, 255, 255], 0.35), 0.62 * shine * air.sun, 41, spot.x)
  // Shoreline
  const bank = [[W * 0.46, horizon + 1], [W * 0.56, horizon - 1], [W * 0.75, horizon - 3], [W * 1.02, horizon - 5], [W * 1.02, horizon + 5], [W * 0.8, horizon + 5.5], [W * 0.6, horizon + 3]]
  const bank2 = [[-4, horizon - 3], [W * 0.2, horizon - 1], [W * 0.33, horizon + 1.4], [W * 0.18, horizon + 3.6], [-4, horizon + 5]]
  const ground = cold ? mix(near, lightOn(st, SNOW), 0.55) : near
  trees(pen, [...shore, ...shore2], near, cold ? lightOn(st, SNOW) : mix(near, pal.glow, 0.5), side, cold ? 0.55 : 0.34 * (0.25 + air.sun) * smooth(-9, 3, st.alt))
  const leafy = forest(W, sd + 26, 7, 0.5, 1, () => horizon + 2, 12, 19)
  if (st.season === 'autumn' || st.season === 'spring') for (const t of leafy) {
    if (Math.abs(t.x / W - 0.735) < 0.07) continue
    const c = lightOn(st, (st.season === 'autumn' ? AUTUMN : BLOSSOM)[Math.floor(t.pick * 3)]), o = crown(t.x, t.base, t.h, t.seed)
    pen.blobs(o.map(([a, b, d, e]) => [a, horizon + (horizon - b) * 0.72 + 3, d, e * 0.72]), wet(c, 0.4), 0.5)
    pen.blobs(o, mix(c, pal.land, 0.3)); pen.blobs(o.slice(0, 6).map(([a, b, d, e]) => [a + side * 1.2, b - 1.4, d * 0.7, e * 0.7]), c, 0.8)
  }
  pen.path([bank, bank2], ground)
  const lamp = cabin(pen, st, W * 0.735, horizon + 1, 1.12)
  if (lamp > 0.1) ripples(pen, st, horizon + 7, crest + 6, pal.light, 0.42 * lamp, 42, W * 0.728)
  // A little jetty
  const wood = mix(near, lightOn(st, [150, 120, 92]), 0.3)
  pen.path([[[W * 0.64, horizon + 4], [W * 0.66, horizon + 4], [W * 0.625, horizon + 15], [W * 0.595, horizon + 15]]], wood)
  pen.lines([[[W * 0.6, horizon + 15], [W * 0.6, horizon + 19]], [[W * 0.622, horizon + 15], [W * 0.622, horizon + 19]]], 0.9, wood)
  if (air.mist > 0.1) wisps(pen, st, horizon + 5, 7, 0.16 + air.mist * 0.4, mist, 50)

  const { line, top } = foreground(pen, st, [[0.05, 26, 0.5], [0.98, 20, 0.42]])
  if (st.season === 'spring') flowers(pen, st, line, BLOSSOM, 40)
  if (st.season === 'summer') flowers(pen, st, line, [[250, 226, 130], [255, 250, 240], [190, 160, 226]], 40)
  const big = H * 0.2, body = mix(pal.land, [0, 0, 0], 0.12), rimLight = cold ? lightOn(st, SNOW) : mix(top, pal.glow, 0.3)
  const frame = [[-0.02, 1.22, 1], [0.105, 0.86, 2], [0.2, 0.55, 3], [0.025, 0.66, 4], [0.985, 0.9, 5], [0.885, 0.6, 6], [1.045, 1.12, 7]]
    .map(([u, k, i]) => ({ x: u * W, base: heightAt(line, u * W) + 7, h: big * k, seed: sd + 80 + i }))
  trees(pen, frame, body, rimLight, side, cold ? 0.5 : 0.3)
}

function coast(pen, st) {
  const { W, H, pal, horizon: h0, crest, skyTop } = st, air = AIR[st.kind], sd = st.seed, side = sunSide(st)
  const horizon = h0 - (h0 - skyTop) * 0.06, tall = horizon - skyTop, cold = st.season === 'winter' || st.kind === 'snow'
  const mist = mix(pal.sky[2], pal.cloud, 0.35)
  const far = ridge(W, horizon, [[0.1, tall * 0.17, 0.22], [0.24, tall * 0.11, 0.2]], tall * 0.025, sd + 1, 3)
  const mid = ridge(W, horizon, [[-0.02, tall * 0.21, 0.2]], tall * 0.03, sd + 2, 3)
  pen.path([closed(far.filter((p) => p[0] < W * 0.45), horizon)], mix(pal.haze, pal.sky[2], 0.45))
  pen.path([closed(mid.filter((p) => p[0] < W * 0.2), horizon)], mix(pal.haze, pal.sky[2], 0.15))
  drawWater(pen, st, horizon, crest + 40)
  mistBand(pen, st, horizon + 2, tall * 0.18, 0.2 + air.mist * 0.6, mist)
  const rough = st.kind === 'storm' ? 1 : st.kind === 'rain' ? 0.6 : 0.3
  ripples(pen, st, horizon + 3, crest + 30, mix(pal.sky[0], pal.land, 0.4), 0.3, 43)
  ripples(pen, st, horizon + 3, crest + 30, mix(pal.sky[2], pal.cloud, 0.5), 0.22 + rough * 0.2, 40)
  const moonUp = st.alt < -6, spot = moonUp ? st.path.moon : st.path.sun
  const shine = moonUp ? (1 - Math.cos(st.moon * 2 * Math.PI)) / 4 : smooth(-5, 1, st.alt)
  ripples(pen, st, horizon + 2, crest + 26, mix(pal.glow, [255, 255, 255], 0.35), 0.75 * shine * air.sun, 41, spot.x)
  // A small sail, moving along the horizon during the day.
  if (st.alt > -4 && air.dark < 0.2) {
    const x = W * (0.12 + 0.34 * clamp(0.5 + st.hours / 16, 0, 1)), y = horizon + 9, c = mix(lightOn(st, [250, 248, 240]), pal.sky[2], 0.12)
    pen.path([[[x, y - 1], [x, y - 17], [x + 7.6, y - 2]], [[x - 1, y - 2], [x - 1, y - 14], [x - 6, y - 2]]], c)
    pen.path([[[x - 8, y - 0.6], [x + 9, y - 0.6], [x + 6.4, y + 2.4], [x - 6, y + 2.4]]], mix(pal.land, pal.haze, 0.2))
    pen.path([[[x - 5, y + 3.4], [x + 6, y + 3.4], [x + 1, y + 13]]], c, 0.25)
  }
  if (air.mist > 0.1) wisps(pen, st, horizon + 14, 7, 0.14 + air.mist * 0.42, mist, 50)
  // Headland: a cliff on the right with layered rock.
  const cap = tall * 0.34, rock = mix(lightOn(st, [126, 108, 96]), pal.land, 0.34), foot = crest + 26, r = randomFrom(sd + 60)
  const topLine = ridge(W, horizon, [[1.02, cap * 1.12, 0.66], [0.8, cap, 0.3]], 3, sd + 61, 3).filter((p) => p[0] > W * 0.615)
  const face = [[W * 0.5, foot], [W * 0.525, horizon + 26], [W * 0.555, horizon + 6], [W * 0.585, horizon - cap * 0.35]]
  const cliff = [...face, ...topLine, [W + 6, foot]]
  pen.path([cliff], rock)
  const shade = mix(rock, pal.land, 0.55)
  // Beds of rock that follow the edge of the cliff, then a few deep gullies.
  const edgeAt = (y) => { let i = 0; while (i < face.length - 2 && face[i + 1][1] > y) i++; const [a, b] = [face[i], face[i + 1]]; return lerp(a[0], b[0], clamp((a[1] - y) / (a[1] - b[1]), 0, 1)) }
  for (let i = 0; i < 15; i++) {
    const y = lerp(horizon - cap * 0.3, foot, (i + r() * 0.5) / 15), x0 = edgeAt(y) + 1 + r() * W * 0.16, x1 = x0 + W * (0.08 + r() * 0.24), h = 1.6 + r() * 3.4
    pen.path([[[x0, y], [lerp(x0, x1, 0.4), y + 1.4], [x1, y + 3.4], [lerp(x0, x1, 0.6), y + 2.2 + h], [x0 + 4, y + h]]], i % 3 ? shade : mix(rock, pal.glow, 0.3), i % 3 ? 0.42 : 0.36)
  }
  for (let i = 0; i < 6; i++) {
    const x = W * (0.63 + i * 0.068) + r() * 8, y = heightAt(topLine, x) + 6, d = 40 + r() * 60, w = 5 + r() * 7
    pen.path([[[x, y], [x + w, y + 4], [x + w * 0.7, y + d * 0.4], [x + w * 1.1, y + d * 0.66], [x + w * 0.2, y + d], [x + w * 0.1, y + d * 0.5]]], shade, 0.5)
  }
  // The side away from the light, and the wet dark foot of the rock.
  if (side < 0) pen.path([[[W * 0.86, heightAt(topLine, W * 0.86) + 5], [W + 6, heightAt(topLine, W) + 5], [W + 6, foot], [W * 0.78, foot], [W * 0.83, horizon + 16]]], shade, 0.4)
  else pen.path([[...face, [W * 0.63, horizon - cap * 0.28], [W * 0.6, horizon + 18], [W * 0.585, foot]]], shade, 0.45)
  pen.gradient(W * 0.52, foot - 26, W * 0.5, 30, [[0, shade, 0], [1, pal.land, 0.6]], 3)
  const turf = cold ? mix(lightOn(st, SNOW), pal.land, 0.2) : lightOn(st, st.season === 'autumn' ? [150, 126, 66] : [92, 128, 70])
  pen.path([[...topLine, ...topLine.map(([x, y], i) => [x, y + 5 + ((i * 7) % 5)]).reverse()]], mix(turf, pal.land, 0.18))
  pen.path(grass(topLine, sd + 62, 3.4, 0.2), mix(turf, pal.land, 0.3))
  // Foam where the sea meets the rock
  const foam = mix(lightOn(st, [255, 255, 255]), pal.sky[2], 0.2)
  for (let i = 0; i < 16; i++) { const t = r(), y = lerp(horizon + 12, foot, t), x = lerp(W * 0.54, W * 0.5, t) - r() * (10 + rough * 26); pen.oval(x, y, 5 + r() * 12, 0.9 + r() * (1 + rough * 2), foam, 0.55) }

  lighthouse(pen, st, W * 0.765, heightAt(topLine, W * 0.765) + 3, tall * 0.0068, side)
  const { line } = foreground(pen, st, [[0.02, 30, 0.6], [1, 12, 0.4]])
  const blades = mix(mix(pal.land, pal.haze, 0.18), turf, 0.3)
  pen.path(grass(line, sd + 90, 24, 0.45), blades, 0.9)
  pen.path(grass(line, sd + 91, 15, 0.3), mix(blades, pal.glow, 0.25 * AIR[st.kind].sun), 0.8)
  if (st.season === 'spring' || st.season === 'summer') flowers(pen, st, line, st.season === 'spring' ? BLOSSOM : [[236, 120, 140], [255, 250, 240], [250, 214, 120]], 44)
  return { H }
}
function lighthouse(pen, st, x, base, s, side) {
  const { pal } = st, white = mix(lightOn(st, [250, 246, 238]), pal.land, 0.06), red = mix(lightOn(st, [204, 70, 56]), pal.land, 0.1), dark = mix(pal.land, [0, 0, 0], 0.1)
  const lamp = clamp(1 - smooth(-4, 5, st.alt) + (st.kind === 'fog' || AIR[st.kind].dark > 0.1 ? 0.8 : 0), 0, 1)
  const q = (a, b) => [x + a * s, base + b * s], half = (b) => lerp(6.4, 4.1, -b / 48)
  const topY = base - 54 * s
  if (lamp > 0.05) {
    const turn = st.ms / 3600000 * 1.3
    for (const way of [0, Math.PI]) {
      const a = Math.sin(turn) * 0.16 + 0.05 + way, len = st.W * 1.1
      for (const [w, k] of [[0.11, 0.1], [0.07, 0.12], [0.035, 0.16]]) pen.path([[[x, topY], [x + Math.cos(a - w) * len, topY + Math.sin(a - w) * len], [x + Math.cos(a + w) * len, topY + Math.sin(a + w) * len]]], pal.light, k * lamp)
    }
    pen.glow(x, topY, 34 * s, pal.light, 0.6 * lamp, 1, st.alt < -8)
  }
  pen.path([[q(10, 0), q(10, -9), q(15, -14), q(20, -9), q(24, -9), q(24, 0)]], mix(white, dark, 0.2))
  pen.path([[q(8, -9), q(14, -15.5), q(25, -15.5), q(26, -9)]], red)
  pen.path([[q(17, -6.6), q(20, -6.6), q(20, -3.6), q(17, -3.6)]], mix(dark, pal.light, lamp))
  for (let i = 0; i < 6; i++) { const a = -48 * i / 6, b = -48 * (i + 1) / 6; pen.path([[q(-half(a), a), q(half(a), a), q(half(b), b), q(-half(b), b)]], i % 2 ? red : white) }
  pen.path([[q(-half(0) * side, 0), q(-half(0) * side * 0.1, 0), q(-half(-48) * side * 0.1, -48), q(-half(-48) * side, -48)]], dark, 0.26)
  pen.path([[q(-6, -48), q(6, -48), q(6, -49.6), q(-6, -49.6)]], dark)
  pen.path([[q(-3.4, -49.6), q(3.4, -49.6), q(3.4, -57), q(-3.4, -57)]], mix(mix(pal.sky[2], dark, 0.3), mix(pal.light, [255, 255, 255], 0.5), lamp))
  pen.lines([[q(-1.2, -49.6), q(-1.2, -57)], [q(1.2, -49.6), q(1.2, -57)]], 0.5, dark)
  pen.path([[q(-4.6, -57), q(4.6, -57), q(0, -63)]], red)
  pen.oval(...q(0, -63.6), 1 * s, 1 * s, dark)
}
const SCENES = { lake, coast }

// ---- effects ----
// Falling and flying things. Nothing is drawn where the text sits.

const EFFECTS = ['petals', 'leaves', 'fireflies', 'fireworks', 'snow']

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

function drawAir(pen, st) {
  if (st.kind === 'storm') { lightning(pen, st); rain(pen, st, true) }
  if (st.kind === 'rain') rain(pen, st, false)
  if (st.kind === 'snow') snow(pen, st, 1)
  else if (st.effect === 'snow') snow(pen, st, 0.6)
  if (st.effect === 'petals') tumble(pen, st, [[250, 206, 218], [255, 228, 234], [240, 172, 196]], PETAL)
  if (st.effect === 'leaves') tumble(pen, st, [[222, 140, 48], [200, 88, 42], [232, 184, 78]], LEAF)
  if (st.effect === 'fireflies') fireflies(pen, st)
  if (st.effect === 'fireworks') fireworks(pen, st)
}

// ---- compose ----
// Puts one picture together: what time and weather it is, what to write, then every layer in order.
/* global DrawContext, Size, Rect, Font, Color, Image, Data */

const MIN_CONTRAST = 4.5   // WCAG AA for normal text
const WANT_CONTRAST = 7
const INK = [255, 251, 243]
const MAX_NOTE = 220

// Calendar date and clock time at the place, whatever the phone's own time zone is.
function localParts(ms, timezone) {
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
function clockText(ms, timezone, clock) {
  const { hour, minute } = localParts(ms, timezone), mm = String(minute).padStart(2, '0')
  if (clock === '12h') return (hour % 12 || 12) + ':' + mm + (hour < 12 ? ' am' : ' pm')
  return String(hour).padStart(2, '0') + ':' + mm
}
function seasonOf(month, lat) {
  const names = ['winter', 'spring', 'summer', 'autumn']
  if (Math.abs(lat) < 23.5) return 'summer'           // no four seasons in the tropics
  return names[(Math.floor((month % 12) / 3) + (lat < 0 ? 2 : 0)) % 4]
}
// The first entry whose date range holds today. A range may run over New Year.
function dateEntry(dates, month, day) {
  const now = month * 100 + day, num = (s) => { const [m, d] = s.split('-'); return Number(m) * 100 + Number(d) }
  return (dates || []).find((e) => { const a = num(e.from), b = num(e.to || e.from); return a <= b ? now >= a && now <= b : now >= a || now <= b }) || null
}
function pickNote(notes, phase, kind, day) {
  const fits = notes.filter((n) => (!n.phases || n.phases.includes(phase)) && (!n.weather || (kind && n.weather.includes(kind))))
  const special = fits.filter((n) => n.phases || n.weather), pool = special.length ? special : fits
  return pool.length ? pool[((day % pool.length) + pool.length) % pool.length].text : ''
}

function makeState(theme, ms, weather, screen, spoken) {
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

function drawWallpaper(st, scale, withoutText) {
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

// ---- main ----
// The part that runs on the phone.
/* global Device, Script, args, config, Data, FileManager, QuickLook, THEME */

// Pixels drawn, by theme "quality". Shortcuts gives an app little memory, and a canvas takes 4 bytes
// a pixel, so the normal picture is a little smaller than the screen and iOS scales it up.
const QUALITY = { light: 1300000, normal: 2200000, full: 1320 * 2868 }

function screenOf(resolution, scale, maxPixels) {
  const w = Math.min(resolution.width, resolution.height), h = Math.max(resolution.width, resolution.height)
  if (!(w > 0) || !(h > 0) || !(scale > 0)) return screenOf({ width: 1179, height: 2556 }, 3, maxPixels)
  return { w: w / scale, h: h / scale, scale: scale * Math.min(1, Math.sqrt(maxPixels / (w * h))) }
}

async function main() {
  const now = Date.now(), screen = screenOf(Device.screenResolution(), Device.screenScale(), QUALITY[THEME.quality])
  const weather = await getWeather(THEME, now)
  // Text handed over by the shortcut replaces the note for this run.
  const spoken = typeof args.shortcutParameter === 'string' ? args.shortcutParameter : ''
  const image = drawWallpaper(makeState(THEME, now, weather, screen, spoken), screen.scale)
  if (config.runsInApp) { await QuickLook.present(image, true); Script.complete(); return }
  const jpeg = Data.fromJPEG(image)
  if (THEME.output === 'file') {
    const files = FileManager.iCloud(), path = files.joinPath(files.documentsDirectory(), 'live-wallpaper.jpg')
    files.write(path, jpeg)
    Script.setShortcutOutput(path)
  } else Script.setShortcutOutput(jpeg.toBase64String())
  Script.complete()
}

await main()
