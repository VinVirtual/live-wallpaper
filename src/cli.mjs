#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildScript } from './build.mjs'
import { readTheme, ThemeError } from './theme.mjs'
import { parseDate, parseMoment, zonedToUtc } from './when.mjs'
import { findFfmpeg, hasX264 } from './tools.mjs'
import { suggestAutomations } from './plan.mjs'
import { PHONES } from './phone/safe.js'
import { phaseTimes } from './phone/phase.js'
import { sunDay } from './phone/sun.js'
import { WEATHERS } from './phone/weather.js'
import { clockText } from './phone/compose.js'

const HELP = `live-wallpaper: a lock screen that follows the day, drawn by the phone itself

  new <folder> [--scene lake|coast]     start a theme (theme.json with an example place)
  lint <theme.json>                     check the theme, then run it for every phase, weather and phone size
  build <theme.json> [--out file.js]    write the Scriptable script
  render <theme.json> [--out file.png]  one picture   [--at 2026-06-21T19:30|now] [--weather KIND|live|off]
                                        [--phone 393x852] [--pixels 1080x2400 --scale 2.625] [--frame]
  sheet <theme.json> [--out folder]     contact sheets: phase by weather, and every phone size   [--date 2026-06-21]
  film <theme.json> [--out file.mp4]    one day as a short video   [--date ...] [--weather "clear, rain@14"]
                                        [--start 4] [--seconds 14] [--note "text"]
  times <theme.json> [--date ...]       sunrise, sunset and phases for a day, and which automations to make
  phones                                the phone sizes and the space kept clear on each
  check                                 is this computer ready?

Times are clock times at the theme's place. KIND: ${WEATHERS.join(', ')}.`

const FLAGS = { new: ['scene'], lint: [], build: ['out'], render: ['out', 'at', 'weather', 'phone', 'pixels', 'scale', 'frame'], sheet: ['out', 'date'], film: ['out', 'date', 'weather', 'start', 'seconds', 'note'], times: ['date'], phones: [], check: [], help: [] }
class UsageError extends Error {}

export function parseArgs(argv) {
  const [command = 'help', ...rest] = argv, name = command === '--help' || command === '-h' ? 'help' : command
  if (!Object.hasOwn(FLAGS, name)) throw new UsageError(`Unknown command "${command}". Run: live-wallpaper help`)
  const options = {}, files = []
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) { files.push(rest[i]); continue }
    const [key, ...value] = rest[i].slice(2).split('=')
    if (!FLAGS[name].includes(key)) throw new UsageError(`"${name}" has no option --${key}`)
    if (key === 'frame') options.frame = true
    else {
      options[key] = value.length ? value.join('=') : rest[++i]
      if (options[key] === undefined) throw new UsageError(`--${key} needs a value`)
    }
  }
  const wanted = ['phones', 'check', 'help'].includes(name) ? 0 : 1
  if (files.length !== wanted) throw new UsageError(wanted ? `"${name}" needs one ${name === 'new' ? 'folder' : 'theme file'}. Run: live-wallpaper help` : `"${name}" takes no file`)
  return { command: name, file: files[0], options }
}
const say = (s) => process.stdout.write(s + '\n')
function load(file) {
  const { theme, warnings } = readTheme(file)
  for (const w of warnings) say(`note: ${w}`)
  return { theme, script: buildScript(theme) }
}
function dayStart(theme, options, hour = 12) {
  const zone = theme.place.timezone
  if (options.date) return zonedToUtc({ ...parseDate(options.date), hour: Math.floor(hour), minute: Math.round((hour % 1) * 60) }, zone)
  const now = new Date(), d = now.toISOString().slice(0, 10)
  return zonedToUtc({ ...parseDate(d), hour: Math.floor(hour), minute: Math.round((hour % 1) * 60) }, zone)
}
function pickPhone(options) {
  const pair = (s, what) => { const m = /^(\d{2,4})x(\d{2,4})$/.exec(s); if (!m) throw new UsageError(`${what} must look like 393x852`); return [+m[1], +m[2]] }
  if (options.pixels) {
    const [w, h] = pair(options.pixels, '--pixels'), scale = Number(options.scale || 3)
    if (!(scale >= 1 && scale <= 4) || w < 300 || h < w) throw new UsageError('--pixels must be a portrait size of at least 300 across, and --scale a number from 1 to 4')
    return { w: w / scale, h: h / scale, scale }
  }
  const [w, h] = pair(options.phone || '393x852', '--phone'), phone = PHONES.find((p) => p.w === w && p.h === h)
  if (!phone) throw new UsageError(`Unknown phone ${w}x${h}. Run "live-wallpaper phones", or use --pixels`)
  return phone
}
function write(file, data) { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, data); say(`wrote ${file} (${data.length > 1e6 ? (data.length / 1e6).toFixed(1) + ' MB' : Math.round(data.length / 1000) + ' KB'})`) }

