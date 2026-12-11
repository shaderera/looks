// Makes one look per LUT that tools/spectral-gen.py generated with Spectral Film LUT (Jan Lohse,
// MIT): a camera stock simulated from its published datasheet curves, colour negatives printed on
// Kodak 2383, black-and-white negatives on Kodak 2302, slides and instant film alone. Each is named
// by its result like the CLUT looks (kind, measured traits, speed); the stock goes in `resembles`.
//   python tools/spectral-gen.py <out>            (in an environment with spectral_film_lut)
//   node tools/import-spectral.mjs <out> <spectral_film_lut checkout>
// Writes <name>/ folders here; a name another look has gets -2, -3.

import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [out, sfl] = process.argv.slice(2)
if (!out || !sfl) throw new Error('usage: node tools/import-spectral.mjs <out> <spectral_film_lut>')
const commit = execFileSync('git', ['-C', sfl, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const repo = join(import.meta.dirname, '..')
const stocks = JSON.parse(readFileSync(join(out, 'stocks.json'), 'utf8'))

/** A .cube read as a lookup: f(r, g, b) at the grid point nearest each 0–1 value. */
const lutOf = (file) => {
  const rows = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[-0-9.eE+]+\s+[-0-9.eE+]+\s+[-0-9.eE+]+$/.test(l))
    .map((l) => l.split(/\s+/).map(Number))
  const n = Math.round(Math.cbrt(rows.length))
  const i = (v) => Math.round(Math.min(1, Math.max(0, v)) * (n - 1))
  return (r, g, b) => rows[i(r) + i(g) * n + i(b) * n * n]
}
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const chroma = (c) => Math.max(...c) - Math.min(...c)
const HUES = [
  [0.7, 0.3, 0.3],
  [0.7, 0.6, 0.3],
  [0.3, 0.7, 0.3],
  [0.3, 0.6, 0.7],
  [0.3, 0.3, 0.7],
  [0.7, 0.3, 0.6],
]
const measure = (f) => {
  const grey = f(0.46, 0.46, 0.46)
  return {
    warmth: grey[0] - grey[2],
    contrast: luma(f(0.75, 0.75, 0.75)) - luma(f(0.25, 0.25, 0.25)),
    black: luma(f(0, 0, 0)),
    saturation: HUES.reduce((s, c) => s + chroma(f(...c)), 0) / (0.4 * HUES.length),
  }
}

const KIND_WORDS = {
  cine: 'motion picture negative, printed',
  negative: 'colour negative film, printed',
  mono: 'black-and-white film, printed',
  slide: 'colour slide film',
  instant: 'instant film',
  infrared: 'colour infrared slide film',
}
const kindOf = (s) =>
  s.bw
    ? 'mono'
    : /infrared/i.test(s.name)
      ? 'infrared'
      : /instax|fp-100/i.test(s.name)
        ? 'instant'
        : s.type === 'positive'
          ? 'slide'
          : s.medium === 'cine'
            ? 'cine'
            : 'negative'

// These stocks all go through the same print, so a trait is how a look stands against the others of
// its kind (the median), not a fixed line: a punchy cine negative is punchier than most cine negatives.
const median = (v) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)]
const traitsOf = (m, kind, all) => {
  const same = all.filter((o) => o.kind === kind)
  const contrast = median(same.map((o) => o.m.contrast))
  const saturation = median(same.map((o) => o.m.saturation))
  const t = []
  if (kind !== 'mono' && kind !== 'infrared') {
    if (m.warmth > 0.03) t.push('warm')
    else if (m.warmth < -0.03) t.push('cool')
  }
  if (same.length > 2 && m.contrast > contrast + 0.03) t.push('punchy')
  else if (same.length > 2 && m.contrast < contrast - 0.03) t.push('soft')
  if (m.black > 0.06) t.push('faded')
  if (same.length > 2 && kind !== 'mono' && kind !== 'infrared') {
    if (m.saturation > saturation * 1.1) t.push('rich')
    else if (m.saturation < saturation * 0.9) t.push('muted')
  }
  return t
}

/** What sets one stock apart from another of the same kind and speed, as the name's last word. */
const variantOf = (name) =>
  name.match(/@(1600|3200)/)
    ? { '1600': 'push1', '3200': 'push2' }[name.match(/@(\d+)/)[1]]
    : / low$/i.test(name)
      ? 'low'
      : / high$/i.test(name)
        ? 'high'
        : /\balt\b/i.test(name)
          ? 'alt'
          : ''

