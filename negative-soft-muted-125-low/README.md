A soft, muted colour negative film, printed look that resembles Kodak Aerocolor IV 2460 Low.

```ts
import look from '../looks/negative-soft-muted-125-low.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
```

The LUT is a display LUT: sRGB in and out. Give the look a `tonemap` (`agx` or `pbrNeutral`) in
`looks/negative-soft-muted-125-low.json` when your frame has light over white, or the LUT sees it clipped; lower
`lut.strength` to show less of it. `post-chain`'s README has every setting.

Made with [Spectral Film LUT](https://github.com/JanLohse/spectral_film_lut/tree/ab50bea7e67bece2156e3f3659af159991b05530) by Jan Lohse (MIT), which simulates Kodak Aerocolor IV 2460 Low from its
published datasheet curves, printed on Kodak Vision 2383. It is a simulation: Kodak did not make or endorse it.
