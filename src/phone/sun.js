// Sun and moon, worked out on the phone. No network, no location permission.
// Low-precision solar formulas (Meeus, "Astronomical Algorithms", chapter 25). Everything is in
// UTC milliseconds, so daylight saving cannot shift it: only the printed clock time changes.
export const DAY_MS = 86400000
export const SUNRISE_ALT = -0.833   // upper edge of the sun on a flat horizon, with refraction
export const TWILIGHT_ALT = -6      // civil twilight
const RAD = Math.PI / 180

export function solar(ms) {
  const T = (ms / DAY_MS + 2440587.5 - 2451545) / 36525
  const L0 = 280.46646 + T * (36000.76983 + T * 0.0003032)
  const M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * RAD
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
  const C = Math.sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M) * (0.019993 - 0.000101 * T) + Math.sin(3 * M) * 0.000289
  const node = (125.04 - 1934.136 * T) * RAD
  const lon = (L0 + C - 0.00569 - 0.00478 * Math.sin(node)) * RAD
  const tilt = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(node)) * RAD
  const decl = Math.asin(Math.sin(tilt) * Math.sin(lon))
  const y = Math.tan(tilt / 2) ** 2, l = L0 * RAD
  const eot = 4 / RAD * (y * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * l) - 0.5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M))
  return { decl, eot }              // radians, minutes
}

// Hours since the nearest solar noon, -12 to 12.
export function hourAngle(ms, lon) {
  const h = (ms % DAY_MS) / 3600000 + solar(ms).eot / 60 + lon / 15 - 12
  return h - 24 * Math.round(h / 24)
}
export function sunAltitude(ms, lat, lon) {
  const { decl } = solar(ms), p = lat * RAD
  return Math.asin(Math.sin(p) * Math.sin(decl) + Math.cos(p) * Math.cos(decl) * Math.cos(hourAngle(ms, lon) * 15 * RAD)) / RAD
}
export function nearestNoon(ms, lon) {
  let t = ms
  for (let i = 0; i < 3; i++) t -= hourAngle(t, lon) * 3600000
  return t
}
// When the sun passes `alt` before (dir -1) or after (dir 1) this noon. Null when it never does.
export function sunCrossing(noon, lat, lon, alt, dir) {
  const p = clampLat(lat) * RAD
  let t = noon, cosH = 0
  for (let i = 0; i < 6; i++) {
    const { decl } = solar(t)
    cosH = (Math.sin(alt * RAD) - Math.sin(p) * Math.sin(decl)) / (Math.cos(p) * Math.cos(decl))
    const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD / 15
    t = noon + dir * H * 3600000 + (solar(noon).eot - solar(t).eot) * 60000
  }
  return cosH > 1 || cosH < -1 ? null : t
}
function clampLat(lat) { return Math.max(-89.9, Math.min(89.9, lat)) }

// The solar day around `ms`. polar is 'day' (sun never sets), 'night' (never rises) or null.
export function sunDay(ms, lat, lon) {
  const noon = nearestNoon(ms, lon)
  const at = (alt, dir) => sunCrossing(noon, lat, lon, alt, dir)
  const sunrise = at(SUNRISE_ALT, -1), sunset = at(SUNRISE_ALT, 1)
  const maxAlt = sunAltitude(noon, lat, lon)
  const polar = sunrise !== null && sunset !== null ? null : maxAlt > SUNRISE_ALT ? 'day' : 'night'
  return { noon, sunrise: polar ? null : sunrise, sunset: polar ? null : sunset, dawn: at(TWILIGHT_ALT, -1), dusk: at(TWILIGHT_ALT, 1), maxAlt, polar }
}
// The next sunrise or sunset after `ms`, looking one day ahead. Null in polar day and night.
export function nextSunEvent(ms, lat, lon) {
  const noon = nearestNoon(ms, lon)       // step from noon to noon: stepping from midnight can skip a day
  for (const d of [-1, 0, 1]) {
    const s = sunDay(noon + d * DAY_MS, lat, lon)
    if (s.sunrise !== null && s.sunrise > ms) return { kind: 'sunrise', at: s.sunrise }
    if (s.sunset !== null && s.sunset > ms) return { kind: 'sunset', at: s.sunset }
  }
  return null
}

// Moon age as a fraction of its cycle: 0 new, 0.25 first quarter, 0.5 full. Good to a few hours.
export function moonPhase(ms) {
  const T = (ms / DAY_MS + 2440587.5 - 2451545) / 36525
  const D = 297.8501921 + 445267.1114034 * T, M = (357.5291092 + 35999.0502909 * T) * RAD
  const Mm = (134.9633964 + 477198.8675055 * T) * RAD, F = (93.272095 + 483202.0175233 * T) * RAD, d = D * RAD
  const diff = D + 6.289 * Math.sin(Mm) - 2.1 * Math.sin(M) + 1.274 * Math.sin(2 * d - Mm) + 0.658 * Math.sin(2 * d) + 0.214 * Math.sin(2 * Mm) - 0.114 * Math.sin(2 * F)
  return (((diff % 360) + 360) % 360) / 360
}
