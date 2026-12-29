// Joins the phone code and one theme into a single Scriptable script.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ORDER = ['util', 'sun', 'phase', 'weather', 'text', 'safe', 'words', 'pen', 'sky', 'land', 'scenes', 'effects', 'compose', 'main']
export const MAX_SCRIPT_BYTES = 2 * 1024 * 1024

// JSON inside a script: also escape what is legal in JSON but troublesome in code or in a web page.
export function safeJson(value) {
  return JSON.stringify(value).replace(/[\u2028\u2029\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')).replace(/</g, '\\u003c')
}
export function phoneCode() {
  return ORDER.map((name) => {
    const text = fs.readFileSync(path.join(HERE, 'phone', name + '.js'), 'utf8')
    return `// ---- ${name} ----\n` + text.replace(/^import .*$\n/gm, '').replace(/^export /gm, '').trim()
  }).join('\n\n')
}
export function buildScript(theme) {
  const script = `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: mountain;
//
// Made by live-wallpaper (MIT licence). Change the theme file and build again, not this file.
// Weather data by Open-Meteo.com, CC BY 4.0.

const THEME = ${safeJson(theme)}

${phoneCode()}

await main()
`
  const bytes = Buffer.byteLength(script)
  if (bytes > MAX_SCRIPT_BYTES) throw new Error(`The script is ${(bytes / 1048576).toFixed(1)} MB. The limit is ${MAX_SCRIPT_BYTES / 1048576} MB: use fewer or smaller art files.`)
  return script
}