const makerOf = (s) => (s.maker === 'Fuji' ? 'Fujifilm' : s.maker)
const stockOf = (s) =>
  s.name
    .replace(/^(Kodak|Fuji|Agfa)\s+/, '')
    .replace(/\s+Infrared Film/, '')
    .replace(/\s+alt\.?$/i, ' (alt)')
    .replace(/\s+Alt$/, ' (alt)')
    .replace(/^color$/, 'Color')
    .replace(/Instax color/, 'Instax Color')

const taken = new Map()
const looks = []
const measured = stocks.map((s) => ({ s, kind: kindOf(s), m: measure(lutOf(join(out, s.file))) }))
for (const { s, kind, m } of measured) {
  const traits = traitsOf(m, kind, measured)
  const iso = s.name.match(/@(\d+)/) ? s.name.match(/(\d+)\s*@/)?.[1] : s.iso
  const base = [kind, ...traits, iso, variantOf(s.name)].filter(Boolean).join('-')
  let n = taken.get(base) ?? 1
  let name = base
  while (existsSync(join(repo, name)) || looks.some((l) => l.name === name)) name = `${base}-${++n}`
  taken.set(base, n)
  looks.push({ s, kind, traits, m, name })
}

for (const l of looks) {
  const { s, name } = l
  const folder = join(repo, name)
  mkdirSync(join(folder, 'looks'), { recursive: true })
  mkdirSync(join(folder, 'preview'), { recursive: true })
  copyFileSync(join(out, s.file), join(folder, 'looks', `${name}.cube`))
  writeFileSync(
    join(folder, 'looks', `${name}.json`),
    `${JSON.stringify({ lut: { path: `looks/${name}.cube`, strength: 1 } }, null, 2)}\n`,
  )
  const resembles = { maker: makerOf(s), stock: stockOf(s) }
  const what = l.traits.length ? `A ${l.traits.join(', ')} ${KIND_WORDS[l.kind]}` : `A ${KIND_WORDS[l.kind]}`
  const caption = `${what} look that resembles ${resembles.maker} ${resembles.stock}.`
  const printed = s.print ? `, printed on ${s.print}` : ''
  const origin = `https://github.com/JanLohse/spectral_film_lut/tree/${commit}`
  const label = {
    name,
    type: 'look',
    title: name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    description: `${caption} Simulated from the stock's published datasheet curves with Spectral Film LUT${printed}, applied with post-chain`,
    category: 'Color',
    tags: ['film', l.kind, ...l.traits, 'spectral', 'cube', 'lut'],
    version: '0.1.0',
    licence: 'MIT',
    requires: { items: { 'post-chain': '^0.1.1' } },
    source: {
      origin,
      terms: `MIT. Generated with Spectral Film LUT by Jan Lohse (MIT) from its digitised datasheet data for ${s.name}${printed}; tools/spectral-gen.py. Not made or endorsed by any film maker.`,
    },
    files: [`looks/${name}.json`, `looks/${name}.cube`],
    resembles,
  }
  writeFileSync(join(folder, 'shaderera.item.json'), `${JSON.stringify(label, null, 2)}\n`)
  writeFileSync(join(folder, 'preview', 'preview.json'), `${JSON.stringify({ caption }, null, 2)}\n`)
  writeFileSync(
    join(folder, 'README.md'),
    `${caption}

\`\`\`ts
import look from '../looks/${name}.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): \`frame\` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
\`\`\`

The LUT is a display LUT: sRGB in and out. Give the look a \`tonemap\` (\`agx\` or \`pbrNeutral\`) in
\`looks/${name}.json\` when your frame has light over white, or the LUT sees it clipped; lower
\`lut.strength\` to show less of it. \`post-chain\`'s README has every setting.

Made with [Spectral Film LUT](${origin}) by Jan Lohse (MIT), which simulates ${s.name} from its
published datasheet curves${printed}. It is a simulation: ${resembles.maker} did not make or endorse it.
`,
  )
}
writeFileSync(
  join(repo, 'tools', 'spectral-looks.tsv'),
  `${['name\tstock\tprint\twarmth\tcontrast\tblack\tsaturation', ...looks.map((l) => [l.name, l.s.name, l.s.print ?? '', ...[l.m.warmth, l.m.contrast, l.m.black, l.m.saturation].map((v) => v.toFixed(3))].join('\t'))].join('\n')}\n`,
)
console.log(`${looks.length} looks from spectral_film_lut@${commit.slice(0, 7)}`)
