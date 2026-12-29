import test from 'node:test'
import assert from 'node:assert/strict'
import { DARK_ALT, LOW_ALT, paletteAt, PHASES, phaseAt, phaseOf, phaseTimes } from '../src/phone/phase.js'
import { SUNRISE_ALT, sunDay } from '../src/phone/sun.js'
import { PALETTES } from '../src/phone/scenes.js'
import { parseHex } from '../src/phone/util.js'
import { parseDate, parseMoment, zonedToUtc } from '../src/when.mjs'
import { clockText, dateEntry, localParts, pickNote, seasonOf } from '../src/phone/compose.js'
import { suggestAutomations } from '../src/plan.mjs'
import { utc } from './helpers.mjs'

const rgb = Object.fromEntries(Object.entries(PALETTES).map(([p, v]) => [p, Object.fromEntries(Object.entries(v).map(([k, c]) => [k, k === 'sky' ? c.map(parseHex) : parseHex(c)]))]))

test('a boundary belongs to the phase that starts there', () => {
  assert.equal(phaseOf(DARK_ALT, -7), 'dawn'); assert.equal(phaseOf(DARK_ALT - 0.001, -7), 'night')
  assert.equal(phaseOf(SUNRISE_ALT, -6), 'sunrise'); assert.equal(phaseOf(SUNRISE_ALT - 0.001, -6), 'dawn')
  assert.equal(phaseOf(LOW_ALT, -5), 'morning'); assert.equal(phaseOf(LOW_ALT, -2), 'day'); assert.equal(phaseOf(LOW_ALT, -2.001), 'morning')
  assert.equal(phaseOf(LOW_ALT, 5), 'day'); assert.equal(phaseOf(LOW_ALT - 0.001, 5), 'golden')
  assert.equal(phaseOf(SUNRISE_ALT - 0.001, 6), 'dusk'); assert.equal(phaseOf(DARK_ALT - 0.001, 7), 'night')
})
test('one second either side of sunrise and sunset gives different phases', () => {
  const s = sunDay(utc('2026-04-10T12:00'), 60.39, 5.32), at = (ms) => phaseAt(ms, 60.39, 5.32)
  assert.deepEqual([at(s.sunrise - 3000), at(s.sunrise + 3000), at(s.sunset - 3000), at(s.sunset + 3000)], ['dawn', 'sunrise', 'golden', 'dusk'])
})
test('an ordinary day has all seven phases in order', () => {
  const t = phaseTimes(utc('2026-04-10T12:00'), 45, 0)
  assert.deepEqual(t.map((p) => p.phase), ['dawn', 'sunrise', 'morning', 'day', 'golden', 'dusk', 'night'])
  assert.ok(t.every((p, i) => !i || p.at > t[i - 1].at))
})
test('light nights and polar days leave out what does not happen', () => {
  assert.ok(!phaseTimes(utc('2026-06-21T12:00'), 60.39, 5.32).some((p) => p.phase === 'night'))
  assert.equal(phaseTimes(utc('2026-06-21T12:00'), 60.39, 5.32)[0].phase, 'dawn')
  const polarDay = phaseTimes(utc('2026-06-21T12:00'), 78.2, 15.6).map((p) => p.phase)
  assert.ok(!polarDay.includes('night') && !polarDay.includes('dusk') && polarDay.includes('day'))
  const polarNight = phaseTimes(utc('2026-12-21T12:00'), 69.65, 18.96).map((p) => p.phase)
  assert.deepEqual(polarNight, ['dawn', 'dusk', 'night'])
  assert.deepEqual(phaseTimes(utc('2026-12-21T12:00'), 89, 0), [])
})
test('colours change smoothly all day, at every latitude, with no jump at noon or midnight', () => {
  for (const [lat, day] of [[60.39, '2026-12-21'], [0, '2026-03-20'], [69.65, '2026-06-21'], [69.65, '2026-12-21'], [-42.88, '2026-06-21']]) {
    let last = null
    for (let m = 0; m < 1440; m += 4) {
      const now = utc(day + 'T00:00') + m * 60000
      const alt = sunAlt(now, lat), p = paletteAt(rgb, alt, hours(now)), c = p.sky[2]
      if (last) assert.ok(Math.max(...c.map((v, i) => Math.abs(v - last[i]))) < 30, `${lat} ${day} minute ${m}: ${last.map(Math.round)} to ${c.map(Math.round)}`)
      last = c
    }
  }
})
import { hourAngle, sunAltitude } from '../src/phone/sun.js'
const sunAlt = (ms, lat) => sunAltitude(ms, lat, 0), hours = (ms) => hourAngle(ms, 0)

