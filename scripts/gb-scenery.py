"""Draw the battle screen's places in a Game Boy style: one 256 x 160 picture per place and time of day,
a few colours each, ordered dithering, pixel mountains and tufts, then 4x enlarged with no smoothing so
the pixels stay square when Herdr scales them.

usage: python3 scripts/gb-scenery.py mods/pokedex-encounter/gb
Writes <out>/<place>-<time>.png (1024 x 640), <out>/<place>-<time>-ground.png (its last TILE rows, which
repeat downward for stages taller than the picture) and <out>/pad-<place>.png. Needs Pillow.
The horizon sits at HORIZON of the height: scenery.js keeps it above the wild Pokemon's pad.
"""
import random
import sys
from pathlib import Path

from PIL import Image

W, H, SCALE = 256, 160, 4
HORIZON = 44  # 0.275 of the height
TILE = 40  # the ground keeps one tone over the last TILE rows, so they repeat seamlessly
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def hexc(s):
    return tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


# Each place: sky (top, bottom), far scenery (light, dark), ground (light, mid, dark), ink, pad colours.
PLACES = {
    "meadow": dict(sky=("#cfe6c2", "#e6f0c8"), far=("#aac28c", "#8aa874"), ground=("#d2e3a8", "#bcd394", "#9fbd7c"),
                   ink="#34503f", dash="#eef4d6", pad=("#e4eec4", "#b9d092", "#7f9f66")),
    "forest": dict(sky=("#c6dcb6", "#dbe8c0"), far=("#6f9468", "#4d7353"), ground=("#b8d090", "#9fbf7c", "#82a468"),
                   ink="#24402f", dash="#dceac0", pad=("#cfe0a8", "#9fbe7e", "#6a8e5a")),
    "lake": dict(sky=("#c4dce6", "#e2eee6"), far=("#9ab4c2", "#7c98aa"), ground=("#b4d2dc", "#98bccc", "#7ea6ba"),
                 ink="#2c4656", dash="#eaf4f4", pad=("#ece2bc", "#d2c49a", "#a8986e")),
    "cave": dict(sky=("#4a4258", "#5e5470"), far=("#6e6484", "#57506c"), ground=("#8a809c", "#766c8a", "#615874"),
                 ink="#2a2436", dash="#a89ebc", pad=("#b2a8c2", "#8e84a2", "#665e7a")),
    "volcano": dict(sky=("#d8a890", "#ecc8a6"), far=("#8a6458", "#6c4a42"), ground=("#b8907a", "#a07a66", "#86624f"),
                    ink="#3e2620", dash="#f0c49a", pad=("#d2ac90", "#b08a72", "#7e5c4c")),
    "haunted": dict(sky=("#b6aecc", "#d2c8de"), far=("#7e7498", "#625a7c"), ground=("#a89ebe", "#928aac", "#7c7496"),
                    ink="#2e2840", dash="#d8d0e6", pad=("#c4bcd6", "#a098ba", "#76708e")),
}
# Time of day: the sky's colours and a light over everything (colour, strength).
TIMES = {
    "day": dict(sky=None, light=None),
    "dawn": dict(sky=("#b8b4d8", "#f2d2b0"), light=("#f0b890", 0.12)),
    "dusk": dict(sky=("#8c78b0", "#f0a07c"), light=("#e08050", 0.2)),
    "night": dict(sky=("#1c2440", "#3a4670"), light=("#18204a", 0.45)),
}
INDOORS = {"cave"}


