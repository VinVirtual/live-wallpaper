// Weather from Open-Meteo: no key, no account. Never throws: the worst case is "no weather".
import { hashText } from './util.js'

export const WEATHERS = ['clear', 'cloudy', 'overcast', 'fog', 'rain', 'snow', 'storm']
export const FRESH_MS = 20 * 60000        // reuse without asking again
export const STALE_MS = 3 * 3600000       // still shown when the network fails
export const TIMEOUT_S = 8

// WMO weather interpretation codes, as documented by Open-Meteo.
export function weatherKind(code) {
  if (!Number.isInteger(code) || code < 0 || code > 99) return null
  if (code <= 1) return 'clear'
  if (code === 2) return 'cloudy'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return null
}
// Two decimals is about a kilometre: enough for weather, and it does not give away an address.
export function weatherUrl(place, units) {
  return 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat.toFixed(2) + '&longitude=' + place.lon.toFixed(2) +
    '&current=temperature_2m,weather_code&temperature_unit=' + (units === 'fahrenheit' ? 'fahrenheit' : 'celsius')
}
export function readWeather(json) {
  const c = json && json.current
  if (!c) return null
  const kind = weatherKind(c.weather_code), temp = c.temperature_2m
  if (!kind || typeof temp !== 'number' || !(temp > -130 && temp < 160)) return null
  return { kind, temp: Math.round(temp) }
}
export function readCache(text, url, now) {
  try {
    const c = JSON.parse(text)
    const age = now - c.at
    if (c.url !== url || !(age >= -60000 && age <= STALE_MS)) return null
    if (!WEATHERS.includes(c.kind) || !Number.isInteger(c.temp)) return null
    return { kind: c.kind, temp: c.temp, age: Math.max(0, age) }
  } catch (e) { return null }
}
/* global FileManager, Request, Timer */
export async function getWeather(theme, now) {
  if (!theme.weather) return null
  const url = weatherUrl(theme.place, theme.units)
  let files = null, path = '', cached = null
  try {
    files = FileManager.local()
    path = files.joinPath(files.cacheDirectory(), 'live-wallpaper-' + hashText(url) + '.json')
    if (files.fileExists(path)) cached = readCache(files.readString(path), url, now)
  } catch (e) { files = null }
  if (cached && cached.age <= FRESH_MS) return cached
  try {
    const req = new Request(url)
    req.timeoutInterval = TIMEOUT_S
    // timeoutInterval only counts idle time, so a slow trickle needs its own limit.
    const timer = new Timer()
    const limit = new Promise((done) => { timer.timeInterval = (TIMEOUT_S + 2) * 1000; timer.schedule(() => done(null)) })
    const json = await Promise.race([req.loadJSON(), limit])
    timer.invalidate()
    const status = req.response ? req.response.statusCode : 0
    const fresh = status === 200 ? readWeather(json) : null
    if (fresh) {
      try { if (files) files.writeString(path, JSON.stringify({ url, at: now, kind: fresh.kind, temp: fresh.temp })) } catch (e) { /* a full disk must not stop the picture */ }
      return fresh
    }
  } catch (e) { /* offline: fall through to the older answer */ }
  return cached
}
