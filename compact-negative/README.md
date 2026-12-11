A negative film look: lifted blacks, soft contrast, restrained colour, resembling Ricoh GR III Negative Film.

```ts
import look from '../looks/compact-negative.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
```

The LUT is a display LUT: sRGB in and out. Give the look a `tonemap` (`agx` or `pbrNeutral`) in
`looks/compact-negative.json` when your frame has light over white, or the LUT sees it clipped; lower
`lut.strength` to show less of it. `post-chain`'s README has every setting.

Source: [assets/ricoh/Ricoh_GR3_PS_Filter/LUT/GR3_Negative_Film.cube](https://github.com/luqie0106/Imprint/blob/9eb4a12b03b23e00737062104b0430480f720a95/assets/ricoh/Ricoh_GR3_PS_Filter/LUT/GR3_Negative_Film.cube), by luqie0106, Apache License 2.0 (`looks/LICENSE-Apache-2.0.txt`), unchanged. It is
their imitation of the camera's colour mode; Ricoh did not make or endorse it.
