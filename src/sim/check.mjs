// Measures finished pictures: is the text clear of the clock and buttons, inside its box, and readable?
import { createCanvas } from '@napi-rs/canvas'
import { cssFont, paint } from './paint.mjs'
import { runScript } from './shim.mjs'
import { overlaps, safeAreas } from '../phone/safe.js'
import { contrast, parseHex } from '../phone/util.js'
import { MIN_CONTRAST } from '../phone/compose.js'

export const MAX_OPS = 20000
const WMO = { clear: 0, cloudy: 2, overcast: 3, fog: 45, rain: 63, snow: 73, storm: 95 }
const ruler = createCanvas(8, 8).getContext('2d')

/** Runs the script for one moment, weather and phone. weather: a kind, or null for "offline". */
export function simulate(script, { at, weather, temp = 12, phone, input, runsInApp }) {
  return runScript(script, {
    now: at, pixels: { w: Math.round(phone.w * phone.scale), h: Math.round(phone.h * phone.scale) }, scale: phone.scale, input, runsInApp,
    fetch: weather ? async () => ({ status: 200, json: { current: { temperature_2m: temp, weather_code: WMO[weather] } } }) : undefined
  })
}
export function checkText(image, phone, widgets) {
  const k = image.size.width / phone.w, { zones } = safeAreas(phone.w, phone.h, widgets), problems = []
  for (const o of image._ops.filter((x) => x.op === 'text')) {
    ruler.font = cssFont(o.font, o.size)
    const width = ruler.measureText(o.text).width
    if (width > o.r[2]) problems.push(`"${o.text}" is wider than its box`)
    const box = { x: (o.r[0] + (o.r[2] - width) / 2) / k, y: o.r[1] / k, w: width / k, h: o.size * 1.3 / k }
    if (box.x < 0 || box.x + box.w > phone.w || box.y < 0 || box.y + box.h > phone.h) problems.push(`"${o.text}" runs off the screen`)
    for (const [name, z] of Object.entries(zones)) if (overlaps(box, z)) problems.push(`"${o.text}" sits under the ${name}`)
  }
  if (image._ops.length > MAX_OPS) problems.push(`${image._ops.length} drawing steps, over the limit of ${MAX_OPS}`)
  return problems
}
/** The worst contrast between the letters and the real pixels behind them (darkest or lightest 0.5% ignored). */
export async function measureContrast(image, scale = 0.34) {
  const canvas = await paint(image, { scale, skipText: true }), g = canvas.getContext('2d')
  let worst = Infinity
  for (const o of image._ops.filter((x) => x.op === 'text')) {
    ruler.font = cssFont(o.font, o.size)
    const w = Math.min(ruler.measureText(o.text).width, o.r[2]), x = o.r[0] + (o.r[2] - w) / 2
    const d = g.getImageData(Math.floor(x * scale), Math.floor(o.r[1] * scale), Math.max(1, Math.ceil(w * scale)), Math.max(1, Math.ceil(o.size * 1.3 * scale))).data
    const ink = parseHex(o.c.hex), all = []
    for (let i = 0; i < d.length; i += 4) all.push(contrast(ink, [d[i], d[i + 1], d[i + 2]]))
    all.sort((a, b) => a - b)
    worst = Math.min(worst, all[Math.floor(all.length * 0.005)])
  }
  return worst
}
export { MIN_CONTRAST }
