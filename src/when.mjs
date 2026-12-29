// Turning a date and time written for a place into an exact moment.
import { localParts } from './phone/compose.js'

const asUtc = (p) => Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
/** Clock time at the place to UTC milliseconds. In the hour that a clock change skips, the later time is used. */
export function zonedToUtc(parts, timezone) {
  const want = asUtc(parts)
  const offset = (ms) => asUtc(localParts(ms, timezone)) - Math.floor(ms / 60000) * 60000
  const a = want - offset(want - 86400000), b = want - offset(want + 86400000)
  for (const t of [a, b]) if (asUtc(localParts(t, timezone)) === want) return t
  return Math.max(a, b)
}
export function parseDate(text) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text)
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  if (!d || d.getUTCDate() !== +m[3] || d.getUTCMonth() !== +m[2] - 1) throw new Error(`"${text}" is not a date. Write it as 2026-06-21`)
  return { year: +m[1], month: +m[2], day: +m[3], hour: 0, minute: 0 }
}
export function parseMoment(text, timezone) {
  if (text === 'now') return Date.now()
  const [date, time = '12:00'] = text.split('T'), t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  if (!t) throw new Error(`"${text}" is not a time. Write it as 2026-06-21T19:30, or "now"`)
  return zonedToUtc({ ...parseDate(date), hour: +t[1], minute: +t[2] }, timezone)
}
