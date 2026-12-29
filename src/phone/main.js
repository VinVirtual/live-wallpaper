// The part that runs on the phone.
/* global Device, Script, args, config, Data, FileManager, QuickLook, THEME */
import { drawWallpaper, makeState } from './compose.js'
import { getWeather } from './weather.js'

// Pixels drawn, by theme "quality". Shortcuts gives an app little memory, and a canvas takes 4 bytes
// a pixel, so the normal picture is a little smaller than the screen and iOS scales it up.
export const QUALITY = { light: 1300000, normal: 2200000, full: 1320 * 2868 }

export function screenOf(resolution, scale, maxPixels) {
  const w = Math.min(resolution.width, resolution.height), h = Math.max(resolution.width, resolution.height)
  if (!(w > 0) || !(h > 0) || !(scale > 0)) return screenOf({ width: 1179, height: 2556 }, 3, maxPixels)
  return { w: w / scale, h: h / scale, scale: scale * Math.min(1, Math.sqrt(maxPixels / (w * h))) }
}

export async function main() {
  const now = Date.now(), screen = screenOf(Device.screenResolution(), Device.screenScale(), QUALITY[THEME.quality])
  const weather = await getWeather(THEME, now)
  // Text handed over by the shortcut replaces the note for this run.
  const spoken = typeof args.shortcutParameter === 'string' ? args.shortcutParameter : ''
  const image = drawWallpaper(makeState(THEME, now, weather, screen, spoken), screen.scale)
  if (config.runsInApp) { await QuickLook.present(image, true); Script.complete(); return }
  const jpeg = Data.fromJPEG(image)
  if (THEME.output === 'file') {
    const files = FileManager.iCloud(), path = files.joinPath(files.documentsDirectory(), 'live-wallpaper.jpg')
    files.write(path, jpeg)
    Script.setShortcutOutput(path)
  } else Script.setShortcutOutput(jpeg.toBase64String())
  Script.complete()
}
