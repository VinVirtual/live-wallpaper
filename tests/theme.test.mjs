import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { createCanvas } from '@napi-rs/canvas'
import { buildScript, MAX_SCRIPT_BYTES, phoneCode, safeJson } from '../src/build.mjs'
import { MAX_ART_FILE, readTheme, ThemeError, validateTheme } from '../src/theme.mjs'
import { makeTheme, rawTheme } from './helpers.mjs'

const problems = (extra) => { try { validateTheme(rawTheme(extra)); return '' } catch (e) { assert.ok(e instanceof ThemeError); return e.message } }
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lw-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d }
const png = (w, h) => { const c = createCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, w, h); return c.toBuffer('image/png') }

test('both templates are valid', () => { for (const n of ['lake', 'coast']) assert.deepEqual(readTheme(new URL(`../templates/${n}.json`, import.meta.url).pathname).warnings, []) })
test('a very small theme gets sensible defaults', () => {
  const { theme, warnings } = validateTheme({ name: 'Tiny', place: { lat: 1, lon: 2 } })
  assert.deepEqual([theme.scene, theme.units, theme.clock, theme.language, theme.weather, theme.output, theme.quality], ['lake', 'celsius', '24h', 'en', true, 'base64', 'normal'])
  assert.equal(warnings.length, 1)
})
test('misspelled fields are named, with a suggestion', () => {
  assert.match(problems({ langauge: 'en' }), /unknown field "langauge", did you mean "language"/)
  assert.match(problems({ place: { lat: 1, lng: 2, lon: 2 } }), /place: unknown field "lng"/)
})
test('all problems are listed at once', () => {
  const m = problems({ units: 'kelvin', clock: '25h', seed: -1, scene: 'moon' })
  for (const w of ['units', 'clock', 'seed', 'scene']) assert.match(m, new RegExp(`- ${w} must be`))
})
test('places are checked', () => {
  assert.match(problems({ place: { lat: 91, lon: 0 } }), /place.lat must be a number from -90 to 90/)
  assert.match(problems({ place: { lat: '60', lon: 0 } }), /place.lat/)
  assert.match(problems({ place: { lat: 0, lon: 0, timezone: 'Mars/Base' } }), /not a known time zone/)
  assert.match(problems({ place: undefined }), /place is missing/)
})
test('dates are checked', () => {
  for (const from of ['02-30', '13-01', '5-1', '2026-05-01', 7]) assert.match(problems({ dates: [{ from, note: 'x' }] }), /must be a real day/)
  assert.match(problems({ dates: [{ from: '02-29' }] }), /needs a note, an effect or both/)
  assert.match(problems({ dates: [{ from: '02-29', effect: 'lasers' }] }), /effect must be one of/)
})
test('colours, notes and lists are checked', () => {
  assert.match(problems({ palettes: { night: { sky: ['#000000', '#111111'] } } }), /palettes.night.sky must be three colours/)
  assert.match(problems({ palettes: { night: { glow: 'red' } } }), /palettes.night.glow must be a colour/)
  assert.match(problems({ palettes: { noon: {} } }), /unknown field "noon"/)
  assert.match(problems({ notes: ['x'.repeat(221)] }), /221 characters long/)
  assert.match(problems({ notes: ['  '] }), /must be text/)
  assert.match(problems({ notes: [{ text: 'a', weather: ['hail'] }] }), /weather must be a list from/)
  assert.match(problems({ strings: { clear: 'x'.repeat(41) } }), /up to 40/)
})
test('things that are not a theme are refused politely', (t) => {
  for (const v of [null, [], 'x', 4]) assert.throws(() => validateTheme(v), /one JSON object/)
  const f = path.join(tmp(t), 'a.json')
  assert.throws(() => readTheme(f), /Cannot read/)
  fs.writeFileSync(f, '{ nope'); assert.throws(() => readTheme(f), /Not valid JSON/)
  fs.writeFileSync(f, ' '.repeat(300 * 1024)); assert.throws(() => readTheme(f), /over 256 KB/)
})
test('"__proto__" in a theme does nothing', () => {
  const raw = JSON.parse('{"name":"x","place":{"lat":1,"lon":2},"__proto__":{"scene":"coast"},"strings":{"__proto__":"x"}}')
  assert.throws(() => validateTheme(raw), /unknown field "__proto__"/)
  assert.equal({}.scene, undefined)
})

