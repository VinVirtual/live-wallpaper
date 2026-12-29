// The scenes. Each one draws everything between the sky and the text.
import { clamp, lerp, mix, randomFrom, smooth } from './util.js'
import { AIR, mistBand, wisps } from './sky.js'
import { closed, crown, drawWater, forest, grass, heightAt, mirrored, pine, ridge, ripples, shadedFaces, snowCap } from './land.js'

export const PALETTES = {
  night: { sky: ['#060a1c', '#101c40', '#2b3f6e'], glow: '#6f8ac8', haze: '#1d2c52', land: '#070d19', cloud: '#33436e', light: '#ffcf7d' },
  dawn: { sky: ['#1a2452', '#5b558f', '#eda695'], glow: '#ffb58c', haze: '#5d5a88', land: '#11172b', cloud: '#a287ae', light: '#ffcf7d' },
  sunrise: { sky: ['#35568f', '#c093a6', '#ffcf9a'], glow: '#ffd890', haze: '#8d82a2', land: '#1a2233', cloud: '#ffcdb4', light: '#ffd58c' },
  morning: { sky: ['#2f70b2', '#7fb6da', '#f0e6d2'], glow: '#fff1c8', haze: '#8babc4', land: '#15332f', cloud: '#ffffff', light: '#ffe3ae' },
  day: { sky: ['#2465ae', '#5fa6d8', '#cfe9f2'], glow: '#fffbe4', haze: '#7fa8c4', land: '#14362f', cloud: '#ffffff', light: '#ffe3ae' },
  golden: { sky: ['#34548c', '#c98d8c', '#ffc97a'], glow: '#ffc465', haze: '#9c7d88', land: '#221f2d', cloud: '#ffd3a4', light: '#ffd58c' },
  dusk: { sky: ['#12193f', '#5a4080', '#ee8070'], glow: '#ff8f68', haze: '#4e4072', land: '#0e1124', cloud: '#87608f', light: '#ffcf7d' }
}
const SNOW = [238, 243, 250], AUTUMN = [[214, 132, 44], [196, 92, 40], [226, 172, 66]], BLOSSOM = [[244, 190, 204], [250, 214, 220], [232, 160, 184]]

// Colours of things under the present light.
function lightOn(st, c) {
  const day = smooth(-9, 12, st.alt), warm = (1 - smooth(6, 22, st.alt)) * smooth(-8, 0, st.alt)
  const lit = mix(mix(st.pal.land, st.pal.haze, 0.55), c, lerp(0.16, 0.86, day))
  return mix(lit, st.pal.glow, warm * 0.22 * AIR[st.kind].sun)
}
function sunSide(st) { const s = st.alt > -8 ? st.path.sun.x : st.path.moon.x; return s < st.W / 2 ? -1 : 1 }

function mountain(pen, st, line, base, c, opt) {
  const side = -sunSide(st)
  pen.path([closed(line, base)], c)
  if (opt.snow !== undefined) {
    const white = mix(lightOn(st, SNOW), c, 0.1)
    pen.path([snowCap(line, opt.snow, opt.rag, opt.seed + 9)], white, opt.white)
  }
  pen.path(shadedFaces(line, base, side, opt.seed + 4, opt.min), mix(c, st.pal.sky[0], 0.5), opt.shade)
}
function trees(pen, list, c, lit, side, litAlpha) {
  for (let i = 0; i < list.length; i += 24) pen.path(list.slice(i, i + 24).map((t) => pine(t.x, t.base, t.h, t.seed, 0)), c)
  if (lit) for (let i = 0; i < list.length; i += 24) pen.path(list.slice(i, i + 24).map((t) => pine(t.x, t.base, t.h, t.seed, side)), lit, litAlpha)
}

