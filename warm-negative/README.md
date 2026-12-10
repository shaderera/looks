A warm colour-negative print: soft highlight roll-off, slightly lifted warm blacks, gentle saturation, a little halation around lights and fine grain.

```ts
import warmNegative from '../looks/warm-negative.json'
import { createChain, type Look } from './post/chain.ts'

// JSON imports widen 'agx' to string and [1, 0.55, 0.3] to number[]: go through unknown
const look = warmNegative as unknown as Look

// in open, which may be async (Open returns a Source or a Promise of one)
const { width, height } = host.manifest
const chain = createChain(host, { width, height })
await chain.load(look) // checks the look and reads its LUT now, so a bad one fails here

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
const color = await chain.apply(frame, look, { frame: options.frame })
return { color, alpha: 'opaque' }

// in dispose
chain.dispose()
```

Applying the look is the one `chain.apply` call a frame; `createChain` and `load` run once in
`open`. Draw (and submit) your frame before `apply`. Don't destroy the texture `apply` returns:
the chain owns it, and `dispose` frees it.

`npx shaderera add warm-negative` copies two files into the project, `looks/warm-negative.json`
(the settings) and `looks/warm-negative.cube` (the print curve), and adds `post-chain`, which
applies them, with the plugins it uses. Nothing changes until your code calls `chain.apply`.
The files are yours from then on: change any number.

## What it takes

`frame` must be a texture of `host.gpu` at the frame's size with `TEXTURE_BINDING` usage (add
`RENDER_ATTACHMENT` too if you draw into it), holding **scene-linear Rec.709 light**: what a
renderer or a WGSL shader writes before any tone map or sRGB encode. Make it `rgba16float` so light
over 1 (lamps, sun on chrome, specular glints) keeps its value: that light is what the soft
roll-off and the halation work on. The look brings its own tone map and encode, so do neither
before it. A WGSL shader that writes linear light into that texture needs no `input`: that is the
default.

Other sources, set `input` in the look:
- **sRGB display values** (a Canvas2D drawing, a decoded PNG, an 8-bit video frame):
  `{ ...look, input: { transfer: 'srgb', gamut: 'rec709' } }`. Nothing is over white there, so no
  halation shows; lower `halation.threshold` to about 0.8 if you want some.
- **Log footage**: the clip's curve, gamut and range, for example
  `{ ...look, input: { transfer: 'slog3', gamut: 'sgamut3cine', range: clip.colour.range } }`.
  `post-chain`'s README lists the curves and gamuts.

Build that look once in `open`, not every frame. The output is an opaque `rgba8unorm` texture of
display values, the same texture on every call; return it as the frame. SDR only: the print curve
is a display LUT, so it would clip an `hdr10` render's highlights.

## The settings

`looks/warm-negative.json`, a `Look` for `post-chain`, applied in this order:

| Setting | Value | What it does |
|---|---|---|
| `whiteBalance` | `6700` | the scene is read as lit at 6700 K and shown at D65, so everything warms a little. Lower (6500) is neutral, higher (7500) warmer |
| `exposure` | `0` | stops: +1 doubles the light. Raise it for a brighter, more washed print |
| `halation.amount` | `0.12` | how much of the light over the threshold comes back as a warm glow. 0 turns it off; 0.4 is strong |
| `halation.threshold` | `1.2` | the scene-linear light that starts to glow, a little above diffuse white, so only lights and glints glow |
| `halation.knee` | `0.5` | how softly the glow starts around the threshold |
| `halation.radius` | `18` | red's reach in px at 1920×1080 (a Gaussian of σ 9, so the glow fades out within about 30 px). Scale it with the frame: 36 at 3840×2160, 12 at 1280×720 |
| `halation.spread` | `[1, 0.55, 0.3]` | each channel's reach as a share of `radius`: red widest, so the halo is red-orange at its edge |
| `halation.tint` | `[1, 0.45, 0.2]` | the glow's colour |
| `tonemap` | `"agx"` | the soft highlight roll-off: light far over white shoulders into the print instead of clipping, and loses saturation as it goes, as film does. `"pbrNeutral"` keeps more colour and contrast |
| `lut.path` | `"looks/warm-negative.cube"` | the print curve below, after the tone map |
| `lut.strength` | `1` | how much of the print curve shows; 0.5 is half way to the plain tone map |
| `grain.amount` | `0.025` | the grain's strength (σ as a share of white). 0 turns it off; 0.05 is coarse stock |
| `grain.size` | `1.3` | a grain's size in px at 1080; scale it with the frame like `radius` |
| `grain.color` | `0.15` | 0 is the same grain on every channel, 1 each channel its own |
| `grain.midtones` | `0.7` | how much the grain keeps to the mid-tones, leaving blacks and whites cleaner |

Grain moves every frame (its seed is `options.frame`). Add `"seed": 1` to `grain` for grain that
holds still.

### The print curve

`looks/warm-negative.cube` is a 33³ display LUT (sRGB-encoded Rec.709 in and out) made from these
numbers by `make-lut.mjs` in [shaderera/looks](https://github.com/shaderera/looks/tree/main/warm-negative),
which is not copied into your project:
- black lands on `[0.035, 0.027, 0.018]`: lifted a little, and warm;
- white lands on `[0.97, 0.96, 0.945]`: a soft cream, never full white;
- a gentle S on the luma (`contrast` 0.22 of a smoothstep);
- saturation 0.88, and 35% less again in the highlights;
- a touch of warmth in the mid-tones, `[1.015, 1, 0.98]`, most at mid-grey.

To change those, edit the numbers in `make-lut.mjs`, run `node warm-negative/make-lut.mjs` from a
clone of the repository and copy the new `.cube` over yours. Or lower `lut.strength` for less of
it.

### What it gives, in numbers

The colour stages at the settings above (`chainColor`, 8-bit display values; halation and grain
left out):

| Scene-linear light in | Out |
|---|---|
| black, 0 | 9 7 5 |
| 0.01 | 22 21 17 |
| mid-grey, 0.18 | 129 126 118 |
| diffuse white, 1 | 204 200 193 |
| 3 | 231 228 222 |
| 8 | 242 239 235 |
| skin, sRGB 224 172 140 | 191 166 145 |

## Licence

MIT, made by the Shaderera team. Inspired by the look of colour negative film printed warm; it
imitates no particular film stock, and no film maker made or endorses it.
