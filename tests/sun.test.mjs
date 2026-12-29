import test from 'node:test'
import assert from 'node:assert/strict'
import { moonPhase, nextSunEvent, sunAltitude, sunDay, TWILIGHT_ALT } from '../src/phone/sun.js'
import { utc } from './helpers.mjs'

// Published by the US Naval Observatory (aa.usno.navy.mil, "Complete Sun and Moon Data for One Day"),
// fetched on 29 December 2026. Times are UTC. Order: civil dawn, sunrise, transit, sunset, civil dusk.
const USNO = [
  ['Bergen, midsummer', 60.39, 5.32, '2026-06-21T12:00', ['00:07', '02:10', '11:41', '21:11', '23:14']],
  ['Bergen, midwinter', 60.39, 5.32, '2026-12-21T12:00', ['07:45', '08:45', '11:37', '14:29', '15:28']],
  ['Quito, equinox', 0, -78.47, '2026-03-20T17:00', ['10:57', '11:18', '17:21', '23:25', '23:45']],
  ['Reykjavik, February', 64.15, -21.94, '2026-02-10T13:00', ['08:47', '09:40', '13:42', '17:45', '18:38']],
  ['New York, the day clocks change', 40.71, -74.01, '2026-11-01T16:00', ['10:58', '11:26', '16:40', '21:52', '22:21']]
]
const hhmm = (ms) => new Date(ms + 30000).toISOString().slice(11, 16)
const minutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
const near = (ms, wanted, what) => { const d = Math.abs(minutes(hhmm(ms)) - minutes(wanted)); assert.ok(Math.min(d, 1440 - d) <= 2, `${what}: got ${hhmm(ms)}, published ${wanted}`) }

for (const [name, lat, lon, at, [dawn, rise, noon, set, dusk]] of USNO) {
  test(`sun times match the published ones within 2 minutes: ${name}`, () => {
    const s = sunDay(utc(at), lat, lon)
    near(s.dawn, dawn, 'civil dawn'); near(s.sunrise, rise, 'sunrise'); near(s.noon, noon, 'transit'); near(s.sunset, set, 'sunset'); near(s.dusk, dusk, 'civil dusk')
    assert.equal(s.polar, null)
  })
}
test('sun times match the published ones where the local day spans two UTC dates (Hobart, Tokyo)', () => {
  const h = sunDay(utc('2026-10-04T02:00'), -42.88, 147.33)
  near(h.noon, '02:00', 'transit'); near(h.sunset, '08:20', 'sunset')
  near(sunDay(utc('2026-10-05T02:00'), -42.88, 147.33).sunrise, '19:38', 'next sunrise')
  const t = sunDay(utc('2026-09-23T03:00'), 35.68, 139.69)
  near(t.noon, '02:34', 'transit'); near(t.sunset, '08:37', 'sunset')
})
test('polar day and polar night in Tromso have no sunrise or sunset', () => {
  const summer = sunDay(utc('2026-06-21T12:00'), 69.65, 18.96), winter = sunDay(utc('2026-12-21T12:00'), 69.65, 18.96)
  assert.deepEqual([summer.polar, summer.sunrise, summer.sunset], ['day', null, null])
  assert.deepEqual([winter.polar, winter.sunrise, winter.sunset], ['night', null, null])
  near(winter.dawn, '08:31', 'civil dawn'); near(winter.dusk, '12:53', 'civil dusk')
  assert.equal(nextSunEvent(utc('2026-06-21T12:00'), 69.65, 18.96), null)
})
test('the poles themselves give finite answers', () => {
  for (const lat of [90, -90]) for (const month of ['03', '06', '09', '12']) {
    const s = sunDay(utc(`2026-${month}-21T12:00`), lat, 0)
    assert.ok(Number.isFinite(s.noon) && Number.isFinite(s.maxAlt))
  }
  assert.equal(sunDay(utc('2026-06-21T12:00'), 90, 0).polar, 'day')
  assert.equal(sunDay(utc('2026-06-21T12:00'), -90, 0).polar, 'night')
})
test('the sun is at -0.83 degrees at sunrise and -6 at civil dusk', () => {
  const s = sunDay(utc('2026-04-10T12:00'), 60.39, 5.32)
  assert.ok(Math.abs(sunAltitude(s.sunrise, 60.39, 5.32) + 0.833) < 0.01)
  assert.ok(Math.abs(sunAltitude(s.dusk, 60.39, 5.32) - TWILIGHT_ALT) < 0.01)
})
test('the next sun event is always ahead, all through the year', () => {
  for (let i = 0; i < 365 * 4; i++) {
    const now = utc('2026-01-01T00:00') + i * 6 * 3600000, e = nextSunEvent(now, 48.85, 2.35)
    assert.ok(e.at > now && e.at - now < 17 * 3600000)
  }
})
test('moon phases match the published ones within 0.01 of a cycle', () => {
  const list = [['2026-01-03T10:03', 0.5], ['2026-01-10T15:48', 0.75], ['2026-01-18T19:52', 0], ['2026-01-26T04:47', 0.25], ['2026-02-17T12:01', 0], ['2026-03-03T11:38', 0.5], ['2026-04-10T04:51', 0.75], ['2026-04-24T02:32', 0.25]]
  for (const [at, want] of list) { const d = Math.abs(moonPhase(utc(at)) - want); assert.ok(Math.min(d, 1 - d) < 0.01, `${at}: ${moonPhase(utc(at))}`) }
})