// The near hill. Text sits on it, so its colour is chosen for contrast, not for looks alone.
function foreground(pen, st, bump) {
  const { W, H, crest, pal, textBack } = st, side = sunSide(st)
  const line = ridge(W, crest + 14, bump, 5, st.seed + 70, 4)
  const turf = lightOn(st, st.season === 'autumn' ? [140, 112, 62] : [84, 122, 70])
  const rim = mix(mix(pal.land, st.whiteGround ? pal.haze : turf, 0.42), pal.glow, 0.06 * AIR[st.kind].sun)
  const white = st.whiteGround ? 0.62 : 0
  const top = mix(rim, lightOn(st, SNOW), white)
  pen.path(grass(line, st.seed + 71, st.whiteGround ? 5 : 9, 0.1), mix(top, pal.land, 0.35))
  pen.path([closed(line, H + 2)], top)
  const from = st.text.y - 34
  pen.gradient(0, from, W, 28, [[0, st.textBack, 0], [1, textBack, 1]], 2)
  pen.rect(0, from + 28, W, H - from - 28, textBack)
  // A darker rise below the words, behind the torch and camera buttons.
  const low = st.text.y + st.text.h + 10, night = mix(textBack, [0, 0, 0], 0.3)
  if (H - low > 40) {
    const rise = ridge(W, low + 44, [[0, 34, 0.55], [1, 26, 0.5]], 4, st.seed + 76, 4)
    pen.path(grass(rise, st.seed + 77, 15, 0.25), mix(textBack, night, 0.7))
    pen.path([closed(rise, H + 2)], night)
    pen.gradient(0, low + 60, W, H - low - 60, [[0, night, 0], [1, mix(night, [0, 0, 0], 0.45), 1]], 4)
  }
  return { line, side, top }
}
function flowers(pen, st, line, colors, count) {
  const r = randomFrom(st.seed + 74)
  for (let i = 0; i < count; i++) {
    const x = r() * st.W, y = heightAt(line, x) + 1 + r() * 12, s = 0.9 + r() * 0.9
    if (y < st.text.y - 6) pen.oval(x, y - 3, s, s, lightOn(st, colors[i % colors.length]), 0.9)
  }
}

function cabin(pen, st, x, base, s) {
  const { pal } = st, wall = mix(lightOn(st, [128, 82, 56]), pal.land, 0.25), dark = mix(wall, pal.land, 0.6)
  const roof = st.whiteGround ? lightOn(st, SNOW) : mix(lightOn(st, [92, 60, 58]), pal.land, 0.35)
  const lamp = clamp(1 - smooth(-3, 9, st.alt) + (AIR[st.kind].dark > 0.1 ? 0.7 : 0), 0, 1)
  const q = (a, b) => [x + a * s, base + b * s]
  if (lamp > 0.1) pen.glow(x - 2 * s, base - 5 * s, 30 * s, pal.light, 0.4 * lamp)
  pen.path([[q(-11, 0), q(-11, -9), q(5, -9), q(5, 0)]], wall)
  pen.path([[q(5, 0), q(5, -9), q(9.5, -15), q(14, -9), q(14, 0)]], dark)
  pen.lines([1.8, 3.6, 5.4, 7.2].map((v) => [q(-11, -v), q(5, -v)]), 0.35, dark, 0.6)
  pen.path([[q(6, -20), q(6, -13), q(3.4, -13), q(3.4, -20)]], dark)
  pen.path([[q(-13, -8.2), q(-8.5, -16), q(9.5, -16), q(5, -8.2)]], roof)
  pen.path([[q(9.5, -16), q(15.4, -8.2), q(14.4, -8.2), q(9, -15)]], mix(roof, dark, 0.45))
  const glass = mix(mix(pal.sky[1], dark, 0.35), pal.light, lamp)
  for (const [a, b, w, h] of [[-9, -6.8, 3.4, 3.4], [-0.6, -6.8, 3.4, 3.4], [8.2, -7, 2.8, 3.4]]) {
    pen.path([[q(a, b), q(a + w, b), q(a + w, b + h), q(a, b + h)]], glass)
    pen.lines([[q(a + w / 2, b), q(a + w / 2, b + h)], [q(a, b + h / 2), q(a + w, b + h / 2)]], 0.4, dark)
  }
  pen.path([[q(-4.6, 0), q(-4.6, -6), q(-1.8, -6), q(-1.8, 0)]], dark)
  // Smoke on cold or dark days, drifting with the hour.
  if (st.whiteGround || st.alt < 4) {
    const wave = st.ms / 3600000
    for (let i = 0; i < 9; i++) { const t = i / 9; pen.oval(x + (4.7 + Math.sin(t * 5 + wave * 2) * 2.4 * t + t * 9) * s, base - (21 + t * 24) * s, (1.1 + t * 3.4) * s, (1 + t * 2.4) * s, mix(pal.cloud, pal.sky[2], 0.4), 0.3 * (1 - t)) }
  }
  return lamp
}

