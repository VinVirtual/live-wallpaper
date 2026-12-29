// Which part of the day it is, from the height of the sun, and the colours that go with it.
import { clamp, lerp, mix, smooth } from './util.js'
import { SUNRISE_ALT, hourAngle, nearestNoon, sunAltitude, sunCrossing } from './sun.js'

export const PHASES = ['night', 'dawn', 'sunrise', 'morning', 'day', 'golden', 'dusk']
export const DARK_ALT = -9     // below this it is night
export const LOW_ALT = 7       // below this the light is warm
export const MIDDAY_HOURS = 2  // "day" starts this long before solar noon

// Boundaries belong to the later phase: at exactly sunrise it is already 'sunrise'.
export function phaseOf(alt, hours) {
  const rising = hours < 0
  if (alt < DARK_ALT) return 'night'
  if (alt < SUNRISE_ALT) return rising ? 'dawn' : 'dusk'
  if (alt < LOW_ALT) return rising ? 'sunrise' : 'golden'
  return rising && hours < -MIDDAY_HOURS ? 'morning' : 'day'
}
export function phaseAt(ms, lat, lon) { return phaseOf(sunAltitude(ms, lat, lon), hourAngle(ms, lon)) }

// The start time of each phase in the solar day around `ms`. Phases that do not happen are left out.
export function phaseTimes(ms, lat, lon) {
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
export function mixPalette(a, b, t) {
  const out = {}
  for (const k of Object.keys(a)) out[k] = k === 'sky' ? a.sky.map((c, i) => mix(c, b.sky[i], t)) : mix(a[k], b[k], t)
  return out
}
// Colours for this exact moment. They change smoothly, so a run at any time looks right.
export function paletteAt(palettes, alt, hours) {
  const pick = ([a, b, t]) => mixPalette(palettes[a], palettes[b], t)
  let up = pick(ramp(RISING, alt))
  up = mixPalette(up, palettes.day, smooth(-4.5, -1.5, hours) * clamp((alt - LOW_ALT) / 12, 0, 1))
  const down = pick(ramp(SETTING, alt))
  // Morning turns into evening around solar noon, and back around solar midnight.
  const h = Math.abs(hours), side = hours < 0 ? 0 : 1
  const w = h < 1 ? smooth(-1, 1, hours) : h > 11 ? lerp(side, 0.5, smooth(11, 12, h)) : side
  return mixPalette(up, down, w)
}
