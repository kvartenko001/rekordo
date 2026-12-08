"""
Builds the "Made for" panorama for the landing page: five separately generated studio shots
glued into one long frame.

At every seam:
  1. exposure matching — walls and floor on both sides are brought to the same brightness,
     row by row, with a gentle ramp so the change can't be seen;
  2. the two shots overlap and cross-fade;
  3. one concrete column stands in front of the seam, closer to the camera than the walls,
     with its base on the floor, a contact shadow and a faint reflection on the polished floor.

Input : site/img/scenes/0N-*-wide.webp (each cropped to its own pillars) + column.webp
Output: site/img/scenes/panorama.webp and the centre of every scene (for the page script).

    python3 scripts/build_panorama.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

DIR = Path(__file__).resolve().parent.parent / "site" / "img" / "scenes"
SCENES = ["01-detailing", "02-car-wash", "03-tuning", "04-wrap", "05-mobile"]
H = 941
OVERLAP = 140        # px the neighbours cross-fade over (hidden mostly by the column)
RAMP = 650           # px over which a shot is gradually corrected towards its neighbour
EDGE = 220           # px at each edge used to measure brightness
GAIN_MIN, GAIN_MAX = 0.5, 2.0
COLUMN_W = 172       # column width in the panorama (foreground, so wider than the wall pillars)
COLUMN_BASE = 905    # y where the column stands on the floor (lower = closer to the camera)
EDGE_SOFT = 7        # px feather on the column sides
BASE_SOFT = 22       # px feather where the column meets the floor


def load(name):
    im = Image.open(DIR / f"{name}-wide.webp").convert("RGB")
    if im.height != H:
        im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def grey_mask(a):
    """True for neutral pixels; the lime equipment must not steer the exposure."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (g - np.minimum(r, b)) < 35


def row_profile(a):
    """Mean brightness per row of an edge strip, ignoring lime pixels, smoothed vertically."""
    lum = a.mean(axis=2)
    m = grey_mask(a)
    s = np.where(m, lum, np.nan)
    prof = np.nanmean(s, axis=1)
    prof = np.where(np.isnan(prof), np.nanmean(prof), prof)
    k = np.exp(-0.5 * (np.arange(-60, 61) / 22.0) ** 2)
    k /= k.sum()
    pad = np.pad(prof, 60, mode="edge")
    return np.convolve(pad, k, mode="same")[60:-60]


def apply_ramp(a, gain_rows, side):
    """Multiply the image by a gain that is full at one edge and fades to 1 over RAMP px."""
    w = a.shape[1]
    x = np.arange(w, dtype=np.float32)
    t = np.clip(1 - (x if side == "left" else (w - 1 - x)) / RAMP, 0, 1)
    t = t * t * (3 - 2 * t)                       # smoothstep
    g = 1 + (gain_rows[:, None] - 1) * t[None, :]
    return a * g[..., None]