function lake(pen, st) {
  const { W, H, pal, horizon, crest, skyTop } = st, air = AIR[st.kind], tall = horizon - skyTop, sd = st.seed
  const haze = mix(pal.haze, pal.sky[2], 0.3 + air.mist * 0.25), side = sunSide(st)
  const cold = st.season === 'winter' || st.kind === 'snow'
  const l1 = ridge(W, horizon, [[0.05, tall * 0.5, 0.42], [0.36, tall * 0.36, 0.3], [0.92, tall * 0.56, 0.4]], tall * 0.09, sd + 1, 3)
  const l2 = ridge(W, horizon, [[0.55, tall * 0.8, 0.36], [0.4, tall * 0.53, 0.3], [0.73, tall * 0.58, 0.3], [0.86, tall * 0.4, 0.3]], tall * 0.11, sd + 5, 2.5)
  const l3 = ridge(W, horizon, [[-0.04, tall * 0.46, 0.46], [0.22, tall * 0.25, 0.26]], tall * 0.07, sd + 9, 3)
  const l4 = ridge(W, horizon, [[1.06, tall * 0.4, 0.5], [0.74, tall * 0.17, 0.3]], tall * 0.06, sd + 13, 3)
  const c1 = mix(haze, pal.sky[1], 0.12), c2 = mix(pal.haze, pal.land, 0.26), c3 = mix(pal.haze, pal.land, 0.46), c4 = mix(pal.haze, pal.land, 0.6)
  const mist = mix(pal.sky[2], pal.cloud, 0.35)
  mountain(pen, st, l1, horizon, c1, { snow: horizon - tall * (cold ? 0.12 : 0.36), rag: tall * 0.1, seed: sd + 1, white: 0.4, shade: 0.2, min: tall * 0.25 })
  mistBand(pen, st, horizon - tall * 0.1, tall * 0.34, 0.25 + air.mist * 0.55, mist)
  mountain(pen, st, l2, horizon, c2, { snow: horizon - tall * (cold ? 0.16 : st.season === 'summer' ? 0.52 : 0.42), rag: tall * 0.17, seed: sd + 5, white: 0.9, shade: 0.42, min: tall * 0.3 })
  mistBand(pen, st, horizon - tall * 0.03, tall * 0.3, 0.3 + air.mist * 0.5, mist)
  if (st.kind === 'fog') mistBand(pen, st, horizon - tall * 0.3, tall * 0.55, 0.5, mist)
  // Two wooded shoulders in front of the big mountain.
  for (const [line, c, salt, from, to] of [[l3, c3, 20, -0.02, 0.5], [l4, c4, 21, 0.45, 1.02]]) {
    pen.path([closed(line, horizon)], c)
    const f = forest(W, sd + salt, 90, from, to, (x) => lerp(heightAt(line, x), horizon, 0.03) + 3, 6, 13)
    trees(pen, f, c, null)
    const inner = forest(W, sd + salt + 30, 80, from, to, (x) => lerp(heightAt(line, x), horizon, 0.45) + 3, 7, 13)
    trees(pen, inner, mix(c, pal.land, 0.22), cold ? lightOn(st, SNOW) : null, side, 0.25)
  }
  mistBand(pen, st, horizon - 1, tall * 0.2, 0.2 + air.mist * 0.55, mist)

  // Water, with everything above it upside down and squeezed.
  drawWater(pen, st, horizon, crest + 30)
  const wet = (c, k) => mix(c, mix(pal.sky[1], pal.land, 0.4), k)
  pen.path([closed(mirrored(l1, horizon, 0.5), horizon)], wet(c1, 0.3), 0.55)
  pen.path([closed(mirrored(l2, horizon, 0.5), horizon)], wet(c2, 0.25), 0.75)
  pen.path([closed(mirrored(l3, horizon, 0.62), horizon)], wet(c3, 0.2), 0.85)
  pen.path([closed(mirrored(l4, horizon, 0.62), horizon)], wet(c4, 0.2), 0.85)
  const shore = forest(W, sd + 24, 58, 0.5, 1.04, () => horizon + 2.5, 12, 30).filter((t) => Math.abs(t.x / W - 0.735) > 0.062)
  const shore2 = forest(W, sd + 25, 34, -0.04, 0.3, () => horizon + 2, 10, 24)
  const near = mix(pal.land, pal.haze, 0.2)
  pen.path([...shore, ...shore2].map((t) => pine(t.x, horizon, t.h, t.seed, 0).map(([x, y]) => [x, horizon + (horizon - y) * 0.72 + 3])), wet(near, 0.18), 0.8)
  ripples(pen, st, horizon + 3, crest + 20, mix(pal.sky[2], pal.cloud, 0.4), 0.2, 40)
  // A lit path on the water under the sun or the moon.
  const moonUp = st.alt < -6, spot = moonUp ? st.path.moon : st.path.sun
  const shine = moonUp ? 0.5 * (1 - Math.cos(st.moon * 2 * Math.PI)) / 2 : smooth(-5, 1, st.alt)
  ripples(pen, st, horizon + 2, crest + 18, mix(pal.glow, [255, 255, 255], 0.35), 0.62 * shine * air.sun, 41, spot.x)
  // Shoreline
  const bank = [[W * 0.46, horizon + 1], [W * 0.56, horizon - 1], [W * 0.75, horizon - 3], [W * 1.02, horizon - 5], [W * 1.02, horizon + 5], [W * 0.8, horizon + 5.5], [W * 0.6, horizon + 3]]
  const bank2 = [[-4, horizon - 3], [W * 0.2, horizon - 1], [W * 0.33, horizon + 1.4], [W * 0.18, horizon + 3.6], [-4, horizon + 5]]
  const ground = cold ? mix(near, lightOn(st, SNOW), 0.55) : near
  trees(pen, [...shore, ...shore2], near, cold ? lightOn(st, SNOW) : mix(near, pal.glow, 0.5), side, cold ? 0.55 : 0.34 * (0.25 + air.sun) * smooth(-9, 3, st.alt))
  const leafy = forest(W, sd + 26, 7, 0.5, 1, () => horizon + 2, 12, 19)
  if (st.season === 'autumn' || st.season === 'spring') for (const t of leafy) {
    if (Math.abs(t.x / W - 0.735) < 0.07) continue
    const c = lightOn(st, (st.season === 'autumn' ? AUTUMN : BLOSSOM)[Math.floor(t.pick * 3)]), o = crown(t.x, t.base, t.h, t.seed)
    pen.blobs(o.map(([a, b, d, e]) => [a, horizon + (horizon - b) * 0.72 + 3, d, e * 0.72]), wet(c, 0.4), 0.5)
    pen.blobs(o, mix(c, pal.land, 0.3)); pen.blobs(o.slice(0, 6).map(([a, b, d, e]) => [a + side * 1.2, b - 1.4, d * 0.7, e * 0.7]), c, 0.8)
  }
  pen.path([bank, bank2], ground)
  const lamp = cabin(pen, st, W * 0.735, horizon + 1, 1.12)
  if (lamp > 0.1) ripples(pen, st, horizon + 7, crest + 6, pal.light, 0.42 * lamp, 42, W * 0.728)
  // A little jetty
  const wood = mix(near, lightOn(st, [150, 120, 92]), 0.3)
  pen.path([[[W * 0.64, horizon + 4], [W * 0.66, horizon + 4], [W * 0.625, horizon + 15], [W * 0.595, horizon + 15]]], wood)
  pen.lines([[[W * 0.6, horizon + 15], [W * 0.6, horizon + 19]], [[W * 0.622, horizon + 15], [W * 0.622, horizon + 19]]], 0.9, wood)
  if (air.mist > 0.1) wisps(pen, st, horizon + 5, 7, 0.16 + air.mist * 0.4, mist, 50)

  const { line, top } = foreground(pen, st, [[0.05, 26, 0.5], [0.98, 20, 0.42]])
  if (st.season === 'spring') flowers(pen, st, line, BLOSSOM, 40)
  if (st.season === 'summer') flowers(pen, st, line, [[250, 226, 130], [255, 250, 240], [190, 160, 226]], 40)
  const big = H * 0.2, body = mix(pal.land, [0, 0, 0], 0.12), rimLight = cold ? lightOn(st, SNOW) : mix(top, pal.glow, 0.3)
  const frame = [[-0.02, 1.22, 1], [0.105, 0.86, 2], [0.2, 0.55, 3], [0.025, 0.66, 4], [0.985, 0.9, 5], [0.885, 0.6, 6], [1.045, 1.12, 7]]
    .map(([u, k, i]) => ({ x: u * W, base: heightAt(line, u * W) + 7, h: big * k, seed: sd + 80 + i }))
  trees(pen, frame, body, rimLight, side, cold ? 0.5 : 0.3)
}

