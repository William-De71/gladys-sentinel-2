# A synthetic "seen from space" picture for the generated widget
# illustrations: fields, hedges, a road and a hamlet drawn at random with a
# fixed seed. It is NOT a Sentinel-2 image (no satellite data is used, so no
# licence applies); the illustrations say "generated illustration".
#   python3 -I docs/illustrations/sample.py docs/illustrations/sample.jpg
import random
import sys

from PIL import Image, ImageDraw, ImageFilter

random.seed(20261203)
W, H = 800, 450
image = Image.new("RGB", (W, H), (96, 118, 70))
draw = ImageDraw.Draw(image)

FIELDS = [
    (88, 128, 58), (112, 140, 66), (70, 104, 50), (150, 150, 92),
    (176, 160, 112), (132, 120, 84), (98, 136, 62), (160, 146, 98), (84, 116, 60),
]
x = -20
while x < W:
    width = random.randint(70, 170)
    y = -20
    while y < H:
        height = random.randint(60, 150)
        skew = random.randint(-18, 18)
        color = tuple(max(0, min(255, c + random.randint(-10, 10))) for c in random.choice(FIELDS))
        draw.polygon(
            [(x + skew, y), (x + width + skew, y + 6), (x + width - skew, y + height), (x - skew, y + height - 4)],
            fill=color,
            outline=(52, 78, 40),
        )
        # Furrows on the ploughed fields.
        if color[0] > 140:
            for k in range(0, height, 6):
                draw.line([(x - skew, y + k), (x + width - skew, y + k + 3)], fill=tuple(c - 12 for c in color))
        y += height
    x += width

# Hedges and a small wood.
for _ in range(70):
    cx, cy = random.randint(0, W), random.randint(0, H)
    r = random.randint(2, 6)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(40, 70, 36))
for _ in range(500):
    cx, cy = random.randint(560, 790), random.randint(10, 160)
    r = random.randint(3, 8)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(34, 62, 32))

# A road and a hamlet in the middle (the zone).
draw.line([(0, 300), (260, 250), (420, 236), (800, 180)], fill=(196, 190, 178), width=6)
draw.line([(400, 240), (380, 450)], fill=(190, 184, 172), width=4)
for hx, hy in [(372, 214), (402, 206), (430, 218), (386, 258), (420, 262), (446, 246)]:
    draw.rectangle([hx, hy, hx + 14, hy + 10], fill=(170, 92, 72))
    draw.line([(hx, hy + 5), (hx + 14, hy + 5)], fill=(140, 72, 58))
# A pond.
draw.ellipse([180, 360, 230, 392], fill=(52, 84, 110))

image = image.filter(ImageFilter.GaussianBlur(1.1))
image.save(sys.argv[1], quality=82)
