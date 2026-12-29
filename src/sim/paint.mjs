// Paints what the simulator recorded onto a real canvas.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'

const fonts = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'fonts')
GlobalFonts.registerFromPath(path.join(fonts, 'gelasio-Gelasio.ttf'), 'LW Serif')
GlobalFonts.registerFromPath(path.join(fonts, 'gelasio-Gelasio-Italic.ttf'), 'LW Serif Italic')
GlobalFonts.registerFromPath(path.join(fonts, 'inter-Inter.ttf'), 'LW Sans')
const REST = "'Noto Sans CJK JP', 'Noto Color Emoji', sans-serif"
export function cssFont(name, size) {
  if (name === 'Georgia') return `400 ${size}px 'LW Serif', ${REST}`
  if (name === 'Georgia-Italic') return `italic 400 ${size}px 'LW Serif Italic', ${REST}`
  return `500 ${size}px 'LW Sans', ${REST}`
}
const css = (c) => { const n = parseInt(c.hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${c.alpha})` }
function trace(g, parts) {
  g.beginPath()
  for (const p of parts) {
    if (p[0] === 'M') g.moveTo(p[1], p[2])
    else if (p[0] === 'L') g.lineTo(p[1], p[2])
    else if (p[0] === 'Z') g.closePath()
    else { const rx = p[3] / 2, ry = p[4] / 2; g.moveTo(p[1] + p[3], p[2] + ry); g.ellipse(p[1] + rx, p[2] + ry, rx, ry, 0, 0, Math.PI * 2); g.closePath() }
  }
}
/** image: what the script drew. scale shrinks the result (0.5 is half size). skipText leaves the words out, onlyText keeps nothing else. */
export async function paint(image, { scale = 1, skipText = false, onlyText = false } = {}) {
  const canvas = createCanvas(Math.round(image.size.width * scale), Math.round(image.size.height * scale)), g = canvas.getContext('2d')
  g.scale(canvas.width / image.size.width, canvas.height / image.size.height)
  for (const o of image._ops) {
    if (onlyText && o.op !== 'text') continue
    if (o.op === 'rect') {
      g.fillStyle = css(o.c)
      // Whole pixels at any scale, or the strips of a gradient would show seams.
      const kx = canvas.width / image.size.width, ky = canvas.height / image.size.height
      const x0 = Math.round(o.r[0] * kx), y0 = Math.round(o.r[1] * ky), x1 = Math.round((o.r[0] + o.r[2]) * kx), y1 = Math.round((o.r[1] + o.r[3]) * ky)
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(x0, y0, x1 - x0, y1 - y0); g.restore()
    } else if (o.op === 'oval') { g.fillStyle = css(o.c); g.beginPath(); g.ellipse(o.r[0] + o.r[2] / 2, o.r[1] + o.r[3] / 2, Math.abs(o.r[2] / 2), Math.abs(o.r[3] / 2), 0, 0, Math.PI * 2); g.fill() }
    else if (o.op === 'fill') { g.fillStyle = css(o.c); trace(g, o.p); g.fill() }
    else if (o.op === 'line') { g.strokeStyle = css(o.c); g.lineWidth = o.w; trace(g, o.p); g.stroke() }
    else if (o.op === 'image') g.drawImage(await loadImage(o.source), ...o.r)
    else if (o.op === 'text' && !skipText) {
      g.font = cssFont(o.font, o.size); g.fillStyle = css(o.c); g.textBaseline = 'alphabetic'; g.textAlign = o.align
      const x = o.align === 'center' ? o.r[0] + o.r[2] / 2 : o.align === 'right' ? o.r[0] + o.r[2] : o.r[0]
      g.fillText(o.text, x, o.r[1] + o.size * 0.95)
    }
  }
  return canvas
}