function coast(pen, st) {
  const { W, H, pal, horizon: h0, crest, skyTop } = st, air = AIR[st.kind], sd = st.seed, side = sunSide(st)
  const horizon = h0 - (h0 - skyTop) * 0.06, tall = horizon - skyTop, cold = st.season === 'winter' || st.kind === 'snow'
  const mist = mix(pal.sky[2], pal.cloud, 0.35)
  const far = ridge(W, horizon, [[0.1, tall * 0.17, 0.22], [0.24, tall * 0.11, 0.2]], tall * 0.025, sd + 1, 3)
  const mid = ridge(W, horizon, [[-0.02, tall * 0.21, 0.2]], tall * 0.03, sd + 2, 3)
  pen.path([closed(far.filter((p) => p[0] < W * 0.45), horizon)], mix(pal.haze, pal.sky[2], 0.45))
  pen.path([closed(mid.filter((p) => p[0] < W * 0.2), horizon)], mix(pal.haze, pal.sky[2], 0.15))
  drawWater(pen, st, horizon, crest + 40)
  mistBand(pen, st, horizon + 2, tall * 0.18, 0.2 + air.mist * 0.6, mist)
  const rough = st.kind === 'storm' ? 1 : st.kind === 'rain' ? 0.6 : 0.3
  ripples(pen, st, horizon + 3, crest + 30, mix(pal.sky[0], pal.land, 0.4), 0.3, 43)
  ripples(pen, st, horizon + 3, crest + 30, mix(pal.sky[2], pal.cloud, 0.5), 0.22 + rough * 0.2, 40)
  const moonUp = st.alt < -6, spot = moonUp ? st.path.moon : st.path.sun
  const shine = moonUp ? (1 - Math.cos(st.moon * 2 * Math.PI)) / 4 : smooth(-5, 1, st.alt)
  ripples(pen, st, horizon + 2, crest + 26, mix(pal.glow, [255, 255, 255], 0.35), 0.75 * shine * air.sun, 41, spot.x)
  // A small sail, moving along the horizon during the day.
  if (st.alt > -4 && air.dark < 0.2) {
    const x = W * (0.12 + 0.34 * clamp(0.5 + st.hours / 16, 0, 1)), y = horizon + 9, c = mix(lightOn(st, [250, 248, 240]), pal.sky[2], 0.12)
    pen.path([[[x, y - 1], [x, y - 17], [x + 7.6, y - 2]], [[x - 1, y - 2], [x - 1, y - 14], [x - 6, y - 2]]], c)
    pen.path([[[x - 8, y - 0.6], [x + 9, y - 0.6], [x + 6.4, y + 2.4], [x - 6, y + 2.4]]], mix(pal.land, pal.haze, 0.2))
    pen.path([[[x - 5, y + 3.4], [x + 6, y + 3.4], [x + 1, y + 13]]], c, 0.25)
  }
  if (air.mist > 0.1) wisps(pen, st, horizon + 14, 7, 0.14 + air.mist * 0.42, mist, 50)
  // Headland: a cliff on the right with layered rock.
  const cap = tall * 0.34, rock = mix(lightOn(st, [126, 108, 96]), pal.land, 0.34), foot = crest + 26, r = randomFrom(sd + 60)
  const topLine = ridge(W, horizon, [[1.02, cap * 1.12, 0.66], [0.8, cap, 0.3]], 3, sd + 61, 3).filter((p) => p[0] > W * 0.615)
  const face = [[W * 0.5, foot], [W * 0.525, horizon + 26], [W * 0.555, horizon + 6], [W * 0.585, horizon - cap * 0.35]]
  const cliff = [...face, ...topLine, [W + 6, foot]]
  pen.path([cliff], rock)
  const shade = mix(rock, pal.land, 0.55)
  // Beds of rock that follow the edge of the cliff, then a few deep gullies.
  const edgeAt = (y) => { let i = 0; while (i < face.length - 2 && face[i + 1][1] > y) i++; const [a, b] = [face[i], face[i + 1]]; return lerp(a[0], b[0], clamp((a[1] - y) / (a[1] - b[1]), 0, 1)) }
  for (let i = 0; i < 15; i++) {
    const y = lerp(horizon - cap * 0.3, foot, (i + r() * 0.5) / 15), x0 = edgeAt(y) + 1 + r() * W * 0.16, x1 = x0 + W * (0.08 + r() * 0.24), h = 1.6 + r() * 3.4
    pen.path([[[x0, y], [lerp(x0, x1, 0.4), y + 1.4], [x1, y + 3.4], [lerp(x0, x1, 0.6), y + 2.2 + h], [x0 + 4, y + h]]], i % 3 ? shade : mix(rock, pal.glow, 0.3), i % 3 ? 0.42 : 0.36)
  }
  for (let i = 0; i < 6; i++) {
    const x = W * (0.63 + i * 0.068) + r() * 8, y = heightAt(topLine, x) + 6, d = 40 + r() * 60, w = 5 + r() * 7
    pen.path([[[x, y], [x + w, y + 4], [x + w * 0.7, y + d * 0.4], [x + w * 1.1, y + d * 0.66], [x + w * 0.2, y + d], [x + w * 0.1, y + d * 0.5]]], shade, 0.5)
  }
  // The side away from the light, and the wet dark foot of the rock.
  if (side < 0) pen.path([[[W * 0.86, heightAt(topLine, W * 0.86) + 5], [W + 6, heightAt(topLine, W) + 5], [W + 6, foot], [W * 0.78, foot], [W * 0.83, horizon + 16]]], shade, 0.4)
  else pen.path([[...face, [W * 0.63, horizon - cap * 0.28], [W * 0.6, horizon + 18], [W * 0.585, foot]]], shade, 0.45)
  pen.gradient(W * 0.52, foot - 26, W * 0.5, 30, [[0, shade, 0], [1, pal.land, 0.6]], 3)
  const turf = cold ? mix(lightOn(st, SNOW), pal.land, 0.2) : lightOn(st, st.season === 'autumn' ? [150, 126, 66] : [92, 128, 70])
  pen.path([[...topLine, ...topLine.map(([x, y], i) => [x, y + 5 + ((i * 7) % 5)]).reverse()]], mix(turf, pal.land, 0.18))
  pen.path(grass(topLine, sd + 62, 3.4, 0.2), mix(turf, pal.land, 0.3))
  // Foam where the sea meets the rock
  const foam = mix(lightOn(st, [255, 255, 255]), pal.sky[2], 0.2)
  for (let i = 0; i < 16; i++) { const t = r(), y = lerp(horizon + 12, foot, t), x = lerp(W * 0.54, W * 0.5, t) - r() * (10 + rough * 26); pen.oval(x, y, 5 + r() * 12, 0.9 + r() * (1 + rough * 2), foam, 0.55) }

  lighthouse(pen, st, W * 0.765, heightAt(topLine, W * 0.765) + 3, tall * 0.0068, side)
  const { line } = foreground(pen, st, [[0.02, 30, 0.6], [1, 12, 0.4]])
  const blades = mix(mix(pal.land, pal.haze, 0.18), turf, 0.3)
  pen.path(grass(line, sd + 90, 24, 0.45), blades, 0.9)
  pen.path(grass(line, sd + 91, 15, 0.3), mix(blades, pal.glow, 0.25 * AIR[st.kind].sun), 0.8)
  if (st.season === 'spring' || st.season === 'summer') flowers(pen, st, line, st.season === 'spring' ? BLOSSOM : [[236, 120, 140], [255, 250, 240], [250, 214, 120]], 44)
  return { H }
}
function lighthouse(pen, st, x, base, s, side) {
  const { pal } = st, white = mix(lightOn(st, [250, 246, 238]), pal.land, 0.06), red = mix(lightOn(st, [204, 70, 56]), pal.land, 0.1), dark = mix(pal.land, [0, 0, 0], 0.1)
  const lamp = clamp(1 - smooth(-4, 5, st.alt) + (st.kind === 'fog' || AIR[st.kind].dark > 0.1 ? 0.8 : 0), 0, 1)
  const q = (a, b) => [x + a * s, base + b * s], half = (b) => lerp(6.4, 4.1, -b / 48)
  const topY = base - 54 * s
  if (lamp > 0.05) {
    const turn = st.ms / 3600000 * 1.3
    for (const way of [0, Math.PI]) {
      const a = Math.sin(turn) * 0.16 + 0.05 + way, len = st.W * 1.1
      for (const [w, k] of [[0.11, 0.1], [0.07, 0.12], [0.035, 0.16]]) pen.path([[[x, topY], [x + Math.cos(a - w) * len, topY + Math.sin(a - w) * len], [x + Math.cos(a + w) * len, topY + Math.sin(a + w) * len]]], pal.light, k * lamp)
    }
    pen.glow(x, topY, 34 * s, pal.light, 0.6 * lamp, 1, st.alt < -8)
  }
  pen.path([[q(10, 0), q(10, -9), q(15, -14), q(20, -9), q(24, -9), q(24, 0)]], mix(white, dark, 0.2))
  pen.path([[q(8, -9), q(14, -15.5), q(25, -15.5), q(26, -9)]], red)
  pen.path([[q(17, -6.6), q(20, -6.6), q(20, -3.6), q(17, -3.6)]], mix(dark, pal.light, lamp))
  for (let i = 0; i < 6; i++) { const a = -48 * i / 6, b = -48 * (i + 1) / 6; pen.path([[q(-half(a), a), q(half(a), a), q(half(b), b), q(-half(b), b)]], i % 2 ? red : white) }
  pen.path([[q(-half(0) * side, 0), q(-half(0) * side * 0.1, 0), q(-half(-48) * side * 0.1, -48), q(-half(-48) * side, -48)]], dark, 0.26)
  pen.path([[q(-6, -48), q(6, -48), q(6, -49.6), q(-6, -49.6)]], dark)
  pen.path([[q(-3.4, -49.6), q(3.4, -49.6), q(3.4, -57), q(-3.4, -57)]], mix(mix(pal.sky[2], dark, 0.3), mix(pal.light, [255, 255, 255], 0.5), lamp))
  pen.lines([[q(-1.2, -49.6), q(-1.2, -57)], [q(1.2, -49.6), q(1.2, -57)]], 0.5, dark)
  pen.path([[q(-4.6, -57), q(4.6, -57), q(0, -63)]], red)
  pen.oval(...q(0, -63.6), 1 * s, 1 * s, dark)
}
export const SCENES = { lake, coast }