const commands = {
  help() { say(HELP) },
  new({ file, options }) {
    const target = path.join(file, 'theme.json'), scene = options.scene || 'lake'
    if (!['lake', 'coast'].includes(scene)) throw new UsageError('--scene must be lake or coast')
    if (fs.existsSync(target)) throw new UsageError(`${target} already exists. Nothing was changed`)
    write(target, fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', scene + '.json')))
    say(`Next: put your place, units and notes in it, then run: live-wallpaper lint ${target}`)
  },
  async lint({ file }) {
    const { theme, script } = load(file), { lintTheme } = await import('./lint.mjs')
    const r = await lintTheme(theme, script)
    for (const p of r.problems) say(`ERROR ${p}`)
    say(`${r.pictures} pictures checked. Script ${Math.round(script.length / 1024)} KB, at most ${r.maxOps} drawing steps, a canvas of ${r.canvasMb.toFixed(1)} MB, lowest text contrast ${r.worst.toFixed(1)} to 1.`)
    say(r.problems.length ? `${r.problems.length} problems` : 'The theme is ready to build')
    return r.problems.length ? 1 : 0
  },
  build({ file, options }) {
    const { script } = load(file)
    write(options.out || path.join(path.dirname(file), 'live-wallpaper.js'), Buffer.from(script))
    say('Next: put this file in the Scriptable folder of iCloud Drive, or paste it into a new script. See references/iphone-setup.md')
  },
  async render({ file, options }) {
    const { theme, script } = load(file), { simulate } = await import('./sim/check.mjs'), { paint } = await import('./sim/paint.mjs'), { runScript } = await import('./sim/shim.mjs')
    const phone = pickPhone(options), at = parseMoment(options.at || 'now', theme.place.timezone), kind = options.weather || 'clear'
    let out
    if (kind === 'live') {
      out = await runScript(script, { now: at, pixels: { w: Math.round(phone.w * phone.scale), h: Math.round(phone.h * phone.scale) }, scale: phone.scale, fetch: async (url) => { const r = await fetch(url, { headers: { 'User-Agent': 'live-wallpaper/1.0' }, signal: AbortSignal.timeout(8000) }); return { status: r.status, json: await r.json() } } })
    } else {
      if (kind !== 'off' && !WEATHERS.includes(kind)) throw new UsageError(`--weather must be live, off or one of ${WEATHERS.join(', ')}`)
      out = await simulate(script, { at, weather: kind === 'off' ? null : kind, phone })
    }
    let picture = await paint(out.image)
    if (options.frame) { const { framePhone } = await import('./sim/frame.mjs'); picture = framePhone(picture, phone.w, phone.h, { at, timezone: theme.place.timezone, language: theme.language }) }
    const target = options.out || path.join(path.dirname(file), 'out', 'wallpaper.png')
    write(target, /\.jpe?g$/i.test(target) ? picture.toBuffer('image/jpeg', 90) : picture.toBuffer('image/png'))
  },
  async sheet({ file, options }) {
    const { theme, script } = load(file), { phoneSheet, weatherSheet } = await import('./sim/sheet.mjs'), at = dayStart(theme, options), dir = options.out || path.join(path.dirname(file), 'out')
    write(path.join(dir, 'sheet-weather.jpg'), (await weatherSheet(script, theme, at, PHONES.find((p) => p.w === 393))).toBuffer('image/jpeg', 88))
    const phones = await phoneSheet(script, theme, at)
    write(path.join(dir, 'sheet-phones.jpg'), phones.canvas.toBuffer('image/jpeg', 88))
    for (const p of phones.problems) say(`ERROR ${p}`)
    say('Open both pictures and look at them before you build.')
    return phones.problems.length ? 1 : 0
  },
  async film({ file, options }) {
    const { theme, script } = load(file), { makeFilm, parseTimeline } = await import('./sim/film.mjs')
    const ffmpeg = findFfmpeg()
    if (!ffmpeg) throw new Error('ffmpeg was not found. Install it, or set LIVE_WALLPAPER_FFMPEG to its path')
    const hour = Number(options.start || 4), seconds = Number(options.seconds || 14)
    if (!(hour >= 0 && hour < 24) || !(seconds >= 1 && seconds <= 60)) throw new UsageError('--start must be 0 to 23 and --seconds 1 to 60')
    const target = options.out || path.join(path.dirname(file), 'out', 'day.mp4')
    fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true })
    await makeFilm({ script, theme, start: dayStart(theme, options, hour), timeline: parseTimeline(options.weather || 'clear'), phone: PHONES.find((p) => p.w === 393), note: options.note, ffmpeg, out: target, seconds, onFrame: (n, all) => { if (n % 60 === 0 || n === all) say(`frame ${n} of ${all}`) } })
    say(`wrote ${target} (${(fs.statSync(target).size / 1e6).toFixed(1)} MB)`)
  },
  times({ file, options }) {
    const { theme } = readTheme(file), at = dayStart(theme, options), { lat, lon, timezone, name } = { name: '', ...theme.place }, t = (ms) => clockText(ms, timezone, theme.clock), s = sunDay(at, lat, lon)
    say(`Around noon on ${options.date || 'today'}${timezone ? `, clock of ${timezone}` : ', clock of this computer'}`)
    say(s.polar ? (s.polar === 'day' ? 'The sun does not set on this day.' : 'The sun does not rise on this day.') : `Sunrise ${t(s.sunrise)}, sunset ${t(s.sunset)}`)
    say(`Highest sun ${t(s.noon)}, ${s.maxAlt.toFixed(1)} degrees\n\nPhases:`)
    for (const p of phaseTimes(at, lat, lon)) say(`  ${t(p.at).padStart(8)}  ${p.phase}`)
    say('\nAutomations to make in Shortcuts (each one runs the same shortcut):')
    for (const a of suggestAutomations(at, lat, lon, t)) say(`  - ${a}`)
  },
  phones() { for (const p of PHONES) say(`${p.w}x${p.h}  ${String(p.w * p.scale).padStart(4)}x${p.h * p.scale}  ${p.names}`); say('Other sizes work with the same rules. The folding iPhone Duo has not been worked out.') },
  async check() {
    const lines = [], major = Number(process.versions.node.split('.')[0])
    lines.push([major >= 20, `Node.js ${process.versions.node}`, 'Install version 20 or newer from https://nodejs.org'])
    let canvas = false
    try { await import('@napi-rs/canvas'); canvas = true } catch (e) { /* reported below */ }
    lines.push([canvas, '@napi-rs/canvas (draws the previews)', 'Run "npm ci" in the skill folder'])
    for (const [ok, what, fix] of lines) say(`${ok ? 'ok   ' : 'MISS '} ${what}${ok ? '' : '\n      ' + fix}`)
    const ff = findFfmpeg()
    say(ff && hasX264(ff) ? 'ok    ffmpeg with libx264 (for "film")' : 'skip  ffmpeg with libx264 is missing. Only "film" needs it. Install ffmpeg or set LIVE_WALLPAPER_FFMPEG')
    return lines.every((l) => l[0]) ? 0 : 1
  }
}

export async function run(argv) {
  try {
    const args = parseArgs(argv)
    return (await commands[args.command](args)) || 0
  } catch (e) {
    process.stderr.write((e instanceof ThemeError || e instanceof UsageError ? e.message : `Error: ${e.message}`) + '\n')
    return e instanceof UsageError ? 2 : 1
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await run(process.argv.slice(2))
