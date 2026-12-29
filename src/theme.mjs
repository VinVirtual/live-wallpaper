// Reads, checks and prepares a theme file. Everything in it is treated as untrusted text.
import fs from 'node:fs'
import path from 'node:path'
import { PHASES } from './phone/phase.js'
import { WEATHERS } from './phone/weather.js'
import { EFFECTS } from './phone/effects.js'
import { SCENES } from './phone/scenes.js'
import { LANGUAGES, STRING_KEYS } from './phone/words.js'
import { cleanText, clusters } from './phone/text.js'
import { MAX_NOTE } from './phone/compose.js'
import { QUALITY } from './phone/main.js'
import { imageSize } from './sim/shim.mjs'

export const MAX_ART_FILE = 400 * 1024, MAX_ART_TOTAL = 1200 * 1024, MAX_ART_SIDE = 2000, MAX_ART = 8, MAX_NOTES = 400, MAX_THEME_BYTES = 256 * 1024
const PALETTE_KEYS = ['sky', 'glow', 'haze', 'land', 'cloud', 'light']
const KEYS = ['name', 'scene', 'place', 'units', 'clock', 'language', 'strings', 'weather', 'sunTimes', 'notes', 'dates', 'palettes', 'art', 'layout', 'font', 'seed', 'output', 'quality']

