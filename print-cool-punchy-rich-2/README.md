A cool, punchy, rich motion picture print film look that resembles Kodak 2393 (constant L, clip).

```ts
import look from '../looks/print-cool-punchy-rich-2.json'
import { createChain, readLook } from './post/chain.ts'

// in open: the look's LUT is read now, so a missing file fails here
const chain = createChain(host, host.manifest)
await chain.load(readLook(look))

// in render(t, options): `frame` is your picture, a texture of host.gpu at the frame's size
return { color: await chain.apply(frame, readLook(look), { frame: options.frame }), alpha: 'opaque' }
```

The LUT is a display LUT: sRGB in and out. Give the look a `tonemap` (`agx` or `pbrNeutral`) in
`looks/print-cool-punchy-rich-2.json` when your frame has light over white, or the LUT sees it clipped; lower
`lut.strength` to show less of it. `post-chain`'s README has every setting.

Source: [print/kodak2393_constlclip.png](https://github.com/NatronGitHub/clut/blob/af7b50d4caf6244fb6895a647f5b6a84efe7931a/print/kodak2393_constlclip.png), by Pat David and the RawTherapee film simulation
contributors, CC BY-SA 4.0, unchanged. This look is CC BY-SA 4.0 too: a change you share stays under
it, with the attribution. Kodak did not make or endorse it.
