import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_NOTE } from '../src/phone/compose.js'
import { screenOf, QUALITY } from '../src/phone/main.js'
import { overlaps, PHONES, safeAreas } from '../src/phone/safe.js'
import { WEATHERS } from '../src/phone/weather.js'
import { LANGUAGES, wordsFor } from '../src/phone/words.js'
import { EFFECTS } from '../src/phone/effects.js'
import { checkText, MAX_OPS, measureContrast, MIN_CONTRAST, simulate } from '../src/sim/check.mjs'
import { paint } from '../src/sim/paint.mjs'
import { imageSize, makeScriptable, runScript } from '../src/sim/shim.mjs'
import { phaseMoments } from '../src/sim/sheet.mjs'
import { parseTimeline, weatherAt } from '../src/sim/film.mjs'
import { parseArgs } from '../src/cli.mjs'
import { createCanvas } from '@napi-rs/canvas'
import { buildScript } from '../src/build.mjs'
import { makeScript, makeTheme, phone, texts, utc } from './helpers.mjs'

const NOW = utc('2026-06-03T09:00'), script = makeScript(), days = ['2026-01-12', '2026-04-14', '2026-07-03', '2026-10-14']

test('safe areas: the text area touches no zone on any phone, with widgets above or below', () => {
  for (const p of [...PHONES, { w: 360, h: 800 }, { w: 412, h: 915 }]) for (const widgets of ['top', 'bottom']) {
    const s = safeAreas(p.w, p.h, widgets)
    for (const [name, z] of Object.entries(s.zones)) {
      assert.ok(!overlaps(s.text, z), `${p.w}x${p.h} ${widgets}: ${name}`)
      assert.ok(z.x >= 0 && z.y >= 0 && z.x + z.w <= p.w && z.y + z.h <= p.h)
    }
    assert.ok(s.text.h > 150, `${p.w}x${p.h} ${widgets}: only ${s.text.h} left`)
  }
})
test('words stay clear of clock, widgets and buttons on every phone, for short and long notes', async () => {
  for (const widgets of ['top', 'bottom']) {
    const own = makeScript({ layout: { widgets } })
    for (const p of PHONES) for (const input of ['Hi', 'Walk slowly. '.repeat(16).trim()]) {
      const out = await simulate(own, { at: NOW, weather: 'cloudy', phone: p, input })
      assert.deepEqual(checkText(out.image, p, widgets), [], `${p.w}x${p.h} ${widgets}`)
      assert.ok(Math.abs(out.image.size.height / out.image.size.width - p.h / p.w) < 0.002, 'same shape as the screen')
      assert.ok(out.image.size.width * out.image.size.height <= QUALITY.normal * 1.002)
    }
  }
})
test('measured contrast is at least 4.5 to 1 in every phase and weather, in both scenes', async () => {
  for (const [scene, day] of [['lake', days[0]], ['lake', days[3]], ['coast', days[2]]]) {
    const own = makeScript({ scene, palettes: { day: { land: '#f4f4f4' } } })     // a pale ground on purpose
    for (const [i, m] of phaseMoments(utc(day + 'T12:00'), 45, 5).entries()) for (const [j, weather] of WEATHERS.entries()) {
      if ((i + j) % 2) continue
      const c = await measureContrast((await simulate(own, { at: m.at, weather, phone })).image)
      assert.ok(c >= MIN_CONTRAST, `${scene} ${day} ${m.phase} ${weather}: ${c.toFixed(2)}`)
    }
  }
})
test('white art in front of the ground gets a plate, and the text stays readable', async () => {
  const c = createCanvas(60, 60), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 60, 60)
  const theme = { ...makeTheme(), art: [{ x: 0.5, y: 1, width: 1.2, z: 'front', ratio: 1, data: c.toBuffer('image/png').toString('base64') }] }
  const out = await simulate(buildScript(theme), { at: NOW, weather: 'clear', phone })
  assert.equal(out.image._ops.filter((o) => o.op === 'image').length, 1)
  assert.ok(await measureContrast(out.image) >= MIN_CONTRAST)
})
test('art is only drawn in the phases and weathers it names', async () => {
  const data = createCanvas(4, 4).toBuffer('image/png').toString('base64'), base = { x: 0.5, y: 0.5, width: 0.1, z: 'back', ratio: 1, data }
  const own = buildScript({ ...makeTheme(), art: [{ ...base, phases: ['night'] }, { ...base, weather: ['rain'] }] })
  const count = async (weather) => (await simulate(own, { at: NOW, weather, phone })).image._ops.filter((o) => o.op === 'image').length
  assert.deepEqual([await count('clear'), await count('rain')], [0, 1])
})
test('drawing stays within the limit for the busiest pictures', async () => {
  for (const effect of EFFECTS) for (const [at, weather] of [['2026-07-03T22:30', 'clear'], ['2026-07-03T23:30', 'storm']]) {
    const own = makeScript({ dates: [{ from: '01-01', to: '12-31', effect }] }), out = await simulate(own, { at: utc(at), weather, phone: PHONES.at(-1) })
    assert.ok(out.image._ops.length < MAX_OPS / 2, `${effect}: ${out.image._ops.length}`)
  }
})
test('the same moment always gives the same picture', async () => {
  const ops = async () => JSON.stringify((await simulate(script, { at: NOW, weather: 'rain', phone })).image._ops)
  assert.equal(await ops(), await ops())
})
test('from Shortcuts the script hands over a base64 JPEG and says it is done', async () => {
  const out = await runScript(script, { now: NOW, pixels: { w: 1179, h: 2556 }, scale: 3, encode: () => Buffer.from([0xff, 0xd8, 1, 2]) })
  assert.equal(out.output, '/9gBAg=='); assert.equal(out.completed, 1); assert.equal(out.shown, null)
})
test('"output": "file" writes one file to iCloud Drive and hands over its path', async () => {
  const out = await runScript(makeScript({ output: 'file' }), { now: NOW, pixels: { w: 1179, h: 2556 }, scale: 3 })
  assert.equal(out.output, 'icloud/documents/live-wallpaper.jpg'); assert.ok(out.files.has(out.output))
})
test('inside the app it shows the picture instead', async () => {
  const out = await runScript(script, { now: NOW, pixels: { w: 1179, h: 2556 }, scale: 3, runsInApp: true })
  assert.ok(out.shown); assert.equal(out.output, undefined); assert.equal(out.completed, 1)
})
test('text handed over by the shortcut is cleaned, limited and drawn as text', async () => {
  const out = await simulate(script, { at: NOW, weather: 'clear', phone, input: '`${x}` \u202Eevil\u0000 ' + 'long words '.repeat(200) }), shown = texts(out.image).slice(0, -1).join(' ')
  assert.ok(shown.startsWith('`${x}` evil') && shown.length <= MAX_NOTE + 5 && shown.endsWith('…'))
  for (const input of [42, { a: 1 }, ['x'], '']) assert.ok(texts((await simulate(script, { at: NOW, weather: 'clear', phone, input })).image).length >= 2)
})
test('screen sizes: rotated, unknown and huge screens all work', () => {
  assert.deepEqual(screenOf({ width: 2556, height: 1179 }, 3, QUALITY.full), { w: 393, h: 852, scale: 3 })
  assert.deepEqual(screenOf({ width: 0, height: NaN }, 3, QUALITY.full), { w: 393, h: 852, scale: 3 })
  for (const max of Object.values(QUALITY)) { const s = screenOf({ width: 2000, height: 5000 }, 2, max); assert.ok(s.w === 1000 && s.w * s.scale * s.h * s.scale <= max * 1.001) }
})
test('polar day and night say so instead of giving a time', async () => {
  const own = makeScript({ place: { lat: 69.65, lon: 18.96, timezone: 'Europe/Oslo' } }), last = async (at) => texts((await simulate(own, { at: utc(at), weather: null, phone })).image).at(-1)
  assert.equal(await last('2026-06-21T12:00'), 'The sun stays up'); assert.equal(await last('2026-12-21T12:00'), 'The sun stays down')
})
test('every language has every word, and a theme can replace them', () => {
  for (const l of LANGUAGES) { const w = Object.values(wordsFor(l)); assert.equal(w.length, 11); assert.ok(w.every((x) => x && x.length <= 40), l) }
  assert.equal(wordsFor('en', { rain: 'Wet' }).rain, 'Wet')
})
test('the simulator refuses members that Scriptable does not have, and bad numbers', async () => {
  const run = (code) => runScript(code, { now: NOW, pixels: { w: 100, h: 200 }, scale: 1 })
  await assert.rejects(run('const c = new DrawContext(); c.setGradient()'), /setGradient is not a documented Scriptable member/)
  await assert.rejects(run('new DrawContext().shadow = 3'), /not a documented/)
  await assert.rejects(run('new Rect(0, NaN, 1, 1)'), /finite number/)
  await assert.rejects(run('new Color("red")'), /#rrggbb/)
  await assert.rejects(run('process.exit(1)'), /process is not defined/)
  assert.ok(makeScriptable({ pixels: { w: 1, h: 1 }, scale: 1 }).globals.DrawContext)
})
test('painting gives a picture of the right size with no empty areas', async () => {
  const canvas = await paint((await simulate(makeScript({ quality: 'full' }), { at: NOW, weather: 'fog', phone })).image, { scale: 0.2 }), d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
  assert.deepEqual([canvas.width, canvas.height], [236, 511])
  for (let i = 3; i < d.length; i += 4) assert.ok(d[i] >= 254)
  assert.deepEqual(imageSize(canvas.toBuffer('image/png')), { type: 'png', width: 236, height: 511 })
  assert.equal(imageSize(canvas.toBuffer('image/jpeg')).width, 236)
})
test('film: weather steps are read in order and blended', () => {
  const t = parseTimeline('clear, cloudy@6, rain@8.5')
  assert.deepEqual(t, [[0, 'clear'], [6, 'cloudy'], [8.5, 'rain']])
  assert.deepEqual(weatherAt(t, 3), { from: 'clear', to: 'cloudy', blend: 0 })
  assert.ok(weatherAt(t, 5.7).blend > 0.4); assert.equal(weatherAt(t, 6).from, 'cloudy'); assert.equal(weatherAt(t, 23).to, null)
  for (const bad of ['', 'sunny', 'clear, rain', 'clear, rain@8, fog@7', 'clear, rain@99']) assert.throws(() => parseTimeline(bad))
})
test('the command line refuses unknown commands, options and missing files', () => {
  assert.throws(() => parseArgs(['dance']), /Unknown command/); assert.throws(() => parseArgs(['constructor']), /Unknown command/)
  assert.throws(() => parseArgs(['build']), /needs one theme file/); assert.throws(() => parseArgs(['build', 'a', '--colour', 'x']), /no option --colour/)
  assert.throws(() => parseArgs(['build', 'a', '--out']), /needs a value/)
  assert.deepEqual(parseArgs(['render', 'a.json', '--frame', '--at=now']), { command: 'render', file: 'a.json', options: { frame: true, at: 'now' } })
})
