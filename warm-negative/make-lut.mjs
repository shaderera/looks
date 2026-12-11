// Writes looks/warm-negative.cube: the print curve of the warm-negative look, a 33³ display LUT
// (sRGB-encoded Rec.709 in and out) made from the numbers below. Not part of the look's files:
// change a number, run `node warm-negative/make-lut.mjs` from the repository root, look again.

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const P = {
  size: 33,
  // Where black lands: lifted a little, and warm (more red than blue).
  black: [0.035, 0.027, 0.018],
  // Where white lands: a soft cream, never full white.
  white: [0.97, 0.96, 0.945],
  // A gentle S on the luma: 0 is none, 1 is a full smoothstep.
  contrast: 0.22,
  // Saturation of everything (1 unchanged), and how much less of it the highlights keep.
  saturation: 0.88,
  highlightDesat: 0.35,
  // Warmth added in the mid-tones, most at mid-grey, nothing at black or white.
  warmMids: [1.015, 1.0, 0.98],
}

const smooth = (e0, e1, x) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1)
  return t * t * (3 - 2 * t)
}

const grade = ([r, g, b]) => {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const toned = (1 - P.contrast) * y + P.contrast * smooth(0, 1, y)
  const sat = P.saturation * (1 - P.highlightDesat * smooth(0.6, 1, toned))
  const mid = 4 * toned * (1 - toned)
  return [r, g, b].map((c, i) => {
    const v = (toned + (c - y) * sat) * (1 + (P.warmMids[i] - 1) * mid)
    const out = P.black[i] + (P.white[i] - P.black[i]) * v
    return Math.min(Math.max(out, 0), 1)
  })
}

const n = P.size
const rows = []
// .cube order: red fastest, then green, then blue.
for (let b = 0; b < n; b++)
  for (let g = 0; g < n; g++)
    for (let r = 0; r < n; r++)
      rows.push(
        grade([r / (n - 1), g / (n - 1), b / (n - 1)])
          .map((v) => v.toFixed(6))
          .join(' '),
      )

const text = [
  'TITLE "warm-negative print"',
  `LUT_3D_SIZE ${n}`,
  'DOMAIN_MIN 0 0 0',
  'DOMAIN_MAX 1 1 1',
  ...rows,
  '',
].join('\n')

const out = join(dirname(fileURLToPath(import.meta.url)), 'looks', 'warm-negative.cube')
writeFileSync(out, text)
console.log(`wrote ${out}`)
