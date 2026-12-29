// A plain phone around a picture, with a made-up lock screen on top, to judge the picture in place.
import { createCanvas } from '@napi-rs/canvas'
import { cssFont } from './paint.mjs'
import { localParts } from '../phone/compose.js'
import { safeAreas } from '../phone/safe.js'

export function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r) }
function sans(size, weight = 500) { return cssFont('system', size).replace(/^500/, String(weight)) }

export function drawLockScreen(g, W, H, k, { at, timezone, language, widgets = true }) {
  const p = localParts(at, timezone), { zones, home } = safeAreas(W, H, 'top')
  const day = new Intl.DateTimeFormat(language || 'en', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(p.year, p.month - 1, p.day))
  g.save(); g.scale(k, k)
  g.fillStyle = 'rgba(255,255,255,0.94)'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  const end = zones.clock.h
  g.font = sans(18, 600); g.fillText(day, W / 2, end - 98)
  g.font = sans(84, 600); g.fillText(`${p.hour}:${String(p.minute).padStart(2, '0')}`, W / 2, end - 18)
  if (widgets) {
    g.fillStyle = 'rgba(255,255,255,0.13)'
    const y = zones.widgets.y + 6, s = 62, all = [s, s, s * 2 + 12], total = all.reduce((a, b) => a + b, 24)
    let x = (W - total) / 2
    for (const w of all) { roundRect(g, x, y, w, s, w === s ? s / 2 : 15); g.fill(); x += w + 12 }
  }
  if (!home) {
    for (const cx of [70, W - 70]) { g.fillStyle = 'rgba(20,20,24,0.42)'; g.beginPath(); g.arc(cx, H - 76, 25, 0, 7); g.fill() }
    g.strokeStyle = g.fillStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 1.7
    roundRect(g, 65, H - 87, 10, 7, 2); g.stroke(); roundRect(g, 67, H - 79, 6, 14, 2); g.stroke()
    roundRect(g, W - 81, H - 83, 22, 15, 4); g.stroke(); g.beginPath(); g.arc(W - 70, H - 75.5, 4, 0, 7); g.stroke()
    roundRect(g, W / 2 - 67, H - 13, 134, 5, 2.5); g.fill()
  }
  g.restore()
}
/** picture: canvas. Returns a canvas with the phone around it; pad is transparent. */
export function framePhone(picture, W, H, lock) {
  const k = picture.width / W, home = H / W < 1.9, side = Math.round(9 * k), top = home ? Math.round(64 * k) : side, r = home ? 2 * k : 50 * k
  const canvas = createCanvas(picture.width + side * 2, picture.height + top * 2), g = canvas.getContext('2d')
  const shell = g.createLinearGradient(0, 0, canvas.width, 0)
  for (const [t, c] of [[0, '#4a4e57'], [0.02, '#8b909b'], [0.05, '#2c2f36'], [0.95, '#2c2f36'], [0.98, '#8b909b'], [1, '#4a4e57']]) shell.addColorStop(t, c)
  g.fillStyle = shell; roundRect(g, 0, 0, canvas.width, canvas.height, home ? 52 * k : r + side); g.fill()
  g.fillStyle = '#050608'; roundRect(g, 2.4 * k, 2.4 * k, canvas.width - 4.8 * k, canvas.height - 4.8 * k, home ? 50 * k : r + side - 2.4 * k); g.fill()
  if (home) { g.strokeStyle = '#4a4e57'; g.lineWidth = 2 * k; g.beginPath(); g.arc(canvas.width / 2, canvas.height - top / 2, 21 * k, 0, 7); g.stroke() }
  g.save(); roundRect(g, side, top, picture.width, picture.height, r); g.clip()
  g.drawImage(picture, side, top)
  g.translate(side, top)
  if (lock) drawLockScreen(g, W, H, k, lock)
  if (!home) { g.fillStyle = '#050608'; roundRect(g, picture.width / 2 - 52 * k, 12 * k, 104 * k, 30 * k, 15 * k); g.fill() }
  g.restore()
  return canvas
}
