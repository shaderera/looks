A soft, rich colour negative film look that resembles CineStill 800T.

```ts
import look from '../looks/negative-soft-rich-800.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
```

The LUT is a display LUT: sRGB in and out. Give the look a `tonemap` (`agx` or `pbrNeutral`) in
`looks/negative-soft-rich-800.json` when your frame has light over white, or the LUT sees it clipped; lower
`lut.strength` to show less of it. `post-chain`'s README has every setting.

Source: [t3mujinpack - Color Negative_CineStill 800T.dtstyle](https://github.com/t3mujinpack/t3mujinpack/blob/0b421f3e25209ed78253d1724a29cc6255c5e7fe/t3mujinpack%20-%20Color%20Negative_CineStill%20800T.dtstyle) from t3mujinpack by João Almeida, MIT; the LUT is baked by us with darktable-cli 5.6.2 from the pack's Hald_CLUT_Identity.tif and this style (the pack has no HaldCLUT for it).
CineStill did not make or endorse it.
