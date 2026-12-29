// A thin layer over Scriptable's DrawContext. Everything outside this file draws in points.
/* global Color, Rect, Point, Path */
import { clamp, mix, toHex } from './util.js'

export function makePen(ctx, scale) {
  const px = (v) => v * scale
  const color = (c, a) => new Color(toHex(c), a === undefined ? 1 : clamp(a, 0, 1))
  const visible = (a) => a === undefined || a > 0.003
  const pen = {
    ctx,
    scale,
    // Filled rectangle on whole pixels, so neighbouring strips leave no seam.
    rect(x, y, w, h, c, a) {
      if (!visible(a)) return
      const x0 = Math.round(px(x)), y0 = Math.round(px(y))
      ctx.setFillColor(color(c, a))
      ctx.fillRect(new Rect(x0, y0, Math.round(px(x + w)) - x0, Math.round(px(y + h)) - y0))
    },
    oval(cx, cy, rx, ry, c, a) {
      if (!visible(a)) return
      ctx.setFillColor(color(c, a))
      ctx.fillEllipse(new Rect(px(cx - rx), px(cy - ry), px(rx * 2), px(ry * 2)))
    },
    path(shapes, c, a) {            // shapes: lists of [x, y], all in one colour and one fill
      if (!visible(a) || !shapes.length) return
      const p = new Path()
      for (const s of shapes) { p.addLines(s.map((q) => new Point(px(q[0]), px(q[1])))); p.closeSubpath() }
      ctx.addPath(p)
      ctx.setFillColor(color(c, a))
      ctx.fillPath()
    },
    blobs(ovals, c, a) {            // [cx, cy, rx, ry] joined into one shape, so overlaps do not show
      if (!visible(a) || !ovals.length) return
      const p = new Path()
      for (const o of ovals) p.addEllipse(new Rect(px(o[0] - o[2]), px(o[1] - o[3]), px(o[2] * 2), px(o[3] * 2)))
      ctx.addPath(p)
      ctx.setFillColor(color(c, a))
      ctx.fillPath()
    },
    lines(list, width, c, a) {      // open lines, one stroke
      if (!visible(a) || !list.length) return
      const p = new Path()
      for (const l of list) p.addLines(l.map((q) => new Point(px(q[0]), px(q[1]))))
      ctx.addPath(p)
      ctx.setStrokeColor(color(c, a))
      ctx.setLineWidth(px(width))
      ctx.strokePath()
    },
    // Vertical gradient. stops: [[position 0 to 1, colour, alpha], ...]
    gradient(x, y, w, h, stops, step) {
      const n = Math.max(1, Math.round(px(h) / (step || 4)))
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        let j = 1
        while (j < stops.length - 1 && t > stops[j][0]) j++
        const a = stops[j - 1], b = stops[j]
        const f = clamp((t - a[0]) / ((b[0] - a[0]) || 1), 0, 1), e = f * f * (3 - 2 * f)
        const k = a[2] === undefined ? undefined : a[2] + (b[2] - a[2]) * e
        pen.rect(x, y + h * i / n, w, h / n, mix(a[1], b[1], e), k)
      }
    },
    // Soft light: rings that add up to `strength` in the middle. fine: smaller steps, for light on a dark sky.
    glow(cx, cy, r, c, strength, squash, fine) {
      if (strength < 0.02) return
      // Rings fainter than about 2% shift the colour, because each one is rounded to whole steps.
      const total = -Math.log(1 - clamp(strength, 0, 0.98)), n = clamp(Math.round(total / (strength > 0.35 && !fine ? 0.03 : 0.021)), 4, 60), each = 1 - Math.exp(-total / n)
      for (let i = 0; i < n; i++) { const k = Math.pow(1 - i / n, 1.7); pen.oval(cx, cy, r * k, r * k * (squash || 1), c, each) }
    }
  }
  return pen
}
