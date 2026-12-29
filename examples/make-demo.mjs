// Makes every picture and film in this folder from the two example themes.
//   node examples/make-demo.mjs            all of it (the film needs ffmpeg)
//   node examples/make-demo.mjs hero       only the picture at the top of the README
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { buildScript } from '../src/build.mjs'
import { run } from '../src/cli.mjs'
import { simulate } from '../src/sim/check.mjs'
import { framePhone } from '../src/sim/frame.mjs'
import { paint } from '../src/sim/paint.mjs'
import { findFfmpeg } from '../src/tools.mjs'
import { readTheme } from '../src/theme.mjs'
import { parseMoment } from '../src/when.mjs'
import { PHONES } from '../src/phone/safe.js'

const here = path.dirname(fileURLToPath(import.meta.url)), only = process.argv[2], phone = PHONES.find((p) => p.w === 393)
const load = (name) => { const { theme } = readTheme(path.join(here, name, 'theme.json')); return { theme, script: buildScript(theme) } }

async function hero() {
  const shots = [['lake', '2026-09-26T06:45', 'clear'], ['lake', '2026-05-28T09:30', 'cloudy'], ['coast', '2026-11-20T19:35', 'clear'], ['lake', '2026-10-22T14:30', 'rain'], ['lake', '2026-01-18T14:10', 'snow'], ['lake', '2026-09-26T19:52', 'clear'], ['coast', '2026-10-26T23:30', 'clear']]
  const canvas = createCanvas(1960, 640), g = canvas.getContext('2d'), back = g.createLinearGradient(0, 0, 1960, 640)
  back.addColorStop(0, '#e9e4da'); back.addColorStop(1, '#d5dbe0')
  g.fillStyle = back; g.fillRect(0, 0, 1960, 640)
  for (const [i, [name, when, weather]] of shots.entries()) {
    const { theme, script } = load(name), at = parseMoment(when, theme.place.timezone), out = await simulate(script, { at, weather, phone, temp: { snow: -3, rain: 8 }[weather] ?? 14 })
    const framed = framePhone(await paint(out.image, { scale: 504 / out.image.size.width }), phone.w, phone.h, { at, timezone: theme.place.timezone, widgets: false })
    const w = 250, h = w * framed.height / framed.width
    g.save(); g.shadowColor = 'rgba(30,34,44,0.38)'; g.shadowBlur = 26; g.shadowOffsetY = 14
    g.drawImage(framed, 32 + i * 274, 46, w, h); g.restore()
  }
  fs.writeFileSync(path.join(here, 'hero.jpg'), canvas.toBuffer('image/jpeg', 90))
}
if (!only || only === 'hero') await hero()
if (!only || only === 'sheets') for (const [name, date] of [['lake', '2026-09-26'], ['coast', '2026-11-20']]) {
  const file = path.join(here, name, 'theme.json')
  if (await run(['sheet', file, '--date', date, '--out', path.join(here, name)])) process.exitCode = 1
  await run(['build', file])
}
function loop() {
  const lake = path.join(here, 'lake'), r = spawnSync(findFfmpeg(), ['-y', '-loglevel', 'error', '-i', path.join(lake, 'day.mp4'), '-vf', 'fps=12,scale=300:-2', '-c:v', 'libwebp', '-loop', '0', '-quality', '62', '-compression_level', '6', path.join(lake, 'day.webp')], { encoding: 'utf8' })
  if (r.status) throw new Error(r.stderr)
}
if (!only || only === 'film') process.exitCode ||= await run(['film', path.join(here, 'lake', 'theme.json'), '--date', '2026-09-26', '--seconds', '14', '--out', path.join(here, 'lake', 'day.mp4'), '--note', 'Small steps still climb the mountain.', '--weather', 'clear, cloudy@6, rain@8, cloudy@11, clear@13'])
if ((!only || only === 'film') && !process.exitCode) loop()
