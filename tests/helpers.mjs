import { readFileSync } from 'node:fs'
import { buildScript } from '../src/build.mjs'
import { validateTheme } from '../src/theme.mjs'
import { PHONES } from '../src/phone/safe.js'

export const rawTheme = (extra = {}) => ({ ...JSON.parse(readFileSync(new URL('../templates/lake.json', import.meta.url), 'utf8')), ...extra })
export const makeTheme = (extra) => validateTheme(rawTheme(extra)).theme
export const makeScript = (extra) => buildScript(makeTheme(extra))
export const phone = PHONES.find((p) => p.w === 393)
export const texts = (image) => image._ops.filter((o) => o.op === 'text').map((o) => o.text)
export const utc = (s) => Date.parse(s + ':00Z')
