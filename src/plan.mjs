// Which Shortcuts automations cover the day. Apple's "Time of Day" trigger offers sunrise and sunset
// with fixed steps before and after, and those move with the seasons by themselves.
import { phaseTimes } from './phone/phase.js'
import { sunDay } from './phone/sun.js'

const STEPS = [15, 30, 45, 60, 120, 180, 240]
const label = (m) => m < 60 ? `${m} minutes` : m === 60 ? '1 hour' : `${m / 60} hours`
export function suggestAutomations(ms, lat, lon, clock) {
  const s = sunDay(ms, lat, lon)
  if (s.polar) return ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'].map((t) => `Time of Day at ${t} (no sunrise or sunset on this day)`)
  const start = Object.fromEntries(phaseTimes(ms, lat, lon).map((p) => [p.phase, p.at]))
  // The step that lands inside the phase, as close to its start as Apple's list allows.
  const after = (base, at) => STEPS.find((m) => base + m * 60000 >= at)
  const before = (base, at) => [...STEPS].reverse().find((m) => base - m * 60000 >= at)
  const out = [], add = (t, p) => out.push(`${t}, for "${p}"`)
  const dawn = start.dawn && before(s.sunrise, start.dawn)
  if (dawn) add(`Sunrise, ${label(dawn)} before`, 'dawn')
  add('Sunrise', 'sunrise')
  const morning = start.morning && after(s.sunrise, start.morning)
  if (morning && s.sunrise + morning * 60000 < start.day) add(`Sunrise, ${label(morning)} after`, 'morning')
  if (start.day) add(`Time of Day at 12:00 (the sun is highest at ${clock(s.noon)})`, 'day')
  const golden = start.golden && before(s.sunset, start.golden)
  if (golden) add(`Sunset, ${label(golden)} before`, 'golden')
  add('Sunset', 'dusk')
  const night = start.night && after(s.sunset, start.night)
  if (night) add(`Sunset, ${label(night)} after`, 'night')
  return out
}
