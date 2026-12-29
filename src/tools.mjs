// Finds ffmpeg. Never looks in the current folder.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export function findFfmpeg(env = process.env) {
  const list = [env.LIVE_WALLPAPER_FFMPEG, ...(env.PATH || '').split(path.delimiter).filter((d) => path.isAbsolute(d)).map((d) => path.join(d, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'))].filter(Boolean)
  for (const f of list) if (fs.existsSync(f)) return f
  const r = spawnSync('python3', ['-I', '-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' })
  const f = r.status === 0 ? r.stdout.trim() : ''
  return f && fs.existsSync(f) ? f : null
}
export function hasX264(ffmpeg) { return /libx264/.test(spawnSync(ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '') }