test('daylight saving changes the printed time, never the moment', () => {
  const zone = 'Europe/Oslo', before = sunDay(utc('2026-03-28T12:00'), 60.39, 5.32).sunrise, after = sunDay(utc('2026-03-29T12:00'), 60.39, 5.32).sunrise
  assert.ok(Math.abs(after - before - 86400000) < 4 * 60000)
  const min = (t) => { const p = localParts(t, zone); return p.hour * 60 + p.minute }
  assert.ok(min(after) - min(before) >= 55 && min(after) - min(before) <= 60)
})
test('clock times are read in the time zone of the place, also around a clock change', () => {
  const at = (s, z) => new Date(parseMoment(s, z)).toISOString().slice(0, 16)
  assert.equal(at('2026-07-01T09:00', 'Europe/Oslo'), '2026-07-01T07:00')
  assert.equal(at('2026-03-29T01:59', 'Europe/Oslo'), '2026-03-29T00:59')
  assert.equal(at('2026-03-29T03:00', 'Europe/Oslo'), '2026-03-29T01:00')
  assert.equal(at('2026-03-29T02:30', 'Europe/Oslo'), '2026-03-29T01:30')   // skipped hour: 03:30 on the clock
  assert.equal(at('2026-10-04T03:00', 'Australia/Hobart'), '2026-10-03T16:00')
  assert.equal(at('2026-06-01T00:15', 'Asia/Kathmandu'), '2026-05-31T18:30')
})
test('bad dates and times are refused', () => {
  for (const s of ['2026-02-30', '2026-13-01', '26-1-1', 'tomorrow', '']) assert.throws(() => parseDate(s), /not a date/)
  for (const s of ['2026-02-03T24:00', '2026-02-03T7:00', '2026-02-03T07:61']) assert.throws(() => parseMoment(s, 'UTC'), /not a time/)
  assert.equal(zonedToUtc(parseDate('2028-02-29'), 'UTC'), Date.UTC(2028, 1, 29))
})
test('12 and 24 hour clocks, with midnight and noon', () => {
  const t = (s, c) => clockText(utc(s), 'UTC', c)
  assert.deepEqual([t('2026-01-01T00:05', '12h'), t('2026-01-01T12:00', '12h'), t('2026-01-01T23:59', '12h')], ['12:05 am', '12:00 pm', '11:59 pm'])
  assert.deepEqual([t('2026-01-01T00:05', '24h'), t('2026-01-01T09:07', '24h')], ['00:05', '09:07'])
})
test('seasons follow the hemisphere, and the tropics have none', () => {
  assert.deepEqual([12, 1, 3, 6, 9, 11].map((m) => seasonOf(m, 60)), ['winter', 'winter', 'spring', 'summer', 'autumn', 'autumn'])
  assert.deepEqual([1, 4, 7, 10].map((m) => seasonOf(m, -43)), ['summer', 'autumn', 'winter', 'spring'])
  assert.equal(seasonOf(1, 5), 'summer')
})
test('date entries: single days, ranges, New Year and leap days', () => {
  const list = [{ from: '12-31', to: '01-01', note: 'new' }, { from: '02-29', note: 'leap' }, { from: '05-01', to: '05-20', note: 'may' }], hit = (m, d) => dateEntry(list, m, d)?.note
  assert.deepEqual([hit(12, 31), hit(1, 1), hit(1, 2), hit(12, 30)], ['new', 'new', undefined, undefined])
  assert.deepEqual([hit(2, 29), hit(2, 28), hit(3, 1)], ['leap', undefined, undefined])
  assert.deepEqual([hit(5, 1), hit(5, 20), hit(5, 21)], ['may', 'may', undefined])
})
test('notes: special ones win, plain ones rotate by day, and none is fine', () => {
  const notes = [{ text: 'a' }, { text: 'b' }, { text: 'wet', weather: ['rain'] }, { text: 'late', phases: ['night'] }]
  assert.deepEqual([0, 1, 2, -1].map((d) => pickNote(notes, 'day', 'clear', d)), ['a', 'b', 'a', 'b'])
  assert.equal(pickNote(notes, 'day', 'rain', 5), 'wet')
  assert.equal(pickNote(notes, 'night', null, 5), 'late')
  assert.equal(pickNote([], 'day', 'clear', 1), '')
})
test('suggested automations only use steps that Shortcuts offers', () => {
  for (const month of [0, 3, 6, 9]) for (const lat of [0, 40, 60.39, -42.88]) {
    const list = suggestAutomations(Date.UTC(2026, month, 15, 12), lat, 0, () => '12:00')
    assert.ok(list.length >= 4 && list.length <= 7)
    for (const a of list) assert.match(a, /^(Sunrise|Sunset)(, (15 minutes|30 minutes|45 minutes|1 hour|[234] hours) (before|after))?, for "|^Time of Day at 12:00/)
  }
  assert.equal(suggestAutomations(utc('2026-06-21T12:00'), 78, 15, String).length, 6)
})
test('every phase has a complete palette', () => {
  assert.deepEqual(Object.keys(PALETTES).sort(), [...PHASES].sort())
})
