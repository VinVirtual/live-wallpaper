// A stand-in for the parts of Scriptable the script uses, for this computer.
// It is strict on purpose: a member that is not in Scriptable's documentation throws here,
// so a typo shows up on the computer and not on the phone.
import vm from 'node:vm'

const DOCUMENTED = {
  DrawContext: ['size', 'respectScreenScale', 'opaque', 'getImage', 'drawImageInRect', 'drawImageAtPoint', 'setFillColor', 'setStrokeColor', 'setLineWidth', 'fill', 'fillRect', 'fillEllipse', 'stroke', 'strokeRect', 'strokeEllipse', 'addPath', 'strokePath', 'fillPath', 'drawText', 'drawTextInRect', 'setFontSize', 'setFont', 'setTextColor', 'setTextAlignedLeft', 'setTextAlignedCenter', 'setTextAlignedRight'],
  Path: ['move', 'addLine', 'addRect', 'addEllipse', 'addRoundedRect', 'addCurve', 'addQuadCurve', 'addLines', 'addRects', 'closeSubpath'],
  Request: ['url', 'method', 'headers', 'body', 'timeoutInterval', 'onRedirect', 'response', 'allowInsecureRequest', 'load', 'loadString', 'loadJSON', 'loadImage'],
  FileManager: ['read', 'readString', 'readImage', 'write', 'writeString', 'writeImage', 'remove', 'move', 'copy', 'fileExists', 'isDirectory', 'createDirectory', 'temporaryDirectory', 'cacheDirectory', 'documentsDirectory', 'libraryDirectory', 'joinPath', 'modificationDate', 'fileSize', 'downloadFileFromiCloud', 'isFileDownloaded']
}
const PASS = new Set(['then', 'constructor', 'toJSON', 'inspect'])
function strict(type, target) {
  const names = new Set(DOCUMENTED[type])
  const check = (key) => { if (typeof key === 'string' && !PASS.has(key) && !names.has(key) && !key.startsWith('_')) throw new TypeError(`${type}.${key} is not a documented Scriptable member`) }
  return new Proxy(target, {
    get(t, key) { check(key); if (typeof key === 'string' && names.has(key) && !(key in t)) throw new TypeError(`${type}.${key} is real, but the simulator does not have it`); return t[key] },
    set(t, key, value) { check(key); t[key] = value; return true }
  })
}
const num = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`${what} must be a finite number, got ${v}`); return v }

/**
 * Makes the globals the script expects.
 * opts: now (ms), pixels {w, h}, scale, input, runsInApp, files (Map), fetch(url) -> {status, json} or throws
 */
