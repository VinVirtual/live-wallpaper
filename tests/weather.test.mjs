import test from 'node:test'
import assert from 'node:assert/strict'
import { FRESH_MS, readCache, readWeather, STALE_MS, WEATHERS, weatherKind, weatherUrl } from '../src/phone/weather.js'
import { runScript } from '../src/sim/shim.mjs'
import { makeScript, makeTheme, texts, utc } from './helpers.mjs'

const NOW = utc('2026-06-03T09:00'), script = makeScript()
const reply = (code, temp) => async () => ({ status: 200, json: { current: { weather_code: code, temperature_2m: temp } } })
const go = (extra) => runScript(script, { now: NOW, pixels: { w: 1179, h: 2556 }, scale: 3, ...extra })
const caption = (out) => texts(out.image).at(-1)

test('every documented WMO code maps to a weather that can be drawn', () => {
  for (const c of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) assert.ok(WEATHERS.includes(weatherKind(c)), String(c))
  for (const c of [-1, 100, 1.5, '3', null, 10]) assert.equal(weatherKind(c), null)
})
test('the request holds a rounded position and nothing else about the user', () => {
  const url = weatherUrl({ name: 'My street 5', lat: 60.391263, lon: 5.322054 }, 'fahrenheit')
  assert.match(url, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=60\.39&longitude=5\.32&current=temperature_2m,weather_code&temperature_unit=fahrenheit$/)
})
test('odd answers from the service are ignored', () => {
  for (const j of [null, {}, { current: null }, { current: { weather_code: 3 } }, { current: { weather_code: 3, temperature_2m: 'warm' } }, { current: { weather_code: 3, temperature_2m: 9999 } }, { current: { weather_code: 44, temperature_2m: 3 } }]) assert.equal(readWeather(j), null)
  assert.deepEqual(readWeather({ current: { weather_code: 63, temperature_2m: -0.4 } }).temp + 0, 0)
})
test('the cache is used only for the same place, while it is young enough and whole', () => {
  const c = { url: 'u', at: NOW - 1000, kind: 'rain', temp: 4 }, read = (x, url = 'u') => readCache(typeof x === 'string' ? x : JSON.stringify(x), url, NOW)
  assert.deepEqual(read(c), { kind: 'rain', temp: 4, age: 1000 })
  assert.ok(read({ ...c, at: NOW - STALE_MS })); assert.equal(read({ ...c, at: NOW - STALE_MS - 1 }), null)
  assert.equal(read(c, 'other'), null); assert.equal(read({ ...c, at: NOW + 3600000 }), null)
  for (const bad of ['', '{', 'null', '[]', { ...c, kind: 'x' }, { ...c, temp: '<b>' }, { ...c, at: 'x' }]) assert.equal(read(bad), null)
})
test('online: weather is asked for once with a timeout, shown, and saved', async () => {
  const out = await go({ fetch: reply(63, 7.6) })
  assert.match(caption(out), /^Rain 8° {2}· {2}Sunset 22:/)
  assert.equal(out.requests.length, 1); assert.ok(out.requests[0].timeout <= 10)
  assert.equal(out.files.size, 1)
})
test('a fresh cache means no request; an older one is replaced', async () => {
  const files = (await go({ fetch: reply(63, 8) })).files
  assert.equal((await go({ files, now: NOW + FRESH_MS, fetch: reply(0, 20) })).requests.length, 0)
  assert.match(caption(await go({ files, now: NOW + FRESH_MS + 1000, fetch: reply(0, 20) })), /^Clear 20°/)
})
test('offline: recent weather is still shown, then the picture stays calm without it', async () => {
  const files = (await go({ fetch: reply(73, -2) })).files
  assert.match(caption(await go({ files, now: NOW + 2 * 3600000 })), /^Snow -2°/)
  const late = await go({ files, now: NOW + 5 * 3600000 })
  assert.match(caption(late), /^Sunset 22:/); assert.equal(late.completed, 1)
})
test('error pages, broken cache files and a full disk do not stop the picture', async () => {
  const broken = async () => ({ status: 500, json: { current: { weather_code: 3, temperature_2m: 1 } } })
  assert.match(caption(await go({ fetch: broken })), /^Sunset/)
  const files = (await go({ fetch: reply(3, 5) })).files
  for (const k of files.keys()) files.set(k, '{"half')
  assert.match(caption(await go({ files, fetch: reply(3, 6) })), /^Overcast 6°/)
  assert.match(caption(await go({ readOnly: true, fetch: reply(3, 6) })), /^Overcast 6°/)
})
test('a service that never answers is given up on', async () => {
  const out = await go({ fastTimers: true, fetch: () => new Promise(() => {}) })
  assert.match(caption(out), /^Sunset/); assert.equal(out.completed, 1)
})
test('"weather": false makes no request at all', async () => {
  const out = await runScript(makeScript({ weather: false }), { now: NOW, pixels: { w: 1179, h: 2556 }, scale: 3, fetch: reply(0, 1) })
  assert.equal(out.requests.length, 0); assert.equal(makeTheme({ weather: false }).weather, false)
})
