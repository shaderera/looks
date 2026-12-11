// Makes one look per film style of t3mujinpack (João Almeida, MIT), from the HaldCLUTs the pack
// bakes from its darktable styles (haldcluts/), copied unchanged. The pack has no HaldCLUT for its
// two CineStill styles: give a folder of HaldCLUTs baked with darktable-cli from the pack's own
// Hald_CLUT_Identity.tif, named CineStill-50D.png and CineStill-800T.png. Each look is named by its
// result like the CLUT looks (kind, measured traits, speed); the stock goes in `resembles`.
//   node tools/import-t3mujin.mjs <t3mujinpack checkout> <baked folder> <shaderera checkout>
// Writes <name>/ folders here; a name another look has gets -2, -3.

import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const [pack, baked, shaderera] = process.argv.slice(2)
if (!pack || !baked || !shaderera)
  throw new Error('usage: node tools/import-t3mujin.mjs <t3mujinpack> <baked> <shaderera>')
const { decode } = createRequire(join(shaderera, 'apps', 'cli', 'package.json'))('fast-png')
const commit = execFileSync('git', ['-C', pack, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const darktable = '5.6.2'
const repo = join(import.meta.dirname, '..')

const KIND = { 'Black and White': 'mono', 'Color Negative': 'negative', 'Color Slide': 'slide' }
const KIND_WORDS = { mono: 'black-and-white film', negative: 'colour negative film', slide: 'colour slide film' }
const MAKERS = { AGFA: 'Agfa', Agfa: 'Agfa', Fuji: 'Fujifilm', Ilford: 'Ilford', Kodak: 'Kodak', CineStill: 'CineStill' }
/** Portra's colour codes as what they do. */
const CODES = { NC: 'natural', VC: 'vivid', UC: 'ultra' }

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
// The same lines as the CLUT looks: these LUTs are as varied.
const traitsOf = (m, kind) => {
  const t = []
  if (kind !== 'mono') {
    if (m.warmth > 0.03) t.push('warm')
    else if (m.warmth < -0.03) t.push('cool')
  } else if (m.warmth > 0.03) t.push('toned')
  if (m.contrast > 0.58) t.push('punchy')
  else if (m.contrast < 0.42) t.push('soft')
  if (m.black > 0.06) t.push('faded')
  if (kind !== 'mono') {
    if (m.saturation > 1.15) t.push('rich')
    else if (m.saturation < 0.8) t.push('muted')
  }
  return t
}

const styles = readdirSync(pack)
  .filter((f) => f.endsWith('.dtstyle'))
  .sort()
  .map((f) => {
    const [, group, film] = f.match(/^t3mujinpack - (.+?)_(.+)\.dtstyle$/)
    const own = join(pack, 'haldcluts', `t3mujinpack - ${group} - ${film}.png`)
    const hald = existsSync(own) ? own : join(baked, `${film.replace(/ /g, '-')}.png`)
    if (!existsSync(hald)) throw new Error(`no HaldCLUT for ${group} ${film}`)
    return { group, film, hald, ours: hald !== own }
  })

const looks = []
for (const s of styles) {
  const kind = KIND[s.group]
  const m = measure(lutOf(s.hald))
  const traits = traitsOf(m, kind)
  const words = s.film.split(' ')
  const maker = MAKERS[words[0]]
  const stock = words.slice(1).join(' ').replace('Kodakchrome', 'Kodachrome')
  const speed = s.film.match(/(\d{2,4})[A-Z]?\b/)?.[1]
  const code = words.map((w) => CODES[w]).find(Boolean)
  const base = [kind, ...traits, speed, code].filter(Boolean).join('-')
  let n = 1
  let name = base
  while (existsSync(join(repo, name)) || looks.some((l) => l.name === name)) name = `${base}-${++n}`
  looks.push({ ...s, kind, traits, m, name, resembles: { maker, stock } })
}

for (const l of looks) {
  const { name } = l
  const folder = join(repo, name)
  mkdirSync(join(folder, 'looks'), { recursive: true })
  mkdirSync(join(folder, 'preview'), { recursive: true })
  copyFileSync(l.hald, join(folder, 'looks', `${name}.png`))
  writeFileSync(
    join(folder, 'looks', `${name}.json`),
    `${JSON.stringify({ lut: { path: `looks/${name}.png`, strength: 1 } }, null, 2)}\n`,
  )
  const what = l.traits.length ? `A ${l.traits.join(', ')} ${KIND_WORDS[l.kind]} look` : `A ${KIND_WORDS[l.kind]} look`
  const caption = `${what} that resembles ${l.resembles.maker} ${l.resembles.stock}.`
  const style = `t3mujinpack - ${l.group}_${l.film}.dtstyle`
  const origin = `https://github.com/t3mujinpack/t3mujinpack/blob/${commit}/${encodeURI(style)}`
  const how = l.ours
    ? `baked by us with darktable-cli ${darktable} from the pack's Hald_CLUT_Identity.tif and this style (the pack has no HaldCLUT for it)`
    : `the pack's own HaldCLUT of this style, unchanged`
  const label = {
    name,
    type: 'look',
    title: name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    description: `${caption} A HaldCLUT of a t3mujinpack darktable style, applied with post-chain`,
    category: 'Color',
    tags: ['film', l.kind, ...l.traits, 'darktable', 'haldclut', 'lut'],
    version: '0.1.0',
    licence: 'MIT',
    requires: { items: { 'post-chain': '^0.1.1' } },
    source: {
      origin,
      terms: `MIT, Copyright (c) 2017 João Almeida (t3mujinpack). The LUT is ${how}. Not made or endorsed by any film maker.`,
    },
    files: [`looks/${name}.json`, `looks/${name}.png`],
    resembles: l.resembles,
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

Source: [${style}](${origin}) from t3mujinpack by João Almeida, MIT; the LUT is ${how}.
${l.resembles.maker} did not make or endorse it.
`,
  )
}
writeFileSync(
  join(repo, 'tools', 't3mujin-looks.tsv'),
  `${['name\tstyle\tmaker\tstock\tlut\twarmth\tcontrast\tblack\tsaturation', ...looks.map((l) => [l.name, `${l.group}_${l.film}`, l.resembles.maker, l.resembles.stock, l.ours ? `darktable ${darktable}` : 'pack', ...[l.m.warmth, l.m.contrast, l.m.black, l.m.saturation].map((v) => v.toFixed(3))].join('\t'))].join('\n')}\n`,
)
console.log(`${looks.length} looks from t3mujinpack@${commit.slice(0, 7)}`)
