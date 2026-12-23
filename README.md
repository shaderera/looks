# Shaderera looks

Looks for [Shaderera](https://github.com/shaderera/shaderera): finished appearances you pick by
eye, such as a warm film negative or a tungsten night, and apply to a film, footage, a three.js
scene or a still.

A look is data, not code: settings and files (a LUT, a curve) for the plugins it requires, and a
preview rendered by those plugins. `npx shaderera add <look>` adds the plugins and copies the
look's files into your project, where they are yours to change. Adding a look changes nothing
until your film's code calls it. See
[ADR 0026](https://github.com/shaderera/shaderera/blob/main/docs/adr/0026-looks.md).

`warm-negative` is made by the Shaderera team (MIT). The others come from five open sources, each
look named by what it is and how its LUT measures:

| Looks | Source | Licence |
|---|---|---|
| 341 | Pat David's film simulation HaldCLUTs, [NatronGitHub/clut](https://github.com/NatronGitHub/clut), unchanged | CC BY-SA 4.0 |
| 53 | [t3mujinpack](https://github.com/t3mujinpack/t3mujinpack), by João Almeida | MIT |
| 47 | [Fotufilm](https://github.com/DhaliwalX/fotufilm-engine)'s film profiles, rendered with Spectral Film LUT (`tools/fotu-gen.py`) | CC BY-SA 4.0 |
| 45 | [Spectral Film LUT](https://github.com/JanLohse/spectral_film_lut), by Jan Lohse (`tools/spectral-gen.py`) | MIT |
| 10 | [Imprint](https://github.com/luqie0106/Imprint)'s compact camera modes | Apache-2.0 |

## Layout

One folder per look, named by its result (`warm-negative`, never a film stock or brand):

```
warm-negative/
  shaderera.item.json   type "look", licence, source, requires
  README.md             what it does, its input space, where it goes in render(t)
  ...                   its data files: settings, .cube or Hald LUTs
```

## Adding or changing a look

`node tools/check.mjs <shaderera checkout>` checks every look, as CI does: the engine's check of its
label, that no two looks have the same LUT, that a black-and-white LUT is not called a colour film,
and that a stock is written one way, without its maker's name. Once a version is on shaderera.com
it never changes: raise `version` with any later change.

Its preview is rendered in a shaderera checkout, from `packages/plugins/previews`:
`node scripts/render.ts --look <the look's folder>`.

## Licences

There is no single licence for this repository. Each look names its own in `licence`, and in
`source` where it came from: the upstream at a pinned revision, with its terms and attribution.
Looks made by the Shaderera team are MIT. A look built from someone else's work keeps that work's
licence (CC BY-SA stays CC BY-SA) and says what was changed.

A source becomes a look only when its licence is known and allows redistribution. LUTs whose
licence forbids redistribution or resale, and camera makers' own LUTs, are not here: bring them
into your project yourself and apply them with the `color-lut` plugin.

A look that resembles a film stock says so in its label, `"resembles": { "maker": "Kodak", "stock":
"Portra 400" }`, and its badge and card show it in words with LOOK beside it ("PORTRA 400 LOOK"),
never the maker's logo, box art or lettering. The look is still named by its result. Looks are
unofficial; no film maker made or endorses them.