class Canvas:
    def __init__(self):
        self.px = [[(0, 0, 0)] * W for _ in range(H)]

    def put(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.px[y][x] = c

    def dither(self, x, y, a, b, t):
        """b over a at strength t (0..1), by the 4x4 Bayer matrix."""
        self.put(x, y, b if BAYER[y % 4][x % 4] < t * 16 else a)

    def image(self):
        im = Image.new("RGB", (W, H))
        im.putdata([c for row in self.px for c in row])
        return im.resize((W * SCALE, H * SCALE), Image.NEAREST)


def sky(cv, top, bottom, night, indoors, rnd):
    for y in range(HORIZON):
        t = y / HORIZON
        for x in range(W):
            cv.dither(x, y, top, bottom, t)
    if indoors:
        return
    if night:
        for _ in range(70):
            cv.put(rnd.randrange(W), rnd.randrange(HORIZON - 6), (240, 240, 220))
        disc(cv, 40, 12, 5, (236, 232, 204))
    else:
        disc(cv, 40, 13, 6, (250, 246, 218))
        for cx, cy, w in ((96, 10, 26), (178, 18, 20), (226, 8, 14)):
            cloud(cv, cx, cy, w, mix(top, (255, 255, 255), 0.7))


def disc(cv, cx, cy, r, c):
    for y in range(-r, r + 1):
        for x in range(-r, r + 1):
            if x * x + y * y <= r * r + r:
                cv.put(cx + x, cy + y, c)


def cloud(cv, cx, cy, w, c):
    for x in range(-w // 2, w // 2):
        cv.put(cx + x, cy + 2, c)
        if abs(x) < w // 2 - 2:
            cv.put(cx + x, cy + 1, c)
        if abs(x) < w // 3:
            cv.put(cx + x, cy, c)
        if abs(x) < w // 6:
            cv.put(cx + x, cy - 1, c)


def mountains(cv, base, light, dark, peaks, snow=None):
    """Pixel mountains standing on `base`, dithered dark on their right flank like the GB's."""
    for px, h, half in peaks:
        for x in range(px - half, px + half + 1):
            top = base - h + abs(x - px) * h // half
            for y in range(top, base):
                if x > px:
                    cv.dither(x, y, light, dark, 0.55)
                else:
                    cv.put(x, y, light)
            if snow and top < base - h + 4:
                for y in range(top, min(base, base - h + 4)):
                    cv.put(x, y, snow)


def treeline(cv, base, c, rnd, pines=False):
    x = 0
    while x < W:
        if pines:
            h = rnd.randint(7, 13)
            for dy in range(h):
                half = dy // 2
                for dx in range(-half, half + 1):
                    cv.put(x + dx, base - h + dy, c)
            x += rnd.randint(5, 8)
        else:
            r = rnd.randint(2, 4)
            disc(cv, x, base - r, r, c)
            x += rnd.randint(3, 6)
    for xx in range(W):
        cv.put(xx, base, c)


def ground(cv, p, rnd, glyph):
    light, mid, dark = (hexc(c) for c in p["ground"])
    ink, dash = hexc(p["ink"]), hexc(p["dash"])
    for y in range(HORIZON, H):
        t = (min(y, H - TILE) - HORIZON) / (H - HORIZON)
        for x in range(W):
            cv.dither(x, y, light if t < 0.5 else mid, mid if t < 0.5 else dark, (t * 2) % 1 * 0.6 if t < 0.5 else (t - 0.5) * 1.1)
    for xx in range(W):
        cv.put(xx, HORIZON, ink)
    # Light dashes in rows that spread out toward you, as on the GB field.
    y, gap = HORIZON + 4, 4
    while y < H - 2:
        x = rnd.randrange(-20, 0)
        while x < W:
            length = rnd.randint(8, 22) + (y - HORIZON) // 6
            for k in range(length):
                cv.put(x + k, y, dash)
            x += length + rnd.randint(10, 28)
        gap += 1
        y += gap
    # Tufts (or the place's own marks), more of them nearer.
    for _ in range(95):
        y = HORIZON + 4 + int((rnd.random() ** 0.7) * (H - HORIZON - 6))
        glyph(cv, rnd.randrange(W), y, ink, mid, (y - HORIZON) / (H - HORIZON))


def tuft(cv, x, y, ink, _mid, near):
    big = near > 0.45
    for dx, dy in ((0, 0), (-1, -1), (1, -1), (0, -1)) + (((-2, -2), (2, -2), (0, -2)) if big else ()):
        cv.put(x + dx, y + dy, ink)


def wave(cv, x, y, ink, _mid, near):
    for dx in range(-2 - int(near * 3), 3 + int(near * 3)):
        cv.put(x + dx, y - (1 if dx % 4 == 0 else 0), mix(ink, (255, 255, 255), 0.55))


def pebble(cv, x, y, ink, _mid, near):
    for dx in range(-1, 2 + int(near * 2)):
        cv.put(x + dx, y, ink)
    cv.put(x, y - 1, ink)


def ember(cv, x, y, ink, _mid, near):
    cv.put(x, y, (240, 150, 70) if near > 0.3 and (x + y) % 3 == 0 else ink)
    cv.put(x + 1, y, ink)


def cross(cv, x, y, ink, _mid, near):
    if near > 0.5 and (x * 7 + y) % 5 == 0:
        for dy in range(-3, 1):
            cv.put(x, y + dy, ink)
        cv.put(x - 1, y - 2, ink)
        cv.put(x + 1, y - 2, ink)
    else:
        tuft(cv, x, y, ink, _mid, near * 0.5)


def place_far(cv, name, p, rnd):
    light, dark = hexc(p["far"][0]), hexc(p["far"][1])
    ink = hexc(p["ink"])
    b = HORIZON
    if name == "meadow":
        mountains(cv, b - 3, light, dark, [(50, 14, 26), (130, 20, 34), (210, 15, 28)])
        treeline(cv, b - 1, mix(dark, ink, 0.25), rnd)
    elif name == "forest":
        mountains(cv, b - 6, light, dark, [(70, 12, 30), (190, 16, 34)])
        treeline(cv, b - 1, mix(dark, ink, 0.4), rnd, pines=True)
    elif name == "lake":
        mountains(cv, b - 2, light, dark, [(40, 22, 30), (110, 28, 36), (180, 20, 28), (240, 24, 30)], snow=(240, 244, 244))
    elif name == "cave":
        mountains(cv, b, light, dark, [(30, 16, 20), (90, 12, 18), (150, 18, 22), (215, 14, 20)])
        for x in range(W):
            depth = 6 + (3 if x % 23 < 4 else 0) + (10 - abs(x % 41 - 20) // 2 if x % 41 < 21 and x % 82 < 41 else 0)
            for y in range(depth):
                cv.put(x, y, ink)
        for cx in (60, 128, 200):
            for dy in range(6):
                for dx in range(-(dy // 2), dy // 2 + 1):
                    cv.put(cx + dx, b - 8 + dy, (150, 210, 240) if dx <= 0 else (110, 170, 220))
    elif name == "volcano":
        mountains(cv, b - 1, light, dark, [(70, 26, 34), (190, 18, 28)])
        for dy in range(5):
            cv.put(70, b - 26 + dy, (240, 140, 60))
            cv.put(71, b - 25 + dy * 2, (240, 120, 50))
        for k, (dx, dy) in enumerate(((0, 2), (3, 4), (1, 7), (5, 9))):
            disc(cv, 72 + dx, b - 30 - dy, 2, mix(dark, (120, 110, 110), 0.5))
    elif name == "haunted":
        mountains(cv, b - 2, light, dark, [(60, 12, 30), (180, 14, 34)])
        for tx in (34, 120, 214):
            for dy in range(12):
                cv.put(tx, b - 1 - dy, ink)
            for k in range(4):
                cv.put(tx - 1 - k, b - 8 - k, ink)
                cv.put(tx + 1 + k, b - 10 - k, ink)


GLYPH = {"meadow": tuft, "forest": tuft, "lake": wave, "cave": pebble, "volcano": ember, "haunted": cross}


def light_over(im, light):
    if not light:
        return im
    c, a = light
    overlay = Image.new("RGB", im.size, hexc(c))
    return Image.blend(im, overlay, a)


def scene(name, time):
    p, t = PLACES[name], TIMES[time]
    rnd = random.Random(f"{name}")
    cv = Canvas()
    top, bottom = (hexc(c) for c in (t["sky"] if t["sky"] and name not in INDOORS else p["sky"]))
    sky(cv, top, bottom, time == "night", name in INDOORS, random.Random(f"{name}-stars"))
    place_far(cv, name, p, rnd)
    ground(cv, p, rnd, GLYPH[name])
    return light_over(cv.image(), t["light"] if name not in INDOORS or time == "night" else None)


def pad(name):
    """A turf pad like the GB's: a flat oval, a lighter top, a dark rim, a few tufts."""
    top, side, rim = (hexc(c) for c in PLACES[name]["pad"])
    ink = hexc(PLACES[name]["ink"])
    w, h = 68, 12
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for y in range(h):
        for x in range(w):
            dx, dy = (x - w / 2 + 0.5) / (w / 2), (y - h / 2 + 0.5) / (h / 2)
            d = abs(dx) ** 4 + dy * dy
            if d > 1:
                continue
            if d > 0.78 and dy > 0:
                c = rim
            elif dy > 0.15:
                c = side
            else:
                c = top if (x + y) % 2 or d < 0.6 else side
            im.putpixel((x, y), c + (255,))
    for tx in (10, 24, 44, 58):
        for dx, dy in ((0, 0), (-1, -1), (1, -1)):
            im.putpixel((tx + dx, 7 + dy), ink + (255,))
    return im.resize((w * SCALE, h * SCALE), Image.NEAREST)


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for name in PLACES:
        pad(name).save(out / f"pad-{name}.png", optimize=True)
        for time in TIMES:
            im = scene(name, time)
            im.save(out / f"{name}-{time}.png", optimize=True)
            im.crop((0, (H - TILE) * SCALE, W * SCALE, H * SCALE)).save(out / f"{name}-{time}-ground.png", optimize=True)


if __name__ == "__main__":
    main(sys.argv[1])