test('art must be a real picture inside the theme folder', (t) => {
  const dir = tmp(t), home = path.join(dir, 'theme'), file = path.join(home, 'theme.json')
  fs.mkdirSync(home); fs.writeFileSync(path.join(dir, 'secret.png'), png(4, 4)); fs.writeFileSync(path.join(home, 'ok.png'), png(40, 20)); fs.writeFileSync(path.join(home, 'fake.png'), 'hello, not a picture at all')
  fs.symlinkSync(path.join(dir, 'secret.png'), path.join(home, 'link.png'))
  const use = (name) => { fs.writeFileSync(file, JSON.stringify(rawTheme({ art: [{ file: name }] }))); return readTheme(file).theme.art[0] }
  const ok = use('ok.png')
  assert.equal(ok.ratio, 0.5); assert.equal(ok.file, undefined); assert.ok(ok.data.length > 20)
  assert.throws(() => use('../secret.png'), /inside the theme's folder/)
  assert.throws(() => use('link.png'), /inside the theme's folder/)
  assert.throws(() => use(path.join(home, 'ok.png')), /inside the theme's folder/)
  assert.throws(() => use('fake.png'), /not a PNG or JPEG/)
  assert.throws(() => use('none.png'), /file not found/)
  assert.throws(() => use('.'), /inside the theme's folder|not a file/)
})
test('art that is too heavy or too large is refused', (t) => {
  const dir = tmp(t), file = path.join(dir, 'theme.json')
  fs.writeFileSync(path.join(dir, 'wide.png'), png(2100, 4))
  fs.writeFileSync(path.join(dir, 'heavy.png'), Buffer.concat([png(4, 4), Buffer.alloc(MAX_ART_FILE)]))
  for (let i = 0; i < 4; i++) fs.writeFileSync(path.join(dir, `m${i}.png`), Buffer.concat([png(4, 4), Buffer.alloc(350 * 1024)]))
  const use = (names) => { fs.writeFileSync(file, JSON.stringify(rawTheme({ art: names.map((f) => ({ file: f })) }))); return readTheme(file) }
  assert.throws(() => use(['wide.png']), /longest side/)
  assert.throws(() => use(['heavy.png']), /limit is 400 KB/)
  assert.throws(() => use(['m0.png', 'm1.png', 'm2.png', 'm3.png']), /limit is 1200 KB together/)
})

test('text from the theme can not leave its string in the script', () => {
  const evil = ['`${process.exit()}`', '"; Script.complete(); "', '</script><script>alert(1)</script>', '\u2028x()\u2029', "\\'); throw 1; //", '*/ x() /*']
  const theme = makeTheme({ name: '*/ hacked()\n// x', notes: evil }), script = buildScript(theme)
  const line = script.split('\n').find((l) => l.startsWith('const THEME = '))
  const back = vm.runInNewContext(line + '; JSON.stringify(THEME)')
  assert.deepEqual(JSON.parse(back), JSON.parse(JSON.stringify(theme)))
  assert.ok(!script.includes('\u2028') && !script.includes('</script'))
  assert.equal(script.split('hacked()').length, 2, 'the name appears only inside the data')
})
test('safeJson keeps the value the same', () => { const v = { a: '\u2028<b>\u202e"\\', n: [1.5, null] }; assert.deepEqual(JSON.parse(safeJson(v)), v) })
test('the script is one valid file with no imports, and stays small', () => {
  const script = buildScript(makeTheme())
  assert.doesNotThrow(() => new vm.Script(`(async () => {${script}\n})()`))
  assert.ok(!/^\s*(import|export) /m.test(script))
  assert.ok(Buffer.byteLength(script) < 120 * 1024, `${Buffer.byteLength(script)} bytes`)
})
test('no name is declared twice when the parts are joined', () => {
  const names = [...phoneCode().matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)].map((m) => m[1])
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [])
})
test('a script over the size limit is refused', () => {
  const theme = makeTheme()
  assert.throws(() => buildScript({ ...theme, art: [{ data: 'A'.repeat(MAX_SCRIPT_BYTES) }] }), /The limit is 2 MB/)
})
