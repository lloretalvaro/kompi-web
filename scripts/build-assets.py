#!/usr/bin/env python3
"""Generate the web images in site/assets from the original brand files in brand/.

Run after replacing a brand file: python3 scripts/build-assets.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / "brand"
OUT = ROOT / "site" / "assets"
SITE = ROOT / "site"


def square(img: Image.Image, cx: int, cy: int, size: int) -> Image.Image:
    half = size // 2
    return img.crop((cx - half, cy - half, cx + half, cy + half))


def neon_mark() -> None:
    """The neon K sits on black; turn black into transparency so the glow works on any dark surface."""
    src = square(Image.open(BRAND / "KompiLogoNeon.png").convert("RGB"), 641, 610, 780)
    rgb = np.asarray(src).astype(np.float32)
    luma = rgb.max(axis=2)
    alpha = np.clip((luma - 6) / (255 - 6), 0, 1)
    colour = np.clip(rgb * 255 / np.maximum(luma, 1)[..., None], 0, 255)
    rgba = np.dstack([colour, alpha * 255]).astype(np.uint8)
    mark = Image.fromarray(rgba, "RGBA")
    for size in (128, 256):
        mark.resize((size, size), Image.LANCZOS).save(OUT / f"kompi-mark-{size}.webp", quality=88, method=6)


def header() -> None:
    src = Image.open(BRAND / "KompiHeader.png").convert("RGB")
    for width in (800, 1600):
        height = round(src.height * width / src.width)
        src.resize((width, height), Image.LANCZOS).save(OUT / f"kompi-header-{width}.webp", quality=80, method=6)
    # Social card: the header centred on a black 1200 × 630 canvas.
    card = Image.new("RGB", (1200, 630), (5, 7, 10))
    banner = src.resize((1200, round(src.height * 1200 / src.width)), Image.LANCZOS)
    card.paste(banner, (0, (630 - banner.height) // 2))
    card.save(OUT / "og.jpg", quality=85, optimize=True, progressive=True)


def flat_icons() -> None:
    """Favicons: the flat black K on an off-white tile, so it reads on light and dark tabs."""
    k = square(Image.open(BRAND / "KompiLogo.png").convert("RGB"), 660, 625, 700)
    for size, name, radius in ((32, "favicon-32.png", 7), (180, "apple-touch-icon.png", 0)):
        tile = k.resize((size, size), Image.LANCZOS).convert("RGBA")
        if radius:
            mask = Image.new("L", (size, size), 0)
            ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius, fill=255)
            tile.putalpha(mask)
        tile.save((SITE if name == "favicon-32.png" else OUT) / name, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    neon_mark()
    header()
    flat_icons()