export function makeScriptable(opts) {
  const out = { ops: [], images: [], output: undefined, completed: 0, requests: [], shown: null, files: opts.files || new Map() }
  class Point { constructor(x, y) { this.x = num(x, 'Point.x'); this.y = num(y, 'Point.y') } }
  class Size { constructor(w, h) { this.width = num(w, 'Size.width'); this.height = num(h, 'Size.height') } }
  class Rect { constructor(x, y, w, h) { this.x = num(x, 'Rect.x'); this.y = num(y, 'Rect.y'); this.width = num(w, 'Rect.width'); this.height = num(h, 'Rect.height') } }
  class Color {
    constructor(hex, alpha = 1) {
      if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new TypeError(`Color needs #rrggbb, got ${hex}`)
      this.hex = hex.toLowerCase(); this.alpha = num(alpha, 'Color.alpha')
      if (alpha < 0 || alpha > 1) throw new TypeError(`Color alpha must be 0 to 1, got ${alpha}`)
    }
  }
  class Font { constructor(name, size) { this.name = String(name); this.size = num(size, 'Font.size') } }
  for (const w of ['regular', 'medium', 'semibold', 'bold', 'light']) Font[w + 'SystemFont'] = (size) => new Font('system-' + w, size)
  const need = (v, type, what) => { if (!(v instanceof type)) throw new TypeError(`${what} needs a ${type.name}`); return v }

  class Path {
    constructor() { this._parts = []; return strict('Path', this) }
    move(p) { need(p, Point, 'move'); this._parts.push(['M', p.x, p.y]) }
    addLine(p) { need(p, Point, 'addLine'); this._parts.push(['L', p.x, p.y]) }
    addLines(ps) { ps.forEach((p, i) => { need(p, Point, 'addLines'); this._parts.push([i ? 'L' : 'M', p.x, p.y]) }) }
    addEllipse(r) { need(r, Rect, 'addEllipse'); this._parts.push(['E', r.x, r.y, r.width, r.height]) }
    closeSubpath() { this._parts.push(['Z']) }
  }
  class Image {
    constructor(size, ops, source) { this.size = size; this._ops = ops; this._source = source }
    static fromData(d) { if (!(d instanceof Data)) throw new TypeError('Image.fromData needs Data'); const s = imageSize(d._bytes); return s ? new Image(new Size(s.width, s.height), null, d._bytes) : null }
  }
  class Data {
    constructor(bytes) { this._bytes = bytes }
    static fromBase64String(s) { return new Data(Buffer.from(s, 'base64')) }
    static fromString(s) { return new Data(Buffer.from(s, 'utf8')) }
    static fromJPEG(image) { out.images.push(image); return new Data(opts.encode ? opts.encode(image) : Buffer.from('jpeg')) }
    static fromPNG(image) { return Data.fromJPEG(image) }
    toBase64String() { return this._bytes.toString('base64') }
    toRawString() { return this._bytes.toString('utf8') }
  }
  class DrawContext {
    constructor() { this.size = new Size(200, 200); this.respectScreenScale = false; this.opaque = true; this._ops = []; this._path = null; this._s = { fill: null, stroke: null, width: 1, font: null, ink: null, align: 'left' }; return strict('DrawContext', this) }
    _add(op) { this._ops.push(op); if (this._ops.length > 200000) throw new Error('The script draws too much') }
    setFillColor(c) { this._s.fill = need(c, Color, 'setFillColor') }
    setStrokeColor(c) { this._s.stroke = need(c, Color, 'setStrokeColor') }
    setLineWidth(w) { this._s.width = num(w, 'setLineWidth') }
    setFont(f) { this._s.font = need(f, Font, 'setFont') }
    setTextColor(c) { this._s.ink = need(c, Color, 'setTextColor') }
    setTextAlignedLeft() { this._s.align = 'left' }
    setTextAlignedCenter() { this._s.align = 'center' }
    setTextAlignedRight() { this._s.align = 'right' }
    fillRect(r) { need(r, Rect, 'fillRect'); this._add({ op: 'rect', r: [r.x, r.y, r.width, r.height], c: this._s.fill }) }
    fillEllipse(r) { need(r, Rect, 'fillEllipse'); this._add({ op: 'oval', r: [r.x, r.y, r.width, r.height], c: this._s.fill }) }
    addPath(p) { this._path = need(p, Path, 'addPath') }
    fillPath() { if (!this._path) throw new Error('fillPath without addPath'); this._add({ op: 'fill', p: this._path._parts, c: this._s.fill }) }
    strokePath() { if (!this._path) throw new Error('strokePath without addPath'); this._add({ op: 'line', p: this._path._parts, c: this._s.stroke, w: this._s.width }) }
    drawImageInRect(image, r) { need(image, Image, 'drawImageInRect'); need(r, Rect, 'drawImageInRect'); this._add({ op: 'image', source: image._source, r: [r.x, r.y, r.width, r.height] }) }
    drawTextInRect(text, r) {
      need(r, Rect, 'drawTextInRect')
      if (typeof text !== 'string') throw new TypeError('drawTextInRect needs a string')
      this._add({ op: 'text', text, r: [r.x, r.y, r.width, r.height], font: this._s.font.name, size: this._s.font.size, c: this._s.ink, align: this._s.align })
    }
    getImage() { return new Image(this.size, this._ops, null) }
  }
  class Request {
    constructor(url) { this.url = String(url); this.timeoutInterval = 60; this.response = {}; return strict('Request', this) }
    async loadJSON() {
      out.requests.push({ url: this.url, timeout: this.timeoutInterval })
      if (!opts.fetch) throw new Error('The Internet connection appears to be offline.')
      const r = await opts.fetch(this.url)
      this.response = { statusCode: r.status, url: this.url }
      return r.json
    }
  }
  class Timer {
    constructor() { this.timeInterval = 0; this.repeats = false }
    schedule(fn) { this._id = setTimeout(fn, opts.fastTimers ? 5 : this.timeInterval) }
    invalidate() { clearTimeout(this._id) }
  }
  const manager = (root) => strict('FileManager', {
    joinPath: (a, b) => a + '/' + b, cacheDirectory: () => root + '/cache', documentsDirectory: () => root + '/documents',
    fileExists: (p) => out.files.has(p), readString: (p) => out.files.get(p),
    writeString: (p, s) => { if (opts.readOnly) throw new Error('disk full'); out.files.set(p, s) }, write: (p, d) => { out.files.set(p, d._bytes) }
  })
  const globals = {
    Point, Size, Rect, Color, Font, Path, Image, Data, DrawContext, Request, Timer, console: { log() {}, warn() {}, error() {} },
    FileManager: { local: () => manager('local'), iCloud: () => manager('icloud') },
    Device: { screenResolution: () => new Size(opts.pixels.w, opts.pixels.h), screenScale: () => opts.scale },
    Script: { setShortcutOutput: (v) => { out.output = v }, complete: () => { out.completed++ }, name: () => 'live-wallpaper' },
    QuickLook: { present: async (v) => { out.shown = v; out.images.push(v) } },
    args: { shortcutParameter: opts.input === undefined ? null : opts.input }, config: { runsInApp: !!opts.runsInApp }
  }
  return { globals, out }
}

export function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { type: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length && b[i] === 0xff) {
      const m = b[i + 1]
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: 'jpeg', height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) }
      i += 2 + b.readUInt16BE(i + 2)
    }
  }
  return null
}

/** Runs a finished script exactly as written and returns what it drew and handed over. */
export async function runScript(source, opts) {
  const { globals, out } = makeScriptable(opts)
  // The clock is the only thing changed inside the sandbox: "now" is the time asked for.
  const context = vm.createContext({ ...globals })
  vm.runInContext(`{ const Real = Date, at = ${num(opts.now, 'now')}; globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(at) } static now() { return at } } }`, context)
  const program = new vm.Script('(async () => {\n' + source + '\n})()', { filename: 'live-wallpaper.js', lineOffset: -1 })
  await program.runInContext(context, { timeout: 20000 })
  out.image = out.images[out.images.length - 1] || null
  return out
}
