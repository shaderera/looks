A punchy, rich colour slide film look that resembles Kodak Ektachrome 100 G.

```ts
import look from '../looks/slide-punchy-rich-100-2.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
```

The LUT is a display LUT: sRGB in and out. Give the look a `tonemap` (`agx` or `pbrNeutral`) in
`looks/slide-punchy-rich-100-2.json` when your frame has light over white, or the LUT sees it clipped; lower
`lut.strength` to show less of it. `post-chain`'s README has every setting.

Source: [t3mujinpack - Color Slide_Kodak Ektachrome 100 G.dtstyle](https://github.com/t3mujinpack/t3mujinpack/blob/0b421f3e25209ed78253d1724a29cc6255c5e7fe/t3mujinpack%20-%20Color%20Slide_Kodak%20Ektachrome%20100%20G.dtstyle) from t3mujinpack by João Almeida, MIT; the LUT is the pack's own HaldCLUT of this style, unchanged.
Kodak did not make or endorse it.
