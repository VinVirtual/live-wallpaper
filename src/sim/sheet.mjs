// Contact sheets: every phase and weather, and every phone size.
import { createCanvas } from '@napi-rs/canvas'
import { cssFont, paint } from './paint.mjs'
import { checkText, simulate } from './check.mjs'
import { framePhone, roundRect } from './frame.mjs'
import { PHASES, phaseTimes } from '../phone/phase.js'
import { PHONES, safeAreas } from '../phone/safe.js'
import { WEATHERS } from '../phone/weather.js'
import { clockText } from '../phone/compose.js'
import { DAY_MS } from '../phone/sun.js'

const BACK = '#14161b', TEXT = '#eef0f4', SOFT = '#9aa1ad'

/** One moment inside each phase that happens in the solar day around `ms`. */
export function phaseMoments(ms, lat, lon) {
  const today = phaseTimes(ms, lat, lon), next = phaseTimes(ms + DAY_MS, lat, lon)
  const share = { dawn: 0.62, sunrise: 0.4, morning: 0.5, day: 0.5, golden: 0.5, dusk: 0.3, night: 0.45 }
  const out = today.map((p, i) => { const end = i + 1 < today.length ? today[i + 1].at : next.length ? next[0].at : p.at + 3600000; return { phase: p.phase, at: p.at + (end - p.at) * share[p.phase] } })
  return PHASES.map((phase) => out.find((x) => x.phase === phase)).filter(Boolean)
}

export async function weatherSheet(script, theme, ms, phone) {
  const moments = phaseMoments(ms, theme.place.lat, theme.place.lon), w = 176, h = Math.round(w * phone.h / phone.w), gap = 12, left = 104, top = 92
  const canvas = createCanvas(left + moments.length * (w + gap) + 12, top + WEATHERS.length * (h + gap) + 12), g = canvas.getContext('2d')
  g.fillStyle = BACK; g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = TEXT; g.font = cssFont('system', 19); g.fillText(`${theme.name}: every phase and weather`, 14, 32)
  g.textAlign = 'center'
  moments.forEach((m, i) => {
    const x = left + i * (w + gap) + w / 2
    g.fillStyle = TEXT; g.font = cssFont('system', 15); g.fillText(m.phase, x, 62)
    g.fillStyle = SOFT; g.font = cssFont('system', 12); g.fillText(clockText(m.at, theme.place.timezone, theme.clock), x, 80)
  })
  for (const [j, kind] of WEATHERS.entries()) {
    const y = top + j * (h + gap)
    g.textAlign = 'left'; g.fillStyle = TEXT; g.font = cssFont('system', 15); g.fillText(kind, 14, y + h / 2)
    for (const [i, m] of moments.entries()) {
      const out = await simulate(script, { at: m.at, weather: kind, phone }), pic = await paint(out.image, { scale: w / out.image.size.width }), x = left + i * (w + gap)
      g.save(); roundRect(g, x, y, w, h, 16); g.clip(); g.drawImage(pic, x, y, w, h); g.restore()
    }
  }
  return canvas
}

export async function phoneSheet(script, theme, ms) {
  const moments = phaseMoments(ms, theme.place.lat, theme.place.lon), cell = 236, perRow = 6, rows = Math.ceil(PHONES.length / perRow), tall = 552, top = 82
  const canvas = createCanvas(perRow * cell + 24, top + rows * tall + 6), g = canvas.getContext('2d'), problems = []
  g.fillStyle = BACK; g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = TEXT; g.font = cssFont('system', 19); g.fillText(`${theme.name}: every phone size, with the zones kept clear`, 18, 32)
  g.font = cssFont('system', 13); g.fillStyle = SOFT; g.fillText('Outlined: clock, widgets, torch, camera, swipe bar. Dashed: where the words may go.', 18, 56)
  for (const [i, phone] of PHONES.entries()) {
    const m = moments[i % moments.length], kind = WEATHERS[(i * 3) % WEATHERS.length], widgets = theme.layout.widgets || 'top'
    const out = await simulate(script, { at: m.at, weather: kind, phone }), w = 208, k = w / phone.w
    problems.push(...checkText(out.image, phone, widgets).map((p) => `${phone.w}x${phone.h}: ${p}`))
    const framed = framePhone(await paint(out.image, { scale: w / out.image.size.width }), phone.w, phone.h, null)
    const x = 14 + (i % perRow) * cell, y = top + Math.floor(i / perRow) * tall
    g.drawImage(framed, x, y)
    const ox = x + (framed.width - w) / 2, oy = y + (framed.height - phone.h * k) / 2, safe = safeAreas(phone.w, phone.h, widgets)
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,214,102,0.95)'; g.fillStyle = 'rgba(255,214,102,0.1)'
    for (const z of Object.values(safe.zones)) { g.fillRect(ox + z.x * k, oy + z.y * k, z.w * k, z.h * k); g.strokeRect(ox + z.x * k + 0.6, oy + z.y * k + 0.6, z.w * k - 1.2, z.h * k - 1.2) }
    g.setLineDash([5, 4]); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.strokeRect(ox + safe.text.x * k, oy + safe.text.y * k, safe.text.w * k, safe.text.h * k); g.setLineDash([])
    g.fillStyle = TEXT; g.font = cssFont('system', 14); g.fillText(`${phone.w} x ${phone.h}`, x + 8, y + framed.height + 22)
    g.fillStyle = SOFT; g.font = cssFont('system', 11)
    phone.names.replace(/^iPhone /, '').split(', ').reduce((lines, n) => { const last = lines[lines.length - 1]; if (last && (last + ', ' + n).length < 32) lines[lines.length - 1] = last + ', ' + n; else lines.push(n); return lines }, []).slice(0, 3).forEach((l, n) => g.fillText(l, x + 8, y + framed.height + 39 + n * 14))
  }
  return { canvas, problems }
}
