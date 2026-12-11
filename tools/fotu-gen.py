# Generates one 33^3 display LUT (sRGB in, Rec. 709 + sRGB out) per Fotufilm film profile
# (CC BY-SA 4.0, Fotufilm, https://fotufilm.com, (c) MUAStudio Inc.): the profile's spectral
# sensitivity, dye densities, base density and sampled characteristic curves are read into Spectral
# Film LUT's stock format and rendered by its pipeline, not by the Fotufilm engine. Colour negatives
# are printed on Kodak 2383, black-and-white negatives on Kodak 2302, slides and instant film alone.
#   python fotu-gen.py <Stocks folder> <licensed ids json> <out folder> [id ...]
import json
import math
import os
import sys

import numpy as np
import spectral_film_lut as sfl
from spectral_film_lut.core.utils import create_lut
from spectral_film_lut.data.film_data import FilmData
from spectral_film_lut.film_spectral import FilmSpectral

stocks, licensed, out, *only = sys.argv[1:]
os.makedirs(out, exist_ok=True)
ids = sorted(json.load(open(licensed, encoding="utf-8")))
if only:
    ids = [i for i in ids if i in only]
WL = [380 + 5 * i for i in range(81)]


def load(data, negative=None):
    f = FilmSpectral(data)
    if negative is not None and f.stage == "print" and f.density_measure == "status_a":
        f.set_color_checker(negative=negative)
    else:
        f.set_color_checker()
    return f


def spectrum(values, log=False):
    v = np.asarray(values, dtype=float)
    if log:
        v = np.log10(np.maximum(v / v.max(), 1e-5))
    return {w: float(x) for w, x in zip(WL, v, strict=True)}


def softplus(z):
    return np.logaddexp(0, z)


def analytic(c, x):
    """Fotufilm's toe-to-shoulder curve (CharacteristicCurve.density), for a profile with no samples."""
    def part(g, toe, tw, sh, sw):
        t = tw * softplus((x - toe) / tw)
        s = sw * softplus((x - sh) / sw)
        return g * np.minimum(np.maximum(t - s, 0), sh - toe)

    y = c["dMin"] + part(c["gamma"], c["toe"], c["toeWidth"], c["shoulder"], c["shoulderWidth"])
    if c.get("secondary"):
        k = c["secondary"]
        y = y + part(k["gamma"], k["toe"], k["toeWidth"], k["shoulder"], k["shoulderWidth"])
    return y


def curve(c, shift, reversal=False):
    if c.get("sampled"):
        x = np.asarray(c["sampled"]["logExposure"], dtype=float)
        y = np.asarray(c["sampled"]["density"], dtype=float)
    else:
        x = np.arange(-4.5, 5.5001, 0.025)
        y = analytic(c, x)
    if reversal:  # the profile stores the developed density; the slide is dMin + dMax minus it
        y = y.min() + y.max() - y
    keep = (x >= -4.5) & (x <= 5.5)  # the flat tails beyond carry nothing
    return {float(a + shift): float(b) for a, b in zip(x[keep], y[keep], strict=True)}


def film_of(p):
    iso = int(next((int(t) for t in __import__("re").findall(r"\d+", p["name"]) if 6 <= int(t) <= 6400), 100))
    shift = math.log10(12.5 / iso)  # Fotufilm's log exposure is over mid-grey; this one is in lux-seconds
    mono, reversal = p["isMonochrome"], p["isReversal"]
    s = p["spectral"]
    layers = [0] if mono else [0, 1, 2]
    return FilmData(
        name=p["name"],
        manufacturer=p.get("subtitle", "").split(" · ")[0] or "Fotufilm",
        film_type="positive" if reversal else "negative",
        stage="camera",
        medium="photo",
        density_measure="bw" if mono else ("status_a" if reversal else "status_m"),
        iso=iso,
        log_sensitivity=[spectrum(s["layerSensitivity"][i], log=True) for i in layers],
        sensiometric_curve=[curve(p["curves"][i], shift, reversal) for i in layers],
        spectral_density=None if mono else [spectrum(s["imageDyeDensity"][i]) for i in layers],
        d_min_sd=spectrum(s["minimumDensity"]) if (not mono and s.get("minimumDensity")) else None,
    ), mono, reversal


reference = load(sfl.KODAK_5207)
print_colour = load(sfl.KODAK_2383, reference)
print_bw = load(sfl.KODAK_2302)
done = []
for i in ids:
    p = json.load(open(os.path.join(stocks, f"{i}.json"), encoding="utf-8"))
    try:
        data, mono, reversal = film_of(p)
        neg = load(data)
        prt = None if reversal else (print_bw if mono else print_colour)
        create_lut(neg, prt, lut_size=33, name=os.path.join(out, i), input_colorspace="sRGB",
                   output_gamut="Rec. 709", gamma_func="sRGB", reference_negative=reference)
    except Exception as e:  # noqa: BLE001 - report and go on with the next profile
        print("FAIL", i, repr(e), flush=True)
        continue
    done.append({"id": i, "file": f"{i}.cube", "name": p["name"], "subtitle": p.get("subtitle", ""),
                 "mono": mono, "reversal": reversal, "iso": data.iso, "print": prt.name if prt else None})
    print("ok", i, flush=True)
with open(os.path.join(out, "stocks.json"), "w", encoding="utf-8") as fh:
    json.dump(done, fh, indent=2)
print("DONE", len(done))
