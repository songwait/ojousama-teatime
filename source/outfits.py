#!/usr/bin/env python3
"""Seasonal outfits: the image model redraws a frame in another season's clothes, and only the clothes
are kept. The picture that comes back is aligned to the frame on the parts that must not move (the head
and the hands with the cup or the bowl), then put together by hand: inside the kept region every pixel
is the frame's own, so the backdrop's motion, which finds the head, the hair, the tassels, the cup and
the eyes by their pixel positions, works on the new clothes unchanged.

The kept region is everything above the neck (face, hair, flower, tuft, tassels, the whale hood and its
fin), the long hair hanging beside and over the body, the hands and what they hold, and 大肥鱼's whale
tail. Below the neck, where the frame is opaque and not kept, the new picture's pixels and alpha are
used, and up to GROW pixels beyond the frame's outline so a fuller coat may show; elsewhere the result
is transparent. Seams inside the body are softened by one pixel; the outline is not.

usage:
  outfits.py base  <who> <out.png>                            the frame enlarged on the canvas to edit
  outfits.py masks <who> <out.png>                            the kept region over the frame, to check
  outfits.py fit   <who> <season> <generated.png> [<compare.png>]
                                                              align and composite into frames/seasons/

<who> is ojou or feiyu. Prompts are prompts/outfit_<who>_<season>.txt; their first sentence gives the
aspect ratio, which is all the subscription key obeys.
"""
import colorsys
import math
import os
import sys
from collections import deque

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat

SRC = os.path.dirname(os.path.abspath(__file__))
OUT = f"{SRC}/frames/seasons"
GROW = 10                                         # how far beyond the frame's outline new clothes may show
HELD_REACH = 24                                   # how far from the hands their own alignment eases out

# 大小姐: the frame gen_backdrop.py draws, 284 by 420 (its constants, copied: that file is not imported).
NECK = 156                                        # the head is above this row
CHIN = (126, 166, 152)                            # under the chin (x from, x to) the collar starts at this row
RIBBON = (196, 162)                               # right of this column the ribbon's tips reach this row
NOT_HAIR = [(112, 178, 172, 216), (128, 156, 166, 184), (95, 208, 195, 230)]
HAIR_HUE, HAIR_OPEN = 22, 1                       # her hair's highest hue; how thin a bridge to break
HAIR_LOOSE = [(0, NECK, 91, 300), (197, NECK, 283, 330)]   # beside her body: only hair is that colour
# Her hands and the teacup, traced on the frame.
OJOU_PROPS = [
    [(121, 187), (127, 186), (134, 185), (141, 184), (148, 185), (155, 186), (162, 187), (158, 193),
     (154, 201), (149, 206),
     (148, 210), (134, 210), (132, 206), (126, 200), (122, 192)],                       # the cup
    [(117, 193), (121, 190), (124, 193), (128, 198), (131, 204), (132, 208), (130, 214), (128, 220),
     (121, 222), (116, 218), (114, 210), (114, 201)],                                    # her right hand
    [(151, 195), (155, 192), (160, 193), (165, 195), (169, 199), (171, 205), (171, 212), (168, 220),
     (162, 222), (156, 217), (153, 211), (149, 206), (148, 201)],                        # her left hand
]

