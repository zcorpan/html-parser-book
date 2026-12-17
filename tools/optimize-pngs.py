#!/usr/bin/env python3
"""Shrink PNGs the way squoosh.app does with "Reduce palette" and OxiPNG.

    brew install pngquant oxipng
    python3 tools/optimize-pngs.py [FILE...]

With no arguments, every PNG in _assets/img/ is done. Files are overwritten in
place (git has the originals), and only when the result is smaller.

pngquant is libimagequant, the quantizer squoosh uses. Instead of a fixed
palette size, it picks the fewest colors (up to 256) that reach the --quality
target, so line art ends up with a few colors and drawings with more. Line art
is quantized without dithering, anything else with Floyd-Steinberg. OxiPNG
then runs at level 2 (squoosh's "effort 2"), without interlacing.
"""

import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "_assets/img"

QUALITY = "65-90"
# Line art and flat colors: dithering only adds noise and bytes.
NO_DITHER = {
    "Platypus_sketch_by_Hmich176.png",
    "Platypus_sketch_by_Hmich176_upscaled.png",
    "book-cover-small.png",
    "card.png",
    "favicon.png",
    "sticker.png",
    "title_page.png",
    "sample-ruby-ja.png",
}


def run(*args):
    return subprocess.run(args, capture_output=True, text=True)


def optimize(path):
    before = path.stat().st_size
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / path.name
        dither = ["--nofs"] if path.name in NO_DITHER else ["--floyd=1"]
        result = run("pngquant", "--quality", QUALITY, "--speed", "1", "--strip", *dither,
                     "--force", "--output", str(out), str(path))
        if result.returncode == 99:
            # Can't reach the minimum quality with 256 colors; keep it lossless.
            note = "kept full color"
            out.write_bytes(path.read_bytes())
        elif result.returncode != 0:
            return f"{path.name}: pngquant failed: {result.stderr.strip()}"
        else:
            note = None
        result = run("oxipng", "--opt", "2", "--interlace", "0", "--strip", "safe", "--quiet", str(out))
        if result.returncode != 0:
            return f"{path.name}: oxipng failed: {result.stderr.strip()}"
        after = out.stat().st_size
        with Image.open(out) as im:
            colors = f"{len(im.getpalette()) // 3} colors" if im.mode == "P" else im.mode
        if after >= before:
            return f"{path.name}: {before:,} bytes, unchanged ({after:,} bytes, {note or colors})"
        path.write_bytes(out.read_bytes())
        return f"{path.name}: {before:,} -> {after:,} bytes ({note or colors})"


def main():
    for tool in ("pngquant", "oxipng"):
        if run("which", tool).returncode != 0:
            sys.exit(f"optimize-pngs: {tool} not found; brew install pngquant oxipng")
    files = [Path(arg).resolve() for arg in sys.argv[1:]] or sorted(IMG.glob("*.png"))
    for path in files:
        print(optimize(path))


if __name__ == "__main__":
    main()