def main():
    imgs = [load(n) for n in SCENES]

    # 1. exposure matching at every seam
    for i in range(len(imgs) - 1):
        left, right = imgs[i], imgs[i + 1]
        pl = row_profile(left[:, -EDGE:])
        pr = row_profile(right[:, :EDGE])
        target = (pl + pr) / 2
        gl = np.clip(target / np.maximum(pl, 1), GAIN_MIN, GAIN_MAX)
        gr = np.clip(target / np.maximum(pr, 1), GAIN_MIN, GAIN_MAX)
        imgs[i] = apply_ramp(left, gl, "right")
        imgs[i + 1] = apply_ramp(right, gr, "left")

    # 2. place side by side with a cross-fade
    total = sum(a.shape[1] for a in imgs) - OVERLAP * (len(imgs) - 1)
    pano = np.zeros((H, total, 3), np.float32)
    weight = np.zeros((H, total, 1), np.float32)
    x0, starts, seams = 0, [], []
    for i, a in enumerate(imgs):
        w = a.shape[1]
        alpha = np.ones(w, np.float32)
        if i > 0:
            alpha[:OVERLAP] = np.linspace(0, 1, OVERLAP)
        if i < len(imgs) - 1:
            alpha[-OVERLAP:] = np.minimum(alpha[-OVERLAP:], np.linspace(1, 0, OVERLAP))
        pano[:, x0:x0 + w] += a * alpha[None, :, None]
        weight[:, x0:x0 + w] += alpha[None, :, None]
        starts.append(x0)
        if i > 0:
            seams.append(x0 + OVERLAP // 2)
        x0 += w - OVERLAP
    pano /= np.maximum(weight, 1e-6)
    out = Image.fromarray(np.clip(pano, 0, 255).astype(np.uint8))

    # 3. a foreground column over every seam
    col_src = Image.open(DIR / "column.webp").convert("RGB")
    shaft = col_src.crop((0, 0, col_src.width, 690))           # the pillar body, without the floor
    shaft = shaft.resize((COLUMN_W, COLUMN_BASE), Image.LANCZOS)
    shade = np.asarray(shaft).astype(np.float32)
    xs = np.linspace(-1, 1, COLUMN_W)
    # a round column: light falls from the left, both edges turn away from it
    across = 1 - 0.10 * np.abs(xs) ** 2.5 - 0.20 * np.clip(xs, 0, 1) ** 1.6
    ys = np.linspace(0, 1, COLUMN_BASE)
    down = 0.92 - 0.16 * ys ** 2                                     # a little darker towards the floor
    down[-40:] *= np.linspace(1, 0.78, 40)                           # ambient occlusion at the base
    shade *= across[None, :, None] * down[:, None, None]
    shaft = Image.fromarray(np.clip(shade, 0, 255).astype(np.uint8))

    for sx in seams:
        left = sx - COLUMN_W // 2
        # contact shadow on the floor
        sh = Image.new("L", out.size, 0)
        ell = Image.new("L", (COLUMN_W * 2, 70), 0)
        from PIL import ImageDraw
        ImageDraw.Draw(ell).ellipse((0, 0, ell.width - 1, ell.height - 1), fill=150)
        ell = ell.filter(ImageFilter.GaussianBlur(16))
        sh.paste(ell, (sx - ell.width // 2, COLUMN_BASE - 40))
        out = Image.composite(Image.new("RGB", out.size, (8, 8, 9)), out, sh.point(lambda v: int(v * 0.75)))
        # faint reflection on the polished floor
        refl_h = H - COLUMN_BASE
        if refl_h > 0:
            refl = shaft.crop((0, COLUMN_BASE - refl_h, COLUMN_W, COLUMN_BASE)).transpose(Image.FLIP_TOP_BOTTOM)
            mask = Image.linear_gradient("L").resize((COLUMN_W, refl_h)).point(lambda v: int((255 - v) * 0.22))
            out.paste(refl, (left, COLUMN_BASE), mask)
        # the column itself, with soft dark edges so it sits in the light of the room
        # soft edges: the column fades in over a few pixels left, right and at its base,
        # and the strip of background along each edge is slightly blurred, like a lens would
        fx = np.clip(np.minimum(np.arange(COLUMN_W), COLUMN_W - 1 - np.arange(COLUMN_W)) / EDGE_SOFT, 0, 1)
        fy = np.clip((COLUMN_BASE - 1 - np.arange(COLUMN_BASE)) / BASE_SOFT, 0, 1)
        m = Image.fromarray((255 * (fx[None, :] * fy[:, None]) ** 0.8).astype(np.uint8))
        for ex in (left - 10, left + COLUMN_W - 10):
            box = (ex, 0, ex + 20, COLUMN_BASE)
            out.paste(out.crop(box).filter(ImageFilter.GaussianBlur(3)), box[:2])
        out.paste(shaft, (left, 0), m)
        edge = Image.new("L", out.size, 0)
        band = Image.new("L", (COLUMN_W + 60, COLUMN_BASE), 0)
        ImageDraw.Draw(band).rectangle((22, 0, COLUMN_W + 38, COLUMN_BASE), fill=110)
        band = band.filter(ImageFilter.GaussianBlur(14))
        hole = Image.new("L", (COLUMN_W, COLUMN_BASE), 0)
        band.paste(hole, (30, 0))
        edge.paste(band, (left - 30, 0))
        out = Image.composite(Image.new("RGB", out.size, (6, 6, 7)), out, edge.point(lambda v: int(v * 0.5)))

    out.save(DIR / "panorama.webp", "WEBP", quality=84, method=6)
    centres = [round((s + a.shape[1] / 2) / total, 4) for s, a in zip(starts, imgs)]
    meta = {"width": total, "height": H, "centres": centres, "seams": [round(s / total, 4) for s in seams]}
    (DIR / "panorama.json").write_text(json.dumps(meta))
    print(meta, (DIR / "panorama.webp").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