export class ThemeError extends Error {
  constructor(problems) { super('The theme has problems:\n' + problems.map((p) => '  - ' + p).join('\n')); this.name = 'ThemeError'; this.problems = problems }
}
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) row = row.reduce((out, up, j) => { out.push(j === 0 ? i : Math.min(up + 1, out[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); return out }, [])
  return row[b.length]
}
const show = (v) => { const s = JSON.stringify(v); return s === undefined ? 'nothing' : s.length > 40 ? s.slice(0, 37) + '...' : s }
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && clusters(v).length <= max
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

function checkDay(s) {
  const m = /^(\d\d)-(\d\d)$/.exec(s)
  if (!m) return false
  const month = Number(m[1]), day = Number(m[2])
  return month >= 1 && month <= 12 && day >= 1 && day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
}

/** Returns { theme, warnings } or throws ThemeError listing every problem at once. */
export function validateTheme(raw) {
  const bad = [], warnings = []
  if (!isObject(raw)) throw new ThemeError(['The file must hold one JSON object: { "name": ..., "place": ... }'])
  const known = (o, keys, where) => {
    for (const k of Object.keys(o)) if (!keys.includes(k)) {
      const near = keys.map((x) => [distance(k.toLowerCase(), x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0]
      bad.push(`${where}unknown field ${show(k)}${near[0] <= 2 ? `, did you mean "${near[1]}"?` : `. Known: ${keys.join(', ')}`}`)
    }
  }
  const choice = (v, list, where, fallback) => { if (v === undefined) return fallback; if (typeof v !== 'string' || !list.includes(v)) bad.push(`${where} must be one of ${list.join(', ')}, not ${show(v)}`); return v }
  const subset = (v, list, where) => { if (v === undefined) return undefined; if (!Array.isArray(v) || !v.length || v.some((x) => !list.includes(x))) { bad.push(`${where} must be a list from: ${list.join(', ')}`); return undefined } return [...v] }
  const flag = (v, where, fallback) => { if (v === undefined) return fallback; if (typeof v !== 'boolean') bad.push(`${where} must be true or false`); return v }
  const range = (v, lo, hi, where, fallback) => { if (v === undefined && fallback !== undefined) return fallback; if (typeof v !== 'number' || !(v >= lo && v <= hi)) bad.push(`${where} must be a number from ${lo} to ${hi}, not ${show(v)}`); return v }
  const note = (v, where) => {
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${where} must be text`); return '' }
    if (clusters(v).length > MAX_NOTE) bad.push(`${where} is ${clusters(v).length} characters long. The limit is ${MAX_NOTE}`)
    return cleanText(v, MAX_NOTE)
  }
  known(raw, KEYS, '')
  if (!isText(raw.name, 60)) bad.push('name must be text, 1 to 60 characters')

  let place = null
  if (!isObject(raw.place)) bad.push('place is missing. Example: { "name": "Bergen", "lat": 60.39, "lon": 5.32, "timezone": "Europe/Oslo" }')
  else {
    known(raw.place, ['name', 'lat', 'lon', 'timezone'], 'place: ')
    place = { lat: range(raw.place.lat, -90, 90, 'place.lat'), lon: range(raw.place.lon, -180, 180, 'place.lon') }
    if (raw.place.name !== undefined && !isText(raw.place.name, 80)) bad.push('place.name must be text, up to 80 characters')
    if (raw.place.timezone === undefined) warnings.push('place.timezone is missing, so times use the clock of the phone. Add one, such as "Europe/Oslo", if you travel')
    else {
      try { new Intl.DateTimeFormat('en', { timeZone: raw.place.timezone }); if (typeof raw.place.timezone !== 'string') throw new Error(); place.timezone = raw.place.timezone } catch (e) { bad.push(`place.timezone ${show(raw.place.timezone)} is not a known time zone. Use a name such as "Europe/Oslo"`) }
    }
  }

  let notes = []
  if (raw.notes !== undefined) {
    if (!Array.isArray(raw.notes) || raw.notes.length > MAX_NOTES) bad.push(`notes must be a list of at most ${MAX_NOTES}`)
    else notes = raw.notes.map((n, i) => {
      const where = `notes[${i}]`
      if (!isObject(n)) return { text: note(n, where) }
      known(n, ['text', 'phases', 'weather'], where + ': ')
      const out = { text: note(n.text, where + '.text') }, phases = subset(n.phases, PHASES, where + '.phases'), weather = subset(n.weather, WEATHERS, where + '.weather')
      return { ...out, ...(phases && { phases }), ...(weather && { weather }) }
    })
  }
  let dates = []
  if (raw.dates !== undefined) {
    if (!Array.isArray(raw.dates) || raw.dates.length > 100) bad.push('dates must be a list of at most 100')
    else dates = raw.dates.map((d, i) => {
      const where = `dates[${i}]`
      if (!isObject(d)) { bad.push(`${where} must be an object with "from"`); return {} }
      known(d, ['from', 'to', 'note', 'effect'], where + ': ')
      for (const k of ['from', 'to']) if ((k === 'from' || d[k] !== undefined) && (typeof d[k] !== 'string' || !checkDay(d[k]))) bad.push(`${where}.${k} must be a real day written as "MM-DD", not ${show(d[k])}`)
      if (d.note === undefined && d.effect === undefined) bad.push(`${where} needs a note, an effect or both`)
      const effect = choice(d.effect, EFFECTS, where + '.effect')
      return { from: d.from, ...(d.to !== undefined && { to: d.to }), ...(d.note !== undefined && { note: note(d.note, where + '.note') }), ...(effect && { effect }) }
    })
  }
  const palettes = {}
  if (raw.palettes !== undefined) {
    if (!isObject(raw.palettes)) bad.push('palettes must be an object, one entry per phase')
    else {
      known(raw.palettes, PHASES, 'palettes: ')
      for (const p of PHASES.filter((x) => raw.palettes[x] !== undefined)) {
        const v = raw.palettes[p], where = `palettes.${p}`
        if (!isObject(v)) { bad.push(`${where} must be an object`); continue }
        known(v, PALETTE_KEYS, where + ': ')
        palettes[p] = {}
        for (const k of PALETTE_KEYS.filter((x) => v[x] !== undefined)) {
          if (k === 'sky' ? !(Array.isArray(v.sky) && v.sky.length === 3 && v.sky.every(isHex)) : !isHex(v[k])) bad.push(`${where}.${k} must be ${k === 'sky' ? 'three colours from top to horizon' : 'a colour'} written as "#rrggbb"`)
          palettes[p][k] = v[k]
        }
      }
    }
  }
  const strings = {}
  if (raw.strings !== undefined) {
    if (!isObject(raw.strings)) bad.push('strings must be an object')
    else { known(raw.strings, STRING_KEYS, 'strings: '); for (const k of STRING_KEYS) if (raw.strings[k] !== undefined) { if (!isText(raw.strings[k], 40)) bad.push(`strings.${k} must be text, up to 40 characters`); else strings[k] = cleanText(raw.strings[k], 40).replace(/\n/g, ' ') } }
  }
  let layout = {}
  if (raw.layout !== undefined) {
    if (!isObject(raw.layout)) bad.push('layout must be an object')
    else { known(raw.layout, ['widgets', 'lift'], 'layout: '); layout = { widgets: choice(raw.layout.widgets, ['top', 'bottom'], 'layout.widgets', 'top'), lift: range(raw.layout.lift, 0, 200, 'layout.lift', 0) } }
  }
  let art = []
  if (raw.art !== undefined) {
    if (!Array.isArray(raw.art) || raw.art.length > MAX_ART) bad.push(`art must be a list of at most ${MAX_ART} pictures`)
    else art = raw.art.map((a, i) => {
      const where = `art[${i}]`
      if (!isObject(a)) { bad.push(`${where} must be an object with "file"`); return {} }
      known(a, ['file', 'x', 'y', 'width', 'z', 'phases', 'weather'], where + ': ')
      if (!isText(a.file, 200)) bad.push(`${where}.file must be the path of a PNG or JPEG beside the theme`)
      const phases = subset(a.phases, PHASES, where + '.phases'), weather = subset(a.weather, WEATHERS, where + '.weather')
      return { file: a.file, x: range(a.x, -0.5, 1.5, where + '.x', 0.5), y: range(a.y, 0, 1.5, where + '.y', 0.7), width: range(a.width, 0.01, 2, where + '.width', 0.4), z: choice(a.z, ['back', 'front'], where + '.z', 'front'), ...(phases && { phases }), ...(weather && { weather }) }
    })
  }
  const theme = {
    name: typeof raw.name === 'string' ? cleanText(raw.name, 60).replace(/\n/g, ' ') : '',
    scene: choice(raw.scene, Object.keys(SCENES), 'scene', 'lake'), place,
    units: choice(raw.units, ['celsius', 'fahrenheit'], 'units', 'celsius'), clock: choice(raw.clock, ['24h', '12h'], 'clock', '24h'),
    language: choice(raw.language, LANGUAGES, 'language', 'en'), strings, weather: flag(raw.weather, 'weather', true), sunTimes: flag(raw.sunTimes, 'sunTimes', true),
    notes, dates, palettes, art, layout, font: choice(raw.font, ['serif-italic', 'serif', 'system'], 'font', 'serif-italic'), output: choice(raw.output, ['base64', 'file'], 'output', 'base64'),
    quality: choice(raw.quality, Object.keys(QUALITY), 'quality', 'normal')
  }
  if (raw.seed !== undefined) { if (!Number.isInteger(raw.seed) || raw.seed < 0 || raw.seed > 1e9) bad.push('seed must be a whole number from 0 to 1000000000'); else theme.seed = raw.seed }
  if (bad.length) throw new ThemeError(bad)
  return { theme, warnings }
}

/** Loads the pictures. They must sit inside the theme's folder, also after following links. */
export function loadArt(theme, folder) {
  const bad = [], root = fs.realpathSync(folder)
  let total = 0
  const art = theme.art.map((a, i) => {
    const where = `art[${i}] ${show(a.file)}`
    let real
    try { real = fs.realpathSync(path.resolve(root, a.file)) } catch (e) { bad.push(`${where}: file not found`); return a }
    if (path.isAbsolute(a.file) || !real.startsWith(root + path.sep)) { bad.push(`${where}: must be inside the theme's folder`); return a }
    const stat = fs.statSync(real)
    if (!stat.isFile()) { bad.push(`${where}: not a file`); return a }
    if (stat.size > MAX_ART_FILE) { bad.push(`${where}: ${Math.round(stat.size / 1024)} KB. The limit is ${MAX_ART_FILE / 1024} KB a picture`); return a }
    total += stat.size
    const bytes = fs.readFileSync(real), size = imageSize(bytes)
    if (!size || !size.width || !size.height) { bad.push(`${where}: not a PNG or JPEG`); return a }
    if (Math.max(size.width, size.height) > MAX_ART_SIDE) { bad.push(`${where}: ${size.width}x${size.height}. The longest side may be ${MAX_ART_SIDE} pixels`); return a }
    const { file, ...rest } = a
    return { ...rest, ratio: Math.round(size.height / size.width * 10000) / 10000, data: bytes.toString('base64') }
  })
  if (total > MAX_ART_TOTAL) bad.push(`The pictures add up to ${Math.round(total / 1024)} KB. The limit is ${MAX_ART_TOTAL / 1024} KB together`)
  if (bad.length) throw new ThemeError(bad)
  return { ...theme, art }
}
export function readTheme(file) {
  let text
  try {
    if (fs.statSync(file).size > MAX_THEME_BYTES) throw new ThemeError([`The theme file is over ${MAX_THEME_BYTES / 1024} KB`])
    text = fs.readFileSync(file, 'utf8')
  } catch (e) { if (e instanceof ThemeError) throw e; throw new ThemeError([`Cannot read ${file}: ${e.code || e.message}`]) }
  let raw
  try { raw = JSON.parse(text) } catch (e) { throw new ThemeError([`Not valid JSON: ${e.message}`]) }
  const { theme, warnings } = validateTheme(raw)
  return { theme: loadArt(theme, path.dirname(path.resolve(file))), warnings }
}
