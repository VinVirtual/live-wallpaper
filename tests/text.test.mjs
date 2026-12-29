import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanText, clusters, fitText, textWidth, wrapText } from '../src/phone/text.js'
import { contrast, ensureContrast, luminance } from '../src/phone/util.js'
import { cssFont } from '../src/sim/paint.mjs'
import { createCanvas } from '@napi-rs/canvas'

const LONG = 'Walk slowly and look twice, because the hills are patient and the river has all the time in the world.'
test('every wrapped line fits and no word is lost', () => {
  for (const width of [120, 200, 323]) for (const size of [15, 21]) {
    const lines = wrapText(LONG, 'serif-italic', size, width)
    assert.ok(lines.every((l) => textWidth(l, 'serif-italic', size) <= width))
    assert.equal(lines.join(' '), LONG)
  }
})
test('lines are evened out, without using more of them', () => {
  const lines = wrapText('The hills are patient. Walk slowly.', 'serif', 20, 300)
  assert.equal(lines.length, 2)
  const [a, b] = lines.map((l) => textWidth(l, 'serif', 20))
  assert.ok(Math.min(a, b) / Math.max(a, b) > 0.6, `${lines}`)
})
test('line breaks in the text are kept', () => assert.deepEqual(wrapText('one\ntwo', 'serif', 20, 300), ['one', 'two']))
test('a word wider than the screen is cut into pieces that fit', () => {
  const word = 'Donaudampfschifffahrtsgesellschaftskapitän', lines = wrapText(word, 'serif', 20, 120)
  assert.ok(lines.length > 1 && lines.every((l) => textWidth(l, 'serif', 20) <= 120))
  assert.equal(lines.join(''), word)
})
test('Chinese and Japanese wrap without spaces and never start a line with a full stop', () => {
  const text = '山は待っている。ゆっくり歩いて、もう一度見る。', lines = wrapText(text, 'serif', 20, 170)
  assert.ok(lines.length >= 2 && lines.every((l) => !/^[。、]/.test(l)))
  assert.equal(lines.join(''), text)
})
test('emoji families and accents are never cut in half', () => {
  const family = '👩‍👩‍👧‍👦'
  assert.equal(clusters(family).length, 1)
  assert.ok(wrapText(family.repeat(12), 'serif', 20, 90).every((l) => clusters(l).every((c) => c === family)))
  assert.ok(Math.abs(textWidth('e\u0301', 'serif', 20) - textWidth('é', 'serif', 20)) < 8)
})
test('text shrinks before it is cut, and a cut ends in an ellipsis that fits', () => {
  const small = fitText(LONG, 'serif', [21, 18, 15], 300, 4)
  assert.ok(!small.cut && small.lines.length <= 4)
  const cut = fitText(LONG.repeat(5), 'serif', [21, 15], 300, 4)
  assert.ok(cut.cut && cut.size === 15 && cut.lines.length === 4 && cut.lines[3].endsWith('…'))
  assert.ok(textWidth(cut.lines[3], 'serif', 15) <= 300)
})
test('the built-in letter widths are never narrower than the real letters', () => {
  const g = createCanvas(4, 4).getContext('2d')
  for (const [font, name] of [['serif', 'Georgia'], ['serif-italic', 'Georgia-Italic'], ['system', 'system']]) {
    g.font = cssFont(name, 20)
    for (const s of [LONG, 'WAVY MOUNTAINS', 'Prüfung über Ångström, señor Łukasz', '0123456789 · 12° (ok)']) {
      const real = g.measureText(s).width, guess = textWidth(s, font, 20)
      assert.ok(guess >= real && guess < real * 1.14, `${font} "${s}": real ${real.toFixed(1)}, estimate ${guess.toFixed(1)}`)
    }
  }
})
test('untrusted text loses control and direction characters, and is limited in length', () => {
  assert.equal(cleanText('a\u0000b\u202Ec\u2066d\r\n\r\n e\tf', 50), 'a b c d\ne f')
  assert.equal(clusters(cleanText('x'.repeat(500), 220)).length, 220)
  for (const v of [null, 5, {}, undefined]) assert.equal(cleanText(v, 10), '')
})
test('contrast follows the WCAG formula', () => {
  assert.equal(contrast([0, 0, 0], [255, 255, 255]), 21)
  assert.ok(Math.abs(contrast([118, 118, 118], [255, 255, 255]) - 4.54) < 0.01)
  assert.ok(Math.abs(luminance([255, 0, 0]) - 0.2126) < 1e-9)
})
test('a background that is too close to the ink is moved until it is readable', () => {
  const white = [255, 251, 243]
  for (const back of [[255, 255, 255], [200, 210, 90], [120, 120, 130], [10, 10, 10]]) assert.ok(contrast(ensureContrast(back, white, 7), white) >= 7)
  assert.deepEqual(ensureContrast([10, 10, 10], white, 7), [10, 10, 10])
  assert.ok(contrast(ensureContrast([90, 90, 90], [20, 20, 20], 4.5), [20, 20, 20]) >= 4.5)
})
