// Text fitting. Scriptable cannot measure text, so the script carries letter widths:
// one character per letter, (code - 48) * 0.02 em, rounded up, for U+0020 to U+017F.
// 'serif' is Georgia (measured from Gelasio, which has the same widths by design).
// 'system' is the iPhone system font, estimated from Inter with a margin.
const WIDTHS = {
  'serif': '<AEPOYT;CCHP>C>HOFLLLKMINM@@PPPH_RQPVQNUYDJSN_WUOUSLOVRaTONCHCPPIILGMHAJM??K?\\NKMLEFBMIUIIFFCFP000000000000000000000000000000000<ALOMOCII_IMP0_PEPIIIMI>=IIMeeeHRRRRRRaPQQQQDDDDVWUUUUUPUVVVVOOLIIIIIIUGHHHH????KNKKKKKPKMMMMILIRIRIRIPGPGPGPGVRVMQHQHQHQHQHUJUJUJUJYMYMD?D?D?D?D?^MJ?SKKN?N?NBNGN?WNWNWNNUMUKUKUKbYSESESELFLFLFLFOBOBOBVMVMVMVMVMVMaUOIONFNFNF?',
  'serif-italic': '<AEPOYT;CCHP>C>HOFLLLKMINMCCPPPH_RQPVQNUYDJSN_WUOUSLOVRaTONCHCPPIMLGMHAML??K?\\NKMLGFBMKYILFFCFP000000000000000000000000000000000<ALOMOCII_IMP0_NEPIIIMI>=IIMiiiHRRRRRRaPQQQQDDDDVWUUUUUPUVVVVOOKMMMMMMVGHHHH????LNKKKKKPKMMMMLLLRMRMRMPGPGPGPGVMVMQHQHQHQHQHUMUMUMUMYLYLD?D?D?D?D?^MJ?SKLN?N?NDNKN?WNWNWNMWMUKUKUKbZSGSGSGLFLFLFLFOBOBOBVMVMVMVMVMVMaYOLONFNFNF?',
  'system': '<<FOP\\O=@@IP<F<APCMOPMNKNN<<PPPKaRPTSNLUT<KQK\\TVOVPPOSR`QQO@A@GG=KMKMKAML;;J;[LLMMAIALKWJKID@DP000000000000000000000000000000000<<KNTK=KL]FLP0PDFPDD=ML<>=GLVWZKRRRRRRaTNNNN<<<<UTVVVVVPVSSSSQONKKKKKK\\KKKKK;;;;LLLLLLLPLLLLLKMKRKRKRKTKTKTKTKSRUMNKNKNKNKNKUMUMUMUMTLVL<;<;<;<;<;XFK;QJJK;K;KAKBM;TLTLTLNTLVLVLVLb_PAPAPAPIPIPIPIOAODOASLSLSLSLSLSL`WQKQOIOIOI>'
}
const MARGIN = { 'serif': 1.02, 'serif-italic': 1.02, 'system': 1.06 }

const WIDE = /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/
const ZERO = /^[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe00-\ufe0f]$/

// Splits text into units that must never be cut in half (emoji, letters with accents).
export function clusters(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
  return Array.from(text)
}
export function textWidth(text, font, size) {
  const table = WIDTHS[font] || WIDTHS.system
  let em = 0
  for (const c of clusters(text)) {
    const code = c.codePointAt(0)
    if (ZERO.test(c)) continue
    if (code >= 32 && code < 384) em += (table.charCodeAt(code - 32) - 48) * 0.02
    else if (code >= 0x2010 && code <= 0x2027) em += code === 0x2014 || code === 0x2026 ? 1 : 0.56
    else if (WIDE.test(c)) em += 1.02
    else if (code > 0xffff || c.length > 1) em += 1.3
    else em += 0.8
  }
  return em * size * (MARGIN[font] || 1.06)
}

function breakable(paragraph) {
  // Words, except that Chinese, Japanese and Korean may break between any two characters
  // but never put closing punctuation at the start of a line.
  const out = []
  for (const word of paragraph.split(/\s+/)) {
    if (!word) continue
    let first = true, run = ''
    for (const c of clusters(word)) {
      const closing = /^[、。，．！？：；」』）】〉》ー]/.test(c)
      if (WIDE.test(c) && !closing) { if (run) { out.push({ text: run, space: first }); first = false } run = c }
      else if (WIDE.test(run.slice(-1)) && !closing) { out.push({ text: run, space: first }); first = false; run = c }
      else run += c
    }
    if (run) out.push({ text: run, space: first })
  }
  return out
}
function fill(paragraph, font, size, width) {
  const lines = []
  let line = ''
  const push = () => { if (line) lines.push(line); line = '' }
  for (const part of breakable(paragraph)) {
    const joined = line ? line + (part.space ? ' ' : '') + part.text : part.text
    if (textWidth(joined, font, size) <= width) { line = joined; continue }
    push()
    if (textWidth(part.text, font, size) <= width) { line = part.text; continue }
    for (const c of clusters(part.text)) {          // one very long word, such as a link
      if (line && textWidth(line + c, font, size) > width) push()
      line += c
    }
  }
  push()
  return lines
}
export function wrapText(text, font, size, width) {
  return text.split('\n').flatMap((p) => {
    const lines = fill(p, font, size, width)
    if (lines.length < 2) return lines
    // Even out the lines: the narrowest width that still needs the same number of lines.
    let lo = width * 0.5, hi = width
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (fill(p, font, size, m).length > lines.length) lo = m; else hi = m }
    return fill(p, font, size, hi)
  })
}
// The largest size that fits. When even the smallest does not, the last line ends in an ellipsis.
export function fitText(text, font, sizes, width, maxLines) {
  let last = null
  for (const size of sizes) {
    const lines = wrapText(text, font, size, width)
    if (lines.length <= maxLines) return { size, lines, cut: false }
    last = { size, lines }
  }
  const lines = last.lines.slice(0, maxLines)
  let tail = clusters(lines[maxLines - 1])
  while (tail.length && textWidth(tail.join('') + '…', font, last.size) > width) tail = tail.slice(0, -1)
  lines[maxLines - 1] = tail.join('').replace(/[\s,.;:]+$/, '') + '…'
  return { size: last.size, lines, cut: true }
}
// Drops characters that could break the layout or hide text: controls and direction overrides.
export function cleanText(value, max) {
  if (typeof value !== 'string') return ''
  const t = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim()
  const c = clusters(t)
  return c.length > max ? c.slice(0, max - 1).join('') + '…' : t
}