# 大肥鱼: three frames of 145 by 205 (standing, squashed, in the air), each traced on its own: the row the
# head ends at, the kept hair (and tail) left of a line and right of another, given as (row, column)
# points, and where her hands and the bowl moved to from the first frame.
FEIYU_W = 145
FEIYU_PROPS = [
    [(94, 81), (99, 74), (110, 72), (122, 74), (126, 80), (124, 87), (119, 93), (112, 97), (104, 96),
     (98, 90), (95, 85)],                                                                 # the bowl
    [(92, 86), (99, 87), (102, 91), (101, 96), (97, 100), (92, 102), (88, 99), (89, 92)],  # her right hand
    [(103, 92), (115, 92), (114, 97), (111, 101), (108, 102), (104, 102), (102, 98)],     # her left hand
]
FEIYU_FRAMES = [
    dict(neck=83, props=(0, 0),
         left=[(83, 62), (90, 61), (100, 60), (110, 59), (115, 57), (120, 52), (125, 50), (130, 47),
               (135, 45), (140, 42), (145, 38), (150, 35), (155, 34), (160, 36), (165, 40), (170, 48),
               (173, 52), (205, 52)],
         right=[(83, 127), (95, 124), (100, 117), (105, 116), (110, 115), (113, 112), (115, 109),
                (120, 106), (125, 111), (130, 112), (135, 113), (140, 116), (142, 145)]),
    dict(neck=95, props=(4, 12),
         left=[(95, 63), (105, 65), (110, 64), (115, 63), (120, 62), (125, 62), (130, 59), (135, 55),
               (140, 52), (145, 48), (150, 42), (155, 37), (160, 35), (165, 35), (170, 38), (175, 45),
               (180, 48), (205, 48)],
         right=[(95, 131), (105, 128), (112, 124), (118, 121), (122, 119), (124, 115), (127, 111),
                (130, 111), (135, 117), (140, 118), (145, 119), (150, 121), (153, 145)]),
    dict(neck=91, props=(7, 8),
         left=[(91, 64), (96, 66), (105, 67), (115, 68), (120, 64), (125, 60), (130, 56), (134, 50),
               (138, 40), (145, 32), (150, 32), (155, 33), (160, 35), (165, 40), (170, 46), (205, 46)],
         right=[(91, 135), (100, 128), (105, 124), (110, 122), (120, 122), (124, 120), (127, 118),
                (130, 120), (135, 121), (140, 122), (145, 123), (148, 145)]),
]

WHO = {
    # path, crop, the editing canvas, how much the frame is enlarged on it, the frames along the strip
    "ojou": dict(path="frames/hd_ojou_strip.png", crop=(0, 0, 284, 420), canvas=(1024, 1536), scale=3.4,
                 cells=[(0, 284)], out="ojou_{}.png"),
    "feiyu": dict(path="frames/feiyu3.png", crop=None, canvas=(1774, 887), scale=3.9,
                  cells=[(i * FEIYU_W, (i + 1) * FEIYU_W) for i in range(3)], out="feiyu3_{}.png"),
}


def frame(who):
    w = WHO[who]
    im = Image.open(f"{SRC}/{w['path']}").convert("RGBA")
    return im.crop(w["crop"]) if w["crop"] else im


def offset(who):
    """Where the frame sits on the editing canvas, in canvas pixels."""
    w, im = WHO[who], frame(who)
    return ((w["canvas"][0] - im.width * w["scale"]) / 2, (w["canvas"][1] - im.height * w["scale"]) / 2)


def base(who):
    """The frame enlarged on a transparent canvas of the editing aspect."""
    w, im = WHO[who], frame(who)
    big = im.resize((round(im.width * w["scale"]), round(im.height * w["scale"])), Image.LANCZOS)
    canvas = Image.new("RGBA", w["canvas"], (0, 0, 0, 0))
    ox, oy = offset(who)
    canvas.alpha_composite(big, (round(ox), round(oy)))
    return canvas


# Masks are 'L' images, 255 inside.

def mask_or(*ms):
    out = ms[0]
    for m in ms[1:]:
        out = ImageChops.lighter(out, m)
    return out


def mask_and(a, b):
    return ImageChops.darker(a, b)


def mask_not(m):
    return ImageChops.invert(m)


def grow(m, px=1):
    for _ in range(px):
        m = m.filter(ImageFilter.MaxFilter(3))
    return m


def shrink(m, px=1):
    for _ in range(px):
        m = m.filter(ImageFilter.MinFilter(3))
    return m


def count(m):
    return m.histogram()[255]


def opaque(im, at_least=1):
    return im.getchannel("A").point(lambda a: 255 if a >= at_least else 0)


def is_hair(rgb, x, y):
    """Her copper hair, on the frame's own pixels: gen_backdrop.py's test with the hue narrowed, since
    the gold trim, the vines and the maple leaves on her dress reach into its upper half."""
    h, sat, val = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    return 8 <= h * 360 <= HAIR_HUE and sat >= .42 and .35 <= val <= .98 and not any(
        x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in NOT_HAIR)


def is_pale(p):
    """A light, nearly grey pixel: lace, fur or a highlight's edge, not hair or an outline."""
    h, sat, val = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
    return p[3] >= 200 and val > .7 and sat < .32


def is_outline(p):
    """A dark or strongly coloured pixel, as her hair's outline is; the lace's edges are greyer."""
    h, sat, val = colorsys.rgb_to_hsv(*(c / 255 for c in p[:3]))
    return p[3] >= 200 and (sat >= .38 or val <= .4)


