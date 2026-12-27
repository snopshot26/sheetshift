"""Draw the SheetShift sign example with Pillow 11+ and no external assets."""

import csv
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets" / "sheetshift.gif"
PAPER, INK = "#f7f6f1", "#172826"
NORTH, SOUTH = "#53c1ae", "#ff8152"
SUBTLE, RULE, STOCK, RED = "#506863", "#c9d1c9", "#e4e8df", "#b94119"
W, H, SCALE = 1080, 598, 2
WIDTH, HEIGHT, GAP, ROW = 1210, 2430, 4, 400
ROWS = (HEIGHT + GAP) // (ROW + GAP)


@lru_cache(None)
def font(size, fixed):
    faces = (
        ["firacode/FiraCode-SemiBold.ttf", "dejavu/DejaVuSansMono-Bold.ttf"]
        if fixed
        else ["lato/Lato-Bold.ttf", "dejavu/DejaVuSans-Bold.ttf"]
    )
    for face in faces:
        try:
            return ImageFont.truetype(
                Path("/usr/share/fonts/truetype") / face, size * SCALE
            )
        except OSError:
            pass
    return ImageFont.load_default(size=size * SCALE)


def read_example():
    with (ROOT / "examples" / "signs.csv").open(encoding="utf-8-sig") as data:
        parts = {r["name"]: r for r in csv.DictReader(data)}
    north, south = parts["North"], parts["South"]
    if not (
        int(north["quantity"]) == int(south["quantity"]) == ROWS * 10 == 60
        and int(north["width"]) == 605
        and int(north["allowance"]) == 0
        and int(south["width"]) == 603
        and int(south["allowance"]) == 3
    ):
        raise ValueError("The animation expects the original 120-sign order")
    return int(north["width"]), int(south["width"])


def ramp(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def draw(north, south, motion):
    image = Image.new("RGB", (W * SCALE, H * SCALE), PAPER)
    pen = ImageDraw.Draw(image)

    def xy(*coords):
        return tuple(round(v * SCALE) for v in coords)

    def text(x, y, message, size, fill=INK, anchor="lm", mono=False):
        pen.text(xy(x, y), message, font=font(size, mono), fill=fill, anchor=anchor)

    def line(x, y, right, bottom, color=RULE, width=1):
        pen.line(xy(x, y, right, bottom), fill=color, width=width * SCALE)

    def box(x, y, width, height, fill, r=0):
        pen.rounded_rectangle(xy(x, y, x + width, y + height), r * SCALE, fill)

    def mix(a, b, t):
        return tuple(
            round(left + (right - left) * t)
            for left, right in zip(ImageColor.getrgb(a), ImageColor.getrgb(b))
        )

    total = north + GAP + south
    excess = total - WIDTH
    fits = excess <= 0

    # Header and order specifications.
    for i in range(3):
        box(40, 28 + i * 14, 18, 11, NORTH, 2)
        box(62, 28 + i * 14, 18, 11, SOUTH, 2)
    text(97, 45, "SheetShift", 38)
    text(1040, 46, "SnopShot", 22, SUBTLE, "rm", True)
    line(40, 90, 1040, 90)
    line(542, 118, 542, H - 38)
    text(40, 133, "01  /  TEST A ROW", 19, SUBTLE, mono=True)
    text(582, 133, "02  /  PACK THE SHEETS", 19, SUBTLE, mono=True)

    text(40, 186, "South width", 29)
    text(501, 184, f"{south} mm", 45, anchor="rm", mono=True)
    # Discrete slider showing the complete customer-approved adjustment range.
    line(56, 239, 484, 239, RULE, 3)
    for i in range(4):
        x = 56 + 428 * i / 3
        active = 603 - i == south
        radius = 12 if active else 5
        box(
            x - radius,
            239 - radius,
            2 * radius,
            2 * radius,
            INK if active else SUBTLE,
            radius,
        )
        if active:
            box(x - 7, 232, 14, 14, SOUTH, 7)
        text(x, 274, str(603 - i), 19, INK if active else SUBTLE, "mm", True)

    # This row is schematic. The equation gives the exact constraint.
    for x, name, width, color in [
        (40, "North", north, NORTH),
        (275, "South", south, SOUTH),
    ]:
        box(x, 312, 226, 88, color, 8)
        text(x + 113, 338, f"60 × {name}", 24, anchor="mm")
        text(x + 113, 372, f"{width} × {ROW} mm", 20, anchor="mm", mono=True)
    text(
        270, 438, f"{north} + {GAP} + {south} = {total} mm", 25, anchor="mm", mono=True
    )
    text(270, 475, "1210 mm usable width  ·  4 mm gap", 21, SUBTLE, "mm")
    box(40, 509, 461, 54, INK if fits else "#ffe4d6", 10)
    message = (
        "Exact fit. Both signs share a row."
        if fits
        else f"{excess} mm too wide for one row"
    )
    text(270, 535, message, 24, PAPER if fits else RED, "mm")

    # Each of the five bottom sheets contributes two columns of six signs.
    # Move those columns into the empty halves of the first ten sheets.
    progress = [(motion - i * 0.075) / 0.70 for i in range(5)]
    sheets = 15 - sum(p >= 1 for p in progress)
    text(582, 184, f"{sheets} sheets", 43)
    if sheets < 15:
        box(864, 159, 174, 52, INK, 26)
        text(951, 184, f"{15-sheets} saved", 23, PAPER, "mm")
    else:
        text(1040, 186, "120 signs", 23, SUBTLE, "rm")
    text(582, 231, "1210 × 2430 mm  ·  6 rows per sheet", 21, SUBTLE)

    def column(x, y, color):
        for row in range(ROWS):
            box(x, y + row * 14, 20, 12, color, 1)

    for i, p in enumerate(progress):
        x = 582 + i * 103
        for y in (263, 369):
            box(x, y, 46, 88, STOCK, 3)
            column(x + 2, y + 2, NORTH)
        bottom = 475
        if p < 1:
            box(x, bottom, 46, 88, mix(STOCK, PAPER, ramp(p)), 3)
        # Clear the right lane before the second column slides into it.
        top = ramp(p / 0.70)
        slide = ramp((p - 0.33) / 0.22)
        middle = ramp((p - 0.55) / 0.45)
        column(x + 24, bottom + 2 + (263 - bottom) * top, SOUTH)
        column(x + 2 + 22 * slide, bottom + 2 + (369 - bottom) * middle, SOUTH)

    if sheets == 10:
        text(582, 503, "2 mm narrower", 28)
        text(582, 543, "One-third fewer sheets.", 24, SUBTLE)
    return image.resize((W, H), Image.Resampling.LANCZOS)


def frames():
    north, south = read_example()
    yield draw(north, south, 0), 1900
    yield draw(north, south - 1, 0), 1600
    yield draw(north, south - 2, 0), 500
    for step in range(1, 37):
        yield draw(north, south - 2, step / 36), 60 if step < 36 else 2700


def main():
    pictures, delays = [], []
    palette = None
    for image, delay in frames():
        if palette is None:
            palette = image.quantize(colors=96)
        pictures.append(image.quantize(palette=palette, dither=Image.Dither.NONE))
        delays.append(delay)
    DEST.parent.mkdir(exist_ok=True)
    pictures[0].save(
        DEST,
        save_all=True,
        append_images=pictures[1:],
        duration=delays,
        loop=0,
        disposal=1,
        optimize=True,
    )
    print(f"{len(pictures)} frames, {DEST.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
