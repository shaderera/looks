// Checks every look here, in CI and before a pull request:
//   node tools/check.mjs <shaderera checkout>
// The engine's own check of a label (licence, source, plugins it requires) comes first: every look
// is published to a throwaway registry. Then what only this repository can know:
// - a look's folder, settings, LUT, caption and description agree with its label;
// - no two looks have the same LUT;
// - a look whose LUT has no colour is not called a colour film, nor the other way round;
// - a stock is written one way, without its maker's name (the label has it already).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const engine = process.argv[2] && resolve(process.argv[2])
if (!engine) throw new Error('usage: node tools/check.mjs <shaderera checkout>')
const cli = join(engine, 'apps', 'cli')
const { decode } = createRequire(join(cli, 'package.json'))('fast-png')
const repo = join(import.meta.dirname, '..')
const names = readdirSync(repo).filter((d) => existsSync(join(repo, d, 'shaderera.item.json')))

const registry = mkdtempSync(join(tmpdir(), 'shaderera-looks-'))
try {
  // 100 at a time: Windows caps a command line.
  for (let k = 0; k < names.length; k += 100)
    execFileSync(
      process.execPath,
      [join(cli, 'bin', 'shaderera.js'), 'publish', ...names.slice(k, k + 100), '--site', registry],
      { cwd: repo, stdio: ['ignore', 'ignore', 'inherit'] },
    )
} finally {
  rmSync(registry, { recursive: true, force: true })
}

/** The largest spread between a colour's channels over a LUT's entries, 0 to 1. */
const chroma = (file) => {
  let max = 0
  const see = (r, g, b) => {
    max = Math.max(max, Math.max(r, g, b) - Math.min(r, g, b))
  }
  if (file.endsWith('.png')) {
    const { data, channels, depth } = decode(readFileSync(file))
    const top = depth === 16 ? 65535 : 255
    for (let i = 0; i < data.length; i += channels * 7)
      see(data[i] / top, data[i + 1] / top, data[i + 2] / top)
  } else
    for (const row of readFileSync(file, 'utf8').split('\n'))
      if (/^\s*[-\d.]/.test(row)) see(...row.trim().split(/\s+/).map(Number))
  return max
}

const problems = []
const luts = new Map()
const spellings = new Map()
for (const name of names) {
  const bad = (what) => problems.push(`${name}: ${what}`)
  const read = (f) => readFileSync(join(repo, name, f), 'utf8')
  const label = JSON.parse(read('shaderera.item.json'))
  if (label.name !== name) bad(`its label names it ${label.name}`)
  if (!label.source.terms) bad('its source has no terms')
  if (!existsSync(join(repo, name, 'README.md'))) bad('it has no README.md')
  for (const f of label.files) if (!existsSync(join(repo, name, f))) bad(`it has no ${f}`)
  const lut = JSON.parse(read(`looks/${name}.json`)).lut?.path
  if (!label.files.includes(lut)) {
    bad(`its settings read ${lut}, which it does not list`)
    continue
  }

  const file = join(repo, name, lut)
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex')
  if (luts.has(hash)) bad(`its LUT is ${luts.get(hash)}'s`)
  luts.set(hash, name)

  const { caption } = JSON.parse(read('preview/preview.json'))
  const mono = chroma(file) < 0.02
  if (mono && /colou?r (negative|slide)/.test(label.description + caption))
    bad('its LUT is black and white, and its words say colour')
  if (!mono && /black-and-white/.test(label.description + caption) && chroma(file) > 0.35)
    bad('its words say black and white, and its LUT has colour')

  const r = label.resembles
  if (!r) continue
  if (r.stock.toLowerCase().startsWith(`${r.maker.toLowerCase()} `))
    bad(`its stock "${r.stock}" repeats the maker`)
  const like = `${r.maker} ${r.stock}`
  if (!label.description.includes(like) || !caption.includes(like))
    bad(`its description and caption must both say "${like}"`)
  const key = like.toLowerCase().replace(/[\s-]+(?=[a-z\d])/g, '')
  if ((spellings.get(key) ?? like) !== like) bad(`"${like}" is written "${spellings.get(key)}" elsewhere`)
  spellings.set(key, spellings.get(key) ?? like)
}
if (problems.length) {
  console.error(`${problems.length} problems:\n${problems.join('\n')}`)
  process.exit(1)
}
console.log(`${names.length} looks, no problems`)
