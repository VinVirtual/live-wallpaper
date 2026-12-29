// One day in a few seconds: the real script, run once for every frame.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createCanvas } from '@napi-rs/canvas'
import { paint } from './paint.mjs'
import { simulate } from './check.mjs'
import { framePhone } from './frame.mjs'
import { WEATHERS } from '../phone/weather.js'
import { mix, parseHex, smooth, toHex } from '../phone/util.js'

/** "clear, cloudy@11, rain@14.5" to [[0, 'clear'], [11, 'cloudy'], [14.5, 'rain']] (hours after the start). */
export function parseTimeline(text) {
  const list = text.split(',').map((s, i) => {
    const [kind, hour = i === 0 ? '0' : ''] = s.trim().split('@'), h = hour === '' ? NaN : Number(hour)
    if (!WEATHERS.includes(kind) || !(h >= 0 && h <= 24)) throw new Error(`"${s.trim()}" is not a weather step. Write them as clear, cloudy@11, rain@14`)
    return [h, kind]
  })
  if (list.some((s, i) => i && s[0] <= list[i - 1][0])) throw new Error('Weather steps must be in time order')
  return list
}
/** The weather at `hour`, and how far it has blended into the next one (over half an hour). */
export function weatherAt(timeline, hour) {
  let i = 0
  while (i + 1 < timeline.length && hour >= timeline[i + 1][0]) i++
  const next = timeline[i + 1]
  return next ? { from: timeline[i][1], to: next[1], blend: smooth(next[0] - 0.6, next[0], hour) } : { from: timeline[i][1], to: null, blend: 0 }
}

export async function makeFilm({ script, theme, start, timeline, phone, note, ffmpeg, out, seconds = 14, fps = 30, size = [720, 1280], onFrame }) {
  const [W, H] = size, count = Math.round(seconds * fps), tall = Math.round(H * 0.915 - 18 * H * 0.915 / phone.h)
  const args = ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]
  const child = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] })
  let log = '', failed = null
  child.stderr.on('data', (d) => { log += d })
  child.stdin.on('error', () => { /* reported through the exit code */ })
  const closed = new Promise((resolve) => { child.on('error', (e) => { failed = e; resolve(-1) }); child.on('close', resolve) })
  const draw = async (at, weather) => (await simulate(script, { at, weather, phone, input: note })).image
  for (let i = 0; i < count && !failed && child.exitCode === null; i++) {
    const hour = i / count * 24, at = start + hour * 3600000, w = weatherAt(timeline, hour)
    const from = await draw(at, w.from), scale = tall / from.size.height, pic = await paint(from, { scale, skipText: w.blend > 0 })
    if (w.blend > 0) {              // blend the two skies, but never two captions
      const to = await draw(at, w.to), g = pic.getContext('2d')
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = w.blend; g.drawImage(await paint(to, { scale, skipText: true }), 0, 0)
      g.globalAlpha = 1; g.drawImage(await paint(w.blend < 0.5 ? from : to, { scale, onlyText: true }), 0, 0)
    }
    const px = pic.getContext('2d').getImageData(4, Math.round(pic.height * 0.3), 1, 1).data
    const tint = mix([px[0], px[1], px[2]], [14, 16, 22], 0.72), frame = createCanvas(W, H), g = frame.getContext('2d')
    const back = g.createLinearGradient(0, 0, 0, H)
    back.addColorStop(0, toHex(mix(tint, parseHex('#0c0e13'), 0.1))); back.addColorStop(1, toHex(mix(tint, parseHex('#0c0e13'), 0.6)))
    g.fillStyle = back; g.fillRect(0, 0, W, H)
    const framed = framePhone(pic, phone.w, phone.h, { at, timezone: theme.place.timezone, language: theme.language })
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 50; g.shadowOffsetY = 18
    g.drawImage(framed, Math.round((W - framed.width) / 2), Math.round((H - framed.height) / 2))
    if (!child.stdin.write(Buffer.from(g.getImageData(0, 0, W, H).data.buffer))) await Promise.race([once(child.stdin, 'drain'), closed])
    if (onFrame) onFrame(i + 1, count)
  }
  child.stdin.end()
  const code = await closed
  if (code !== 0) throw new Error(`ffmpeg stopped: ${failed ? failed.message : log.trim().slice(-400)}`)
}
