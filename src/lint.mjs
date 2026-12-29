// Runs the finished script for every phase, weather and phone size and measures the result.
import { checkText, measureContrast, MIN_CONTRAST, simulate } from './sim/check.mjs'
import { phaseMoments } from './sim/sheet.mjs'
import { PHONES } from './phone/safe.js'
import { WEATHERS } from './phone/weather.js'

// A day in every season, so snow, blossom and low sun are all covered.
const DAYS = [[0, 12], [3, 14], [6, 3], [9, 14]]
export async function lintTheme(theme, script, year = 2026) {
  const { lat, lon } = theme.place, problems = new Set(), widgets = theme.layout.widgets || 'top'
  let pictures = 0, maxOps = 0, maxPixels = 0, worst = Infinity
  const look = async (phone, at, weather, phase, measure) => {
    const out = await simulate(script, { at, weather, phone }), where = `${phone.w}x${phone.h} ${phase} ${weather || 'offline'}`
    pictures++
    maxOps = Math.max(maxOps, out.image._ops.length)
    maxPixels = Math.max(maxPixels, out.image.size.width * out.image.size.height)
    for (const p of checkText(out.image, phone, widgets)) problems.add(`${where}: ${p}`)
    if (!measure || !out.image._ops.some((o) => o.op === 'text')) return
    const c = await measureContrast(out.image)
    worst = Math.min(worst, c)
    if (c < MIN_CONTRAST) problems.add(`${where}: text contrast is only ${c.toFixed(1)} to 1, below ${MIN_CONTRAST}`)
  }
  const main = PHONES.find((p) => p.w === 393)
  for (const [d, [month, day]] of DAYS.entries()) {
    const moments = phaseMoments(Date.UTC(year, month, day, 12) - lon * 240000, lat, lon)
    for (const [i, m] of moments.entries()) {
      for (const [j, kind] of WEATHERS.entries()) if ((i + j + d) % 2 === 0) await look(main, m.at, kind, m.phase, true)
      await look(PHONES[(i + d * 3) % PHONES.length], m.at, null, m.phase, true)
    }
  }
  const noon = phaseMoments(Date.UTC(year, 6, 3, 12) - lon * 240000, lat, lon)[0]
  for (const phone of PHONES) await look(phone, noon.at, 'cloudy', noon.phase, false)
  // Every note must fit, on the narrowest and the shortest phone.
  const notes = [...theme.notes, ...theme.dates.filter((x) => x.note)].map((n) => n.text || n.note)
  for (const phone of [PHONES[0], PHONES[2]]) for (const n of notes) {
    const out = await simulate(script, { at: noon.at, weather: 'cloudy', phone, input: n })
    for (const p of checkText(out.image, phone, widgets)) problems.add(`${phone.w}x${phone.h}: ${p}`)
    if (out.image._ops.some((o) => o.op === 'text' && o.text.endsWith('…')) && !n.endsWith('…')) problems.add(`the note "${n.slice(0, 40)}..." is too long for a ${phone.w}x${phone.h} screen and gets cut`)
    pictures++
  }
  return { problems: [...problems], pictures, maxOps, canvasMb: maxPixels * 4 / 1048576, worst: worst === Infinity ? 21 : worst }
}
