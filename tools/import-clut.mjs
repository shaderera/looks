// Makes one look per HaldCLUT of Pat David's film simulation collection (NatronGitHub/clut,
// CC BY-SA 4.0), each named by its result: what it is (negative, slide, instant, mono, print,
// creative), then how it measures on its own LUT (warm or cool, soft or punchy, faded, rich or
// muted), then the film speed when the stock has one. The stock it resembles goes in `resembles`
// (decision 0026, point 5). The LUT is copied unchanged.
//   node tools/import-clut.mjs <clut checkout> <shaderera checkout>
// The clut checkout's commit is recorded in every look's source. Writes <name>/ folders here.

import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'

const [clut, shaderera] = process.argv.slice(2)
if (!clut || !shaderera) throw new Error('usage: node tools/import-clut.mjs <clut> <shaderera>')
const { decode } = createRequire(join(shaderera, 'apps', 'cli', 'package.json'))('fast-png')
const commit = execFileSync('git', ['-C', clut, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const repo = join(import.meta.dirname, '..')

/** What a folder of the collection is, as the first word of a look's name. */
const KIND = {
  bw: 'mono',
  colorslide: 'slide',
  instant_consumer: 'instant',
  instant_pro: 'instant',
  negative_color: 'negative',
  negative_new: 'negative',
  negative_old: 'negative',
  print: 'print',
  picturefx: 'creative',
  various: 'creative',
}
const KIND_WORDS = {
  mono: 'black-and-white film',
  slide: 'colour slide film',
  instant: 'instant film',
  negative: 'colour negative film',
  print: 'motion picture print film',
  creative: 'creative grade',
}
const MAKERS = {
  agfa: 'Agfa',
  fuji: 'Fujifilm',
  kodak: 'Kodak',
  ilford: 'Ilford',
  polaroid: 'Polaroid',
  rollei: 'Rollei',
  lomography: 'Lomography',
}
/** Words in the creative folders' file names that are someone's name: what the look is instead. */
const CREATIVE = {
  expired_polaroid: 'expired-instant',
  lomo: 'toy-camera',
  sutro_fx: 'dark-vignette-tone',
  "60's": 'sixties',
  "60's_faded": 'sixties-faded',
  "60's_faded_alt": 'sixties-faded-alt',
}

/** The stock a file name resembles: its maker and the rest, as the stock's name reads. */
const stockOf = (file) => {
  let words = file.replace(/^generic_/, '').split('_')
  if (words[0] === 'fuji' && words[1] === 'ilford') words = words.slice(1)
  if (/^(fuji|kodak)\d{4}$/.test(words[0] ?? '')) words = [words[0].replace(/\d+/, ''), words[0].replace(/\D+/, ''), ...words.slice(1)]
  const maker = MAKERS[words[0]]
  if (!maker) return undefined
  const stock = words
    .slice(1)
    .map((w) =>
      /^[-+]+$/.test(w) || /\d/.test(w) || w.length <= 3 ? w.toUpperCase() : w.replace(/(^|-)([a-z])/g, (_, d, c) => d + c.toUpperCase()),
    )
    .join(' ')
    .replace(/\bCONSTLCLIP\b|\bConstlclip\b/, '(constant L, clip)')
    .replace(/\bConstlmap\b/, '(constant L, map)')
    .replace(/\bCuspclip\b/, '(cusp clip)')
  return { maker, stock }
}

/** A HaldCLUT read as a lookup: f(r, g, b) at the grid point nearest each 0–1 value. */
const lutOf = (file) => {
  const png = decode(readFileSync(file))
  const { width, channels, data } = png
  const size = Math.round(Math.cbrt(width)) ** 2
  const max = png.depth === 16 ? 65535 : 255
  return (r, g, b) => {
    const i = (v) => Math.round(Math.min(1, Math.max(0, v)) * (size - 1))
    const k = (i(r) + i(g) * size + i(b) * size * size) * channels
    return [data[k] / max, data[k + 1] / max, data[k + 2] / max]
  }
}

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const chroma = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b)
const HUES = [
  [0.7, 0.3, 0.3],
  [0.7, 0.6, 0.3],
  [0.3, 0.7, 0.3],
  [0.3, 0.6, 0.7],
  [0.3, 0.3, 0.7],
  [0.7, 0.3, 0.6],
]

/** How a LUT measures, in display values: its warmth, contrast, black, saturation, and if mono. */
const measure = (f) => {
  const grey = f(0.46, 0.46, 0.46)
  const out = HUES.map((c) => f(...c))
  const mono = out.every((c) => chroma(c) < 0.04)
  return {
    warmth: grey[0] - grey[2],
    contrast: luma(f(0.75, 0.75, 0.75)) - luma(f(0.25, 0.25, 0.25)),
    black: luma(f(0, 0, 0)),
    saturation: out.reduce((s, c) => s + chroma(c), 0) / (0.4 * out.length),
    mono,
  }
}

/** The words for how it measures: the result a person sees. */
const traitsOf = (m, kind, file) => {
  const t = []
  // The source's own word for a variant's colour wins over the measure.
  if (/(^|_)(cold|cool)(_|$)/.test(file)) t.push('cool')
  else if (/(^|_)warm(_|$)/.test(file)) t.push('warm')
  else if (m.warmth > 0.03) t.push(m.mono || kind === 'mono' ? 'toned' : 'warm')
  else if (m.warmth < -0.03) t.push(m.mono || kind === 'mono' ? 'cold' : 'cool')
  if (m.contrast > 0.58) t.push('punchy')
  else if (m.contrast < 0.42) t.push('soft')
  if (m.black > 0.06) t.push('faded')
  if (!m.mono && kind !== 'mono') {
    if (m.saturation > 1.15) t.push('rich')
    else if (m.saturation < 0.8) t.push('muted')
  }
  return t
}

const files = Object.keys(KIND)
  .flatMap((dir) =>
    readdirSync(join(clut, dir))
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => ({ dir, file: f.slice(0, -4) })),
  )