def flood(m, seeds):
    """The parts of a mask joined (8 ways) to the seeds."""
    W, H = m.size
    src, out = m.load(), mask_and(m, seeds)
    dst = out.load()
    todo = deque((x, y) for y in range(H) for x in range(W) if dst[x, y])
    while todo:
        x, y = todo.popleft()
        for q in ((x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)):
            if 0 <= q[0] < W and 0 <= q[1] < H and src[q] and not dst[q]:
                dst[q] = 255
                todo.append(q)
    return out


def box(size, *rects):
    m = Image.new("L", size, 0)
    for r in rects:
        ImageDraw.Draw(m).rectangle(r, fill=255)
    return m


def ojou_masks(im):
    """大小姐's kept region, her head, and her hands with the cup."""
    W, H = im.size
    head = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(head)
    d.rectangle([0, 0, W - 1, NECK - 1], fill=255)
    d.rectangle([CHIN[0], CHIN[2], CHIN[1] - 1, NECK - 1], fill=0)
    d.rectangle([RIBBON[0], NECK, W - 1, RIBBON[1] - 1], fill=255)
    # The hands with their outlines; the cup only to its rim, since the old bow hangs behind it.
    props = Image.new("L", im.size, 0)
    for poly in OJOU_PROPS[1:]:
        ImageDraw.Draw(props).polygon(poly, fill=255)
    props = grow(props)
    ImageDraw.Draw(props).polygon(OJOU_PROPS[0], fill=255)
    # Her hair: hair-coloured pixels, opened so thin trim does not bridge to it, joined to the hair on
    # her head, then closed over highlights and outlines.
    px = im.load()
    colour = Image.new("L", im.size, 0)
    colour.putdata([255 if p[3] >= 128 and is_hair(p[:3], i % W, i // W) else 0 for i, p in enumerate(im.getdata())])
    opened = grow(shrink(colour, HAIR_OPEN), HAIR_OPEN)
    hair = flood(opened, box(im.size, (0, 0, W - 1, NECK - 9)))
    hair = flood(opened, grow(hair, 2))           # locks an outline crosses, a gap of a pixel or two
    # Thin loose strands beside her body, where nothing else is that colour, are hair too.
    hair = flood(mask_and(colour, mask_or(hair, box(im.size, *HAIR_LOOSE))), hair)
    # Closed over highlights and outlines, and one pixel out onto its outline; never onto the lace.
    pale, edge = Image.new("L", im.size, 0), Image.new("L", im.size, 0)
    pale.putdata([255 if is_pale(p) else 0 for p in im.getdata()])
    edge.putdata([255 if is_outline(p) else 0 for p in im.getdata()])
    closed = shrink(grow(hair, 2), 2)
    hair = mask_or(hair, mask_and(closed, mask_or(shrink(closed), mask_not(pale))))
    hair = mask_or(hair, mask_and(grow(hair), edge))
    fringe = im.getchannel("A").point(lambda a: 255 if 0 < a < 200 else 0)
    hair = mask_or(hair, mask_and(grow(hair, 3), fringe))     # its soft edge against the background
    keep = mask_and(mask_or(head, hair, props), mask_or(head, opaque(im)))
    return keep, head, props


def polyline_side(points, side, width, height):
    """The polygon between a dividing line, given as (row, column) points, and the left or right edge."""
    edge = 0 if side == "left" else width
    return [(edge, points[0][0])] + [(c, r) for r, c in points] + [(edge, points[-1][0])] if points else []


def feiyu_masks(im):
    W, H = im.size
    keep, held, head = (Image.new("L", im.size, 0) for _ in range(3))
    for i, f in enumerate(FEIYU_FRAMES):
        x0 = i * FEIYU_W
        cell = Image.new("L", (FEIYU_W, H), 0)
        d = ImageDraw.Draw(cell)
        d.rectangle([0, 0, FEIYU_W - 1, f["neck"] - 1], fill=255)
        top = cell.copy()
        for side in ("left", "right"):
            d.polygon(polyline_side(f[side], side, FEIYU_W, H), fill=255)
        props = Image.new("L", (FEIYU_W, H), 0)
        dx, dy = f["props"]
        for poly in FEIYU_PROPS:
            ImageDraw.Draw(props).polygon([(x + dx, y + dy) for x, y in poly], fill=255)
        cell = mask_or(cell, props)
        keep.paste(cell, (x0, 0))
        held.paste(props, (x0, 0))
        head.paste(top, (x0, 0))
    return mask_and(keep, mask_or(head, opaque(im))), head, held


def masks(who, im):
    """The kept region, the head, and the hands with what they hold."""
    return ojou_masks(im) if who == "ojou" else feiyu_masks(im)


def flat(im, grey=(128, 128, 128)):
    bg = Image.new("RGBA", im.size, grey + (255,))
    bg.alpha_composite(im)
    return bg.convert("RGB")


# Where the model drew a frame point p is an affine q = z p + t: (z, (tx, ty)), in frame pixels.

def affine(z, d, c):
    """The model drew the frame's point p at c + z (p - c) + d."""
    return z, (c[0] * (1 - z) + d[0], c[1] * (1 - z) + d[1])


def source(A, k, p, ox, oy, s):
    """Where in the model's picture (k pixels to a frame pixel) the frame's point p lies."""
    z, (tx, ty) = A
    return k * (z * p[0] + tx + ox / s), k * (z * p[1] + ty + oy / s)


def warp(src, k, A, cell_x0, size, ox, oy, s, resample):
    """The model's picture `src` (k pixels to a frame pixel, on the canvas) in one cell of the frame,
    k output pixels to a frame pixel."""
    z, (tx, ty) = A
    return src.transform(size, Image.AFFINE, (z, 0, k * (z * cell_x0 + tx + ox / s), 0, z, k * (ty + oy / s)),
                         resample=resample)


def warp_blend(src, k, A, B, weight, cell_x0, size, ox, oy, s, step=4):
    """As warp, but each point taken where A and B put it, mixed toward B by weight(p): the model's
    hands laid on the frame's hands while its head lies on the frame's head."""
    def at(X, Y):
        p = (cell_x0 + X / k, Y / k)
        w = weight(p)
        a, b = source(A, k, p, ox, oy, s), source(B, k, p, ox, oy, s)
        return a[0] + w * (b[0] - a[0]), a[1] + w * (b[1] - a[1])
    mesh = []
    for Y in range(0, size[1], step):
        for X in range(0, size[0], step):
            X1, Y1 = min(X + step, size[0]), min(Y + step, size[1])
            mesh.append(((X, Y, X1, Y1), (*at(X, Y), *at(X, Y1), *at(X1, Y1), *at(X1, Y))))
    return src.transform(size, Image.MESH, mesh, resample=Image.BICUBIC)


def near_box(box, reach):
    """A weight: 1 inside a box, easing to 0 `reach` pixels away from it."""
    x0, y0, x1, y1 = box

    def weight(p):
        d = math.hypot(max(x0 - p[0], 0, p[0] - x1), max(y0 - p[1], 0, p[1] - y1))
        u = max(0., 1 - d / reach)
        return u * u * (3 - 2 * u)
    return weight


def at_scale(gen, who, k):
    w = WHO[who]
    cw, ch = w["canvas"]
    return gen.resize((round(cw * k / w["scale"]), round(ch * k / w["scale"])), Image.LANCZOS)


def centroid(m):
    xs = ys = n = 0
    data = m.load()
    for y in range(m.height):
        for x in range(m.width):
            if data[x, y]:
                xs += x
                ys += y
                n += 1
    return (xs / n + .5, ys / n + .5)


def align(gen1, who, orig, region, cell, around=None):
    """The affine that best lays the model's picture over the frame on `region` in one cell, and the
    mean difference there. Searched over scales .94-1.06 and shifts of 16 pixels, or near `around`."""
    x0, x1 = cell
    w = WHO[who]
    ox, oy = offset(who)
    crop = orig.crop((x0, 0, x1, orig.height))
    target = flat(crop)
    m = mask_and(region.crop((x0, 0, x1, orig.height)), grow(opaque(crop), 3))
    c = centroid(m)
    c = (c[0] + x0, c[1])
    size = (x1 - x0, orig.height)
    if around is None:
        z0, d0, zs, ds = 1, (0, 0), range(-3, 4), range(-8, 9)
    else:
        z0, (tx, ty) = around
        d0 = (tx - (1 - z0) * c[0], ty - (1 - z0) * c[1])
        zs, ds = range(-3, 4), range(-4, 5)

    def cost(z, d):
        out = flat(warp(gen1, 1, affine(z, d, c), x0, size, ox, oy, w["scale"], Image.BILINEAR))
        return sum(ImageStat.Stat(ImageChops.difference(out, target), m).mean) / 3

    best = min((cost(z0 + .02 * i, (d0[0] + 2 * a, d0[1] + 2 * b)), z0 + .02 * i, (d0[0] + 2 * a, d0[1] + 2 * b))
               for i in zs for a in ds for b in ds)
    for step_z, step_d, reach in ((.005, .5, 2), (.0025, .25, 1)):
        _, zb, (dxb, dyb) = best
        n = int(reach / step_d)
        best = min([best] + [(cost(zb + i * step_z, (dxb + a * step_d, dyb + b * step_d)), zb + i * step_z,
                              (dxb + a * step_d, dyb + b * step_d))
                             for i in (-2, -1, 0, 1, 2) for a in range(-n, n + 1) for b in range(-n, n + 1)])
    return affine(best[1], best[2], c), best[0]


def regions(orig, keep, head):
    """Where the new clothes go: below the neck, not kept, opaque in the frame or within GROW pixels of
    its clothes and nearer to them than to anything kept."""
    seen = opaque(orig)
    below = mask_not(head)
    clothes = mask_and(mask_and(seen, below), mask_not(keep))
    kept = mask_and(seen, keep)
    taken = mask_or(clothes, kept)
    grown = clothes
    for _ in range(GROW):
        c2 = mask_and(grow(grown), mask_not(taken))
        k2 = mask_and(grow(kept), mask_not(taken))
        c2 = mask_and(c2, mask_not(k2))
        grown = mask_or(grown, c2)
        kept = mask_or(kept, k2)
        taken = mask_or(taken, mask_or(c2, k2))
    return clothes, mask_and(mask_and(grown, below), mask_not(keep))


def composite(orig, new, keep, area):
    """The frame inside `keep`, the new picture inside `area`, transparent elsewhere; each new pixel
    beside a kept one, both opaque, is blended half way to the kept neighbours."""
    W, H = orig.size
    out = Image.new("RGBA", orig.size, (0, 0, 0, 0))
    out.paste(new, (0, 0), area)
    out.paste(orig, (0, 0), keep)
    o, n, k, a, r = orig.load(), new.load(), keep.load(), area.load(), out.load()
    for y in range(H):
        for x in range(W):
            if not a[x, y] or n[x, y][3] < 200:
                continue
            near = [o[q] for q in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                    if 0 <= q[0] < W and 0 <= q[1] < H and k[q] and o[q][3] >= 200]
            if near:
                p = n[x, y]
                r[x, y] = tuple(round((p[i] + sum(q[i] for q in near) / len(near)) / 2) for i in range(3)) + (p[3],)
    return out


def spread(orig, out):
    """How many pixels the outline grew by, at most."""
    was, now = opaque(orig, 32), opaque(out, 32)
    for px in range(GROW + 2):
        if count(mask_and(now, mask_not(was))) == 0:
            return px
        was = grow(was)
    return None


def main_colours(im, area, n=6):
    """The new clothes' main colours and their shares."""
    sample = Image.new("RGB", im.size, (0, 0, 0))
    sample.paste(im.convert("RGB"), (0, 0), mask_and(area, opaque(im, 200)))
    total = count(mask_and(area, opaque(im, 200)))
    q = sample.quantize(n + 1, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    hist = q.histogram()
    out = []
    for i, c in enumerate(hist[:n + 1]):
        rgb = tuple(pal[i * 3:i * 3 + 3])
        if c and rgb != (0, 0, 0):
            out.append((c, "#%02x%02x%02x" % rgb))
    out.sort(reverse=True)
    return [(h, f"{c / total:.0%}") for c, h in out if total][:n]


def unchanged(orig, new, area):
    """The share of the clothes area where the new picture kept the old clothes' colour: old clothes left
    over show up here."""
    seen = mask_and(area, mask_and(opaque(orig, 200), opaque(new, 200)))
    diff = ImageChops.difference(orig.convert("RGB"), new.convert("RGB")).convert("L").point(lambda v: 255 if v < 14 else 0)
    total = count(seen)
    return count(mask_and(diff, seen)) / total if total else 0


def compare(orig, out, aligned, path, zoom=2):
    """The frame, the result and the model's aligned picture side by side, enlarged."""
    tiles = [flat(t, (96, 140, 124)) for t in (orig, out, aligned)]
    W, H = orig.size
    sheet = Image.new("RGB", (W * 3 * zoom + 2 * 8, H * zoom), (255, 255, 255))
    for i, t in enumerate(tiles):
        sheet.paste(t.resize((W * zoom, H * zoom), Image.NEAREST), (i * (W * zoom + 8), 0))
    sheet.save(path)


def fit(who, season, generated, compare_path=None):
    w = WHO[who]
    orig = frame(who)
    keep, head, props = masks(who, orig)
    gen = Image.open(generated).convert("RGBA")
    print(f"{who} {season}: model picture {gen.size[0]}x{gen.size[1]}, canvas {w['canvas'][0]}x{w['canvas'][1]}")
    gen = gen.resize(w["canvas"], Image.LANCZOS) if gen.size != w["canvas"] else gen
    gen1, gen2 = at_scale(gen, who, 1), at_scale(gen, who, 2)
    ox, oy = offset(who)
    aligned = Image.new("RGBA", orig.size, (0, 0, 0, 0))
    for cell in w["cells"]:
        x0, x1 = cell
        A, err = align(gen1, who, orig, mask_or(head, props), cell)
        B, err_held = align(gen1, who, orig, props, cell, around=A)
        held = props.crop((x0, 0, x1, orig.height)).getbbox()
        held = (held[0] + x0, held[1], held[2] + x0, held[3])
        mid = ((held[0] + held[2]) / 2, (held[1] + held[3]) / 2)
        drift = [b - a for a, b in zip(source(A, 1, mid, 0, 0, 1), source(B, 1, mid, 0, 0, 1))]
        size2 = ((x1 - x0) * 2, orig.height * 2)
        part = warp_blend(gen2, 2, A, B, near_box(held, HELD_REACH), x0, size2, ox, oy, w["scale"]).reduce(2)
        aligned.paste(part, (x0, 0))
        print(f"  frame x {x0}..{x1}: scale {A[0]:.4f} shift {A[1][0]:+.2f},{A[1][1]:+.2f}, mean difference on "
              f"head and hands {err:.1f}; the hands {B[0] / A[0]:.3f} as large and {drift[0]:+.1f},{drift[1]:+.1f} "
              f"px off, laid on the frame's (difference {err_held:.1f})")
    clothes, area = regions(orig, keep, head)
    out = composite(orig, aligned, keep, area)
    same = ImageChops.difference(out, orig)
    same_ok = ImageStat.Stat(same, keep).extrema
    identical = all(hi == 0 for _, hi in same_ok)
    os.makedirs(OUT, exist_ok=True)
    path = f"{OUT}/{w['out'].format(season)}"
    out.save(path)
    print(f"  wrote {os.path.relpath(path, SRC)} {out.size[0]}x{out.size[1]}")
    print(f"  kept region identical to the frame: {identical}")
    print(f"  outline grew by at most {spread(orig, out)} px")
    print(f"  new pixels within 14 of the old colour on {unchanged(orig, aligned, clothes):.0%} of the old clothes "
          "(old clothes left over, or only a like colour)")
    print("  main colours of the new clothes:", ", ".join(f"{h} {s}" for h, s in main_colours(out, area)))
    if compare_path:
        compare(orig, out, aligned, compare_path)
    return identical


def overlay(who, path):
    """The kept region below the neck tinted pink, the hands and what they hold blue, three times as large."""
    orig = frame(who)
    keep, head, props = masks(who, orig)
    shown = flat(orig, (96, 140, 124)).convert("RGBA")
    shown.paste(Image.blend(shown, Image.new("RGBA", orig.size, (255, 0, 160, 255)), .45), (0, 0),
                mask_and(keep, mask_not(head)))
    shown.paste(Image.blend(shown, Image.new("RGBA", orig.size, (0, 200, 255, 255)), .45), (0, 0),
                mask_and(props, mask_not(head)))
    shown.resize((orig.width * 3, orig.height * 3), Image.NEAREST).save(path)


def main():
    if len(sys.argv) < 4 or sys.argv[1] not in ("base", "masks", "fit") or sys.argv[2] not in WHO:
        sys.exit(__doc__)
    cmd, who = sys.argv[1], sys.argv[2]
    if cmd == "base":
        base(who).save(sys.argv[3])
    elif cmd == "masks":
        overlay(who, sys.argv[3])
    else:
        sys.exit(0 if fit(who, sys.argv[3], sys.argv[4], sys.argv[5] if len(sys.argv) > 5 else None) else 1)


if __name__ == "__main__":
    main()
