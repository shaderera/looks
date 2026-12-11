# Generates one 33^3 display LUT (sRGB in, Rec. 709 + sRGB out) per camera stock of Spectral Film
# LUT: colour negatives printed on Kodak 2383, black-and-white negatives on Kodak 2302, slides alone.
#   python sfl-gen.py <out folder>
import json
import os
import sys

import spectral_film_lut as sfl
from spectral_film_lut.core.utils import create_lut
from spectral_film_lut.film_spectral import FilmSpectral

out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def load(data, negative=None):
    f = FilmSpectral(data)
    if negative is not None and f.stage == "print" and f.density_measure == "status_a":
        f.set_color_checker(negative=negative)
    else:
        f.set_color_checker()
    return f


seen, cameras = set(), []
for d in sfl.NEGATIVE_FILM + sfl.REVERSAL_FILM:
    if d.name in seen or "DEV" in d.name.upper():
        continue
    seen.add(d.name)
    cameras.append(d)

reference = load(sfl.KODAK_5207)
print_colour = load(sfl.KODAK_2383, reference)
print_bw = load(sfl.KODAK_2302)
done = []
for d in cameras:
    neg = load(d)
    bw = d.density_measure == "bw"
    prt = None if d.film_type == "positive" else (print_bw if bw else print_colour)
    slug = "".join(c if c.isalnum() else "-" for c in d.name.lower()).strip("-")
    while "--" in slug:
        slug = slug.replace("--", "-")
    try:
        create_lut(
            neg,
            prt,
            lut_size=33,
            name=os.path.join(out, slug),
            input_colorspace="sRGB",
            output_gamut="Rec. 709",
            gamma_func="sRGB",
            reference_negative=reference,
        )
    except Exception as e:  # noqa: BLE001 - report and go on with the next stock
        print("FAIL", d.name, repr(e), flush=True)
        continue
    done.append(
        {
            "file": f"{slug}.cube",
            "name": d.name,
            "maker": d.manufacturer,
            "type": d.film_type,
            "bw": bw,
            "medium": d.medium,
            "iso": d.iso,
            "year": d.year,
            "print": prt.name if prt is not None else None,
        }
    )
    print("ok", d.name, flush=True)
with open(os.path.join(out, "stocks.json"), "w", encoding="utf-8") as fh:
    json.dump(done, fh, indent=2)
print("DONE", len(done))
