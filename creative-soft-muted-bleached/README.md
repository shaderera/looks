A soft, muted creative colour negative, printed look that resembles Lomography LomoChrome Metropolis.

```ts
import look from '../looks/creative-soft-muted-bleached.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
```

The LUT is a display LUT: sRGB in and out. Give the look a `tonemap` (`agx` or `pbrNeutral`) in
`looks/creative-soft-muted-bleached.json` when your frame has light over white, or the LUT sees it clipped; lower
`lut.strength` to show less of it. `post-chain`'s README has every setting.

Film profile: [lomochromemetropolis.json](https://github.com/DhaliwalX/fotufilm-engine/blob/6e22890c55c9b84d9f0a1f259cda6f0c391e80e5/Sources/FotufilmCore/Stocks/lomochromemetropolis.json) by [Fotufilm](https://fotufilm.com), Copyright 2026
MUAStudio Inc., CC BY-SA 4.0. Changed: its spectral and curve data rendered with
[Spectral Film LUT](https://github.com/JanLohse/spectral_film_lut) by Jan Lohse (MIT), printed on Kodak Vision 2383,
not with the Fotufilm engine, so it is not Fotufilm's own rendering. This look is CC BY-SA 4.0 too: a
change you share stays under it, with the attribution. Lomography did not make or endorse it.
