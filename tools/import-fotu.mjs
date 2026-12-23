// Makes one look per LUT that tools/fotu-gen.py made from Fotufilm's 47 film profiles (CC BY-SA
// 4.0, Fotufilm, https://fotufilm.com, Copyright 2026 MUAStudio Inc.). The change: each profile's
// spectral sensitivity, dye densities, base density and characteristic curves are rendered with
// Spectral Film LUT (Jan Lohse, MIT), not the Fotufilm engine; colour negatives printed on Kodak
// 2383, black-and-white on Kodak 2302, slides and instant film alone. Each look is named by its
// result (kind, traits against the others of its kind, speed); the stock goes in `resembles`.
//   python tools/fotu-gen.py <fotufilm>/Sources/FotufilmCore/Stocks <fotufilm>/licenses/FILM-PROFILES.json <out>
//   node tools/import-fotu.mjs <out> <fotufilm checkout> <spectral_film_lut checkout>
// Writes <name>/ folders here; a name another look has gets -2, -3.

import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [out, fotu, sfl] = process.argv.slice(2)
if (!out || !fotu || !sfl) throw new Error('usage: node tools/import-fotu.mjs <out> <fotufilm> <spectral_film_lut>')
const rev = (dir) => execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const commit = rev(fotu)
const sflCommit = rev(sfl)
const repo = join(import.meta.dirname, '..')
const stocks = JSON.parse(readFileSync(join(out, 'stocks.json'), 'utf8'))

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
  infrared: 'colour infrared film',
  creative: 'creative colour negative, printed',
}
const kindOf = (s) =>
  s.mono
    ? 'mono'
    : /infrared/i.test(s.subtitle)
      ? 'infrared'
      : /instant/i.test(s.subtitle)
        ? 'instant'
        : s.reversal
          ? 'slide'
          : /creative/i.test(s.subtitle)
            ? 'creative'
            : /motion picture/i.test(s.subtitle)
              ? 'cine'
              : 'negative'
/** Box speeds where the name has none or a catalogue number in its place. */
const SPEED = { aerocolor2460: 125, aerochrome1443: 400, doublex5222: 250, infraredcolor: 0, lomochromemetropolis: 0, lomochromepurple: 0, lomochrometurquoise: 0, fp4plus125: 125, hp5plus400: 400 }
/** What sets a stock apart where the result alone does not: its colour swap, or its format. */
const VARIANT = { lomochromemetropolis: 'bleached', lomochromepurple: 'purple', lomochrometurquoise: 'turquoise', instaxmini: 'mini', instaxwide: 'wide' }

const median = (v) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)]
const traitsOf = (m, kind, all) => {
  const same = all.filter((o) => o.kind === kind)
  const t = []
  if (kind !== 'mono' && kind !== 'infrared') {
    if (m.warmth > 0.03) t.push('warm')
    else if (m.warmth < -0.03) t.push('cool')
  }
  if (same.length > 2 && m.contrast > median(same.map((o) => o.m.contrast)) + 0.03) t.push('punchy')
  else if (same.length > 2 && m.contrast < median(same.map((o) => o.m.contrast)) - 0.03) t.push('soft')
  if (m.black > 0.06) t.push('faded')
  if (same.length > 2 && kind !== 'mono' && kind !== 'infrared') {
    const sat = median(same.map((o) => o.m.saturation))
    if (m.saturation > sat * 1.1) t.push('rich')
    else if (m.saturation < sat * 0.9) t.push('muted')
  }
  return t
}

const makerOf = (s) => {
  // Aerochrome's profile is filed under its process (AR-5); a Creative profile is no one's stock.
  const m = s.subtitle.split(' · ')[0]
  return m === 'AR-5' ? 'Kodak' : m === 'Creative' ? undefined : m
}
const stockOf = (s) =>
  s.name
    .replace(/^(Kodak|Harman)\s+/, '')
    .replace(/^instax (mini|wide)$/, (_, f) => `Instax ${f[0].toUpperCase()}${f.slice(1)}`)
    .replace(/^LomoChrome/, 'LomoChrome')

const measured = stocks.map((s) => ({ s, kind: kindOf(s), m: measure(lutOf(join(out, s.file))) }))
const looks = []
for (const { s, kind, m } of measured) {
  const traits = traitsOf(m, kind, measured)
  const speed = s.id in SPEED ? SPEED[s.id] : s.iso
  const base = [kind, ...traits, speed || '', VARIANT[s.id]].filter(Boolean).join('-')
  let n = 1
  let name = base
  while (existsSync(join(repo, name)) || looks.some((l) => l.name === name)) name = `${base}-${++n}`
  const maker = makerOf(s)
  looks.push({ s, kind, traits, m, name, resembles: maker ? { maker, stock: stockOf(s) } : undefined })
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
  const what = l.traits.length ? `A ${l.traits.join(', ')} ${KIND_WORDS[l.kind]}` : `A ${KIND_WORDS[l.kind]}`
  const like = l.resembles ? ` that resembles ${l.resembles.stock.startsWith(l.resembles.maker) ? '' : `${l.resembles.maker} `}${l.resembles.stock}` : ` after Fotufilm's ${s.name}`
  const caption = `${what} look${like}.`
  const printed = s.print ? `, printed on ${s.print}` : ''
  const origin = `https://github.com/DhaliwalX/fotufilm-engine/blob/${commit}/Sources/FotufilmCore/Stocks/${s.id}.json`
  const change = `Changed: rendered with Spectral Film LUT (Jan Lohse, MIT, ${sflCommit.slice(0, 7)})${printed}, not with the Fotufilm engine; tools/fotu-gen.py`
  const label = {
    name,
    type: 'look',
    title: name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    description: `${caption} From Fotufilm's ${s.name} profile, rendered with Spectral Film LUT, applied with post-chain`,
    category: 'Color',
    tags: ['film', l.kind, ...l.traits, 'fotufilm', 'spectral', 'cube', 'lut'],
    version: '0.1.0',
    licence: 'CC-BY-SA-4.0',
    requires: { items: { 'post-chain': '^0.1.1' } },
    source: {
      origin,
      terms: `CC BY-SA 4.0. Film profile by Fotufilm (https://fotufilm.com), Copyright 2026 MUAStudio Inc. ${change}. Not made or endorsed by Fotufilm or any film maker.`,
    },
    files: [`looks/${name}.json`, `looks/${name}.cube`],
    ...(l.resembles ? { resembles: l.resembles } : {}),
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

Film profile: [${s.id}.json](${origin}) by [Fotufilm](https://fotufilm.com), Copyright 2026
MUAStudio Inc., CC BY-SA 4.0. Changed: its spectral and curve data rendered with
[Spectral Film LUT](https://github.com/JanLohse/spectral_film_lut) by Jan Lohse (MIT)${printed},
not with the Fotufilm engine, so it is not Fotufilm's own rendering. This look is CC BY-SA 4.0 too: a
change you share stays under it, with the attribution.${l.resembles ? ` ${l.resembles.maker} did not make or endorse it.` : ''}
`,
  )
}
writeFileSync(
  join(repo, 'tools', 'fotu-looks.tsv'),
  `${['name\tprofile\tstock\tprint\twarmth\tcontrast\tblack\tsaturation', ...looks.map((l) => [l.name, l.s.id, l.s.name, l.s.print ?? '', ...[l.m.warmth, l.m.contrast, l.m.black, l.m.saturation].map((v) => v.toFixed(3))].join('\t'))].join('\n')}\n`,
)
console.log(`${looks.length} looks from fotufilm-engine@${commit.slice(0, 7)}`)