const taken = new Map()
const looks = []
for (const { dir, file } of files) {
  const kind = KIND[dir]
  const f = lutOf(join(clut, dir, `${file}.png`))
  const m = measure(f)
  const resembles = kind === 'creative' ? undefined : stockOf(file)
  const traits = traitsOf(m, kind, file)
  let base
  if (kind === 'creative')
    base = CREATIVE[file] ?? file.replace(/^(analogfx|goldfx|zilverfx)_/, '').replace(/[^a-z0-9]+/g, '-')
  else {
    const speed = file.match(/(?:^|_)(\d{2,4})(?=[a-z]*(?:_|$))/)?.[1]
    const variant = (file.match(/_([-+]+)(?:_alt)?$/)?.[1] ?? '')
      .replace(/^\++$/, (p) => `plus${p.length}`)
      .replace(/^-+$/, (p) => `minus${p.length}`)
    base = [kind, ...traits, speed, variant].filter(Boolean).join('-')
  }
  base = base.replace(/-+$/, '')
  const n = (taken.get(base) ?? 0) + 1
  taken.set(base, n)
  const name = n === 1 ? base : `${base}-${n}`
  looks.push({ dir, file, kind, name, traits, resembles, m })
}

for (const l of looks) {
  const folder = join(repo, l.name)
  mkdirSync(join(folder, 'looks'), { recursive: true })
  mkdirSync(join(folder, 'preview'), { recursive: true })
  copyFileSync(join(clut, l.dir, `${l.file}.png`), join(folder, 'looks', `${l.name}.png`))
  writeFileSync(
    join(folder, 'looks', `${l.name}.json`),
    `${JSON.stringify({ lut: { path: `looks/${l.name}.png`, strength: 1 } }, null, 2)}\n`,
  )
  const what = l.traits.length ? `A ${l.traits.join(', ')} ${KIND_WORDS[l.kind]} look` : `A ${KIND_WORDS[l.kind]} look`
  const like = l.resembles ? ` that resembles ${l.resembles.maker} ${l.resembles.stock}` : ''
  const caption = `${what}${like}.`
  const title = l.name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
  const origin = `https://github.com/NatronGitHub/clut/blob/${commit}/${l.dir}/${l.file}.png`
  const label = {
    name: l.name,
    type: 'look',
    title,
    description: `${caption} A HaldCLUT from Pat David's film simulation collection, applied with post-chain`,
    category: 'Color',
    tags: ['film', l.kind, ...l.traits, 'haldclut', 'lut'],
    version: '0.1.0',
    licence: 'CC-BY-SA-4.0',
    requires: { items: { 'post-chain': '^0.1.1' } },
    source: {
      origin,
      terms:
        'CC BY-SA 4.0. HaldCLUT by Pat David and the RawTherapee film simulation contributors (NatronGitHub/clut), unchanged. Not made or endorsed by any film maker.',
    },
    files: [`looks/${l.name}.json`, `looks/${l.name}.png`],
    ...(l.resembles ? { resembles: l.resembles } : {}),
  }
  writeFileSync(join(folder, 'shaderera.item.json'), `${JSON.stringify(label, null, 2)}\n`)
  writeFileSync(join(folder, 'preview', 'preview.json'), `${JSON.stringify({ caption }, null, 2)}\n`)
  writeFileSync(
    join(folder, 'README.md'),
    `${caption}

\`\`\`ts
import look from '../looks/${l.name}.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): \`frame\` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
\`\`\`

The LUT is a display LUT: sRGB in and out. Give the look a \`tonemap\` (\`agx\` or \`pbrNeutral\`) in
\`looks/${l.name}.json\` when your frame has light over white, or the LUT sees it clipped; lower
\`lut.strength\` to show less of it. \`post-chain\`'s README has every setting.

Source: [${l.dir}/${l.file}.png](${origin}), by Pat David and the RawTherapee film simulation
contributors, CC BY-SA 4.0, unchanged. This look is CC BY-SA 4.0 too: a change you share stays under
it, with the attribution.${l.resembles ? ` ${l.resembles.maker} did not make or endorse it.` : ''}
`,
  )
}
writeFileSync(
  join(repo, 'tools', 'clut-looks.tsv'),
  `${['name\tsource\tmaker\tstock\twarmth\tcontrast\tblack\tsaturation', ...looks.map((l) => [l.name, `${l.dir}/${l.file}.png`, l.resembles?.maker ?? '', l.resembles?.stock ?? '', ...[l.m.warmth, l.m.contrast, l.m.black, l.m.saturation].map((v) => v.toFixed(3))].join('\t'))].join('\n')}\n`,
)
console.log(`${looks.length} looks from ${basename(clut)}@${commit.slice(0, 7)}`)
