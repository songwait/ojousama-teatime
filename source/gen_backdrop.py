#!/usr/bin/env python3
"""The backdrop: a seaside at dusk (night in dark mode) with the two of them, as one vector SVG that
moves with CSS animation.

Both are baked from their full-resolution frames into pixel strokes on a palette each, every row
choosing its colours so it changes colour as seldom as it can; their faces are baked again at the
frames' full resolution over that, so eyes and mouths stay sharp at the default size.

大小姐 moves in horizontal bands, each shifted and skewed about its top edge so the bands always meet:
her skirt and the hair over it sway in a wave running down from the waist, her feet still; above the
waist she leans, her head tilts at the neck and the tuft on top of it bobs a beat behind; and she
breathes. 大肥鱼 hops twice in continuous motion, squashing, stretching and tipping in the air, her tail
flapping and the fin on her hood wagging. Both blink now and then. Petals fall, stars, sea glints and
sparkles twinkle, and the sun's glow breathes. The plain markup is everything at rest, so a person who
asked for reduced motion sees a finished still picture.

It is one SVG because the desktop app animates only a backdrop's one root Svg: two stacked in a Box
drew, but held still. Everything is paths, since the app refuses embedded pictures and fonts, and the
whole stays under the engine's 131,072 characters, as does the longer copy the app writes of it under
Reduce Motion. The mod moves and sizes the pair by rewriting CAST_VARS (/ojou move, /ojou size).

usage: gen_backdrop.py <out.js> [<preview.svg>]
"""
import cmath
import json
import math
import random
import re
import sys

from PIL import Image

import parts as P
from pixel_svg import named_colours

# 大小姐's frame is 284 by 420; she is drawn OJOU_ROWS pixels tall. Heights below are in the frame's rows.
OJOU_ROWS = 205
NECK, WAIST, HEM = 156, 220, 404                  # where the head, the skirt and the feet begin
OJOU_FACE = (132, 119, 48, 30)                    # the sharp face: an ellipse's centre and half sizes
TUFT_BASE = 33                                    # the tuft on her head, above this row and left of the head


def in_tuft(x, y):
    return (y < 6 and x < 135) or (y < TUFT_BASE and x < 101)


# 大肥鱼's frame is 145 by 205; she is drawn FEIYU_ROWS pixels tall.
FEIYU_ROWS = 140
FEIYU_FACE = (88, 62, 28, 21)
TAIL_ROOT = 38                                    # her whale tail: left of this column, from row 131 down
FIN_BASE = 10                                     # the fin on her hood: above this row, right of column 54


def in_tail(x, y):
    return x < TAIL_ROOT and y >= 131


def in_fin(x, y):
    return x >= 54 and y < FIN_BASE


# Eyes, in each frame's own pixels: a box a closed eye covers (centre, half width, half height) and the
# line of the closed lid (left end, its lowest point, right end).
OJOU_EYES = [((151, 112, 15, 11), (138, 110, 151, 118, 164, 108)), ((105, 123, 14, 11), (94, 121, 105, 129, 117, 122))]
FEIYU_EYES = [((77.5, 61, 7, 7), (71, 61, 77.5, 65, 84, 60)), ((98.5, 58, 6.5, 7.5), (93, 58, 98.5, 62, 104, 56))]

# Both blink now and then, a little apart. Closed eyes are hidden in the markup itself, so they stay
# hidden in the still picture.
BLINK = '''.blink{animation:blink 4.6s infinite}.b2{animation-duration:5.3s;animation-delay:-2.1s}
@keyframes blink{0%,94%{opacity:0}95%,98%{opacity:1}99%,100%{opacity:0}}'''

# Every sway is a sine from -a to +a and back: a shift (tx), a horizontal skew (kx) or a vertical one
# (ky), each group giving its amplitude --a (in its pixels or degrees), half its period --t and its delay
# --d. The easing is a sine's, so a skew and the shift of the band below it keep their edges together.
SWAY = '''.tx,.kx,.ky{animation:var(--t) cubic-bezier(.37,0,.63,1) var(--d) infinite alternate}
.tx{animation-name:tx}.kx{animation-name:kx}.ky{animation-name:ky}
@keyframes tx{from{transform:translateX(calc(var(--a)*-1px))}to{transform:translateX(calc(var(--a)*1px))}}
@keyframes kx{from{transform:skewX(calc(var(--a)*-1deg))}to{transform:skewX(calc(var(--a)*1deg))}}
@keyframes ky{from{transform:skewY(calc(var(--a)*-1deg))}to{transform:skewY(calc(var(--a)*1deg))}}'''

# The skirt's wave: its widest sway (in her drawn pixels) and where along the skirt it is widest, how
# far it lags from waist to hem (radians), and its period.
WAVE_PX, WAVE_PEAK, WAVE_LAG, WAVE_SECONDS = 2.4, .72, 1.9, 4.8
WAVE_STRIPS = 8
# Her lean at the waist, her head's tilt at the neck and the tuft's bob, in degrees of skew, their
# periods, and how far each lags (radians).
LEAN = (.45, 6.4, 0)
TILT = (1.1, 6.4, 1.1)
BOB = (5, 3.2, 2.2)
# 大肥鱼's tail and fin, in degrees, with periods and lags.
FLAP = (6, 1.6, 0)
WAG = (10, 1.6, 1.4)

# 大肥鱼 hops twice and rests, in continuous motion the browser draws at the screen's own rate: crouch,
# rise stretching, top out, fall, land squashing, recover; her shadow shrinks and fades while she is up.
HOP = '''.hop,.fysh{transform-box:fill-box;animation:3.2s infinite}
.hop{transform-origin:50% 100%;animation-name:hop}.fysh{transform-origin:center;animation-name:fysh}
@keyframes hop{0%,100%{transform:none}
4%,26%{transform:scale(1.08,.88);animation-timing-function:ease-out}
10%{transform:translate(0,-40px) scale(.95,1.06) rotate(-1.6deg)}
13%{transform:translate(0,-46px) rotate(-2deg);animation-timing-function:ease-in}
32%{transform:translate(0,-40px) scale(.95,1.06) rotate(1.3deg)}
35%{transform:translate(0,-46px) rotate(1.6deg);animation-timing-function:ease-in}
18%,40%{transform:scale(1.09,.89)}
23%,45%{transform:none}}
@keyframes fysh{0%,4%,18%,26%,40%,100%{transform:none;opacity:1}13%,35%{transform:scale(.62);opacity:.45}}'''

# 大小姐 breathes, slowly.
BREATH = '''.breath{transform-box:fill-box;transform-origin:50% 100%;animation:breath 3.6s ease-in-out infinite}
@keyframes breath{0%,100%{transform:none}50%{transform:scale(1.004,1.009)}}'''

SCENERY = '''.glint{fill:#fff4dc}.sp{fill:#ffe1a0}.tw{fill:#fff6ea}
.pt{animation:fall 16s linear infinite}
.spin{animation:spin 4s linear infinite;transform-box:fill-box;transform-origin:center}
@keyframes fall{0%{transform:translate(0,0);opacity:0}6%{opacity:1}88%{opacity:1}100%{transform:translate(-980px,900px);opacity:0}}
@keyframes spin{to{transform:rotate(360deg)}}
.tw,.sp{animation:tw 4s ease-in-out infinite}.glint{animation:gl 3s ease-in-out infinite}
.a1{animation-duration:2.7s;animation-delay:-1.1s}.a2{animation-duration:3.6s;animation-delay:-2.3s}
.a3{animation-duration:4.4s;animation-delay:-.6s}.a4{animation-duration:5.2s;animation-delay:-3.4s}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes gl{0%,100%{opacity:.85}50%{opacity:.15}}
.sun{animation:sun 7s ease-in-out infinite}
@keyframes sun{0%,100%{opacity:1}50%{opacity:.78}}
.night{display:none}
@media (prefers-color-scheme:dark){.day{display:none}.night{display:inline}.glint{fill:#e8eeff}}'''


def style(*parts):
    return "<style>\n" + "\n".join(parts + (P.cast_css(),)) + "\n</style>"


def svg_open():
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" style="{P.CAST_VARS}">'


def beat():
    return f"a{random.randint(1, 4)}"


def twinkling(markup, cls):
    """Gives each element of a class one of four beats, so they do not twinkle together."""
    parts = markup.split(f'class="{cls}"')
    return parts[0] + "".join(f'class="{cls} {beat()}"' + rest for rest in parts[1:])


def petals():
    """Petals falling from upper right to lower left; the plain markup holds each one mid-fall."""
    random.seed(23)
    out = []
    for _ in range(10):
        x0, y0 = random.uniform(500, 1750), random.uniform(-140, 260)
        dur = random.uniform(13, 21)
        p = random.random()
        fade = p / .06 if p < .06 else (1 - p) / .12 if p > .88 else 1
        scale = random.uniform(.7, 1.25)
        out.append(f'<g class="pt" style="animation-duration:{dur:.1f}s;animation-delay:{-p * dur:.1f}s" '
                   f'transform="translate({-980 * p:.0f} {900 * p:.0f})" opacity="{fade:.2f}">'
                   f'<g transform="translate({x0:.0f} {y0:.0f}) scale({scale:.2f})">'
                   f'<path class="spin" style="animation-duration:{random.uniform(3, 6):.1f}s" '
                   'd="M0 -9C5 -4 5 4 0 9C-5 4 -5 -4 0 -9Z" fill="url(#petalG)"/></g></g>')
    return "".join(out)


def scenery():
    """Everything behind the pair."""
    random.seed(11)
    empty = Image.open(f"{P.SRC}/sheets/empty1.png").convert("RGB")
    sparkles = "".join(P.sparkle(x, y, r, "sp")
                       for x, y, r in [(560, 260, 9), (840, 180, 7), (1240, 150, 8), (420, 420, 6), (960, 340, 6), (1500, 120, 8)])
    return "".join([
        P.DEFS,
        P.smooth_bg(empty, "day", "bgD", [(250, 500, 420, "#ffd2a0", .55), (1560, 430, 360, "#f08a4a", .28),
                                          (900, 160, 500, "#e9b6d6", .25), (300, 820, 420, "#5a3a44", .25)]),
        P.smooth_bg(P.night_grade(empty), "night", "bgN", [(250, 500, 360, "#ffe2c8", .28), (1560, 430, 320, "#c06a3a", .2),
                                                           (300, 820, 420, "#0a0a18", .35)]),
        '<circle class="day sun" cx="258" cy="492" r="150" fill="url(#sunG)"/>',
        '<circle class="night" cx="250" cy="495" r="140" fill="url(#moonG)"/>',
        f'<g class="night">{twinkling(P.stars(), "tw")}</g>',
        twinkling(P.glints(), "glint"),
        f'<g class="day">{twinkling(sparkles, "sp")}</g>',
        petals(),
        '<rect width="1600" height="900" fill="url(#vig)"/>',
    ])


def shadows(oj_w, fy_w):
    return (f'<ellipse cx="{P.f(P.OJ_X + oj_w / 2)}" cy="{P.OJ_Y + P.OJ_H - 6}" rx="120" ry="16" fill="url(#shadowG)"/>'
            f'<ellipse class="fysh" cx="{P.f(fy_w / 2 + 6)}" cy="507" rx="78" ry="12" fill="url(#shadowG)"/>')


def sway(cls, amp, seconds, lag, origin=None):
    """A group swaying as a sine of `amp` over `seconds`, `lag` radians behind: its opening tag."""
    delay = (seconds * (.25 - lag / (2 * math.pi))) % seconds
    style = f"--a:{amp:.3g};--t:{seconds / 2:.3g}s;--d:{-delay:.3g}s"
    if origin is not None:
        style += f";transform-origin:{origin}"
    return f'<g class="{cls}" style="{style}">'


def wave_at(u):
    """The skirt's sway at `u` from the waist (0) to the hem (1), as a phasor: size and lag."""
    if u <= 0 or u >= 1:
        return 0
    size = math.sin(math.pi / 2 * u / WAVE_PEAK) if u < WAVE_PEAK else math.cos(math.pi / 2 * (u - WAVE_PEAK) / (1 - WAVE_PEAK))
    return WAVE_PX * size * cmath.exp(-1j * WAVE_LAG * u)


def inside(ellipse, x, y):
    cx, cy, rx, ry = ellipse
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


def sharp_face(frame, palette, ellipse, extra, k):
    """A face at the frame's own resolution inside `ellipse`, on the body's palette and `extra` colours
    of its own; and the body's pixels (k frame pixels to one of the frame's) it covers whole."""
    face = P.bake(frame, palette + P.palette_of(frame, extra), keep=lambda x, y: inside(ellipse, x + .5, y + .5))
    covered = frozenset((x, y) for x in range(round(frame.width * k)) for y in range(round(frame.height * k))
                        if all(inside(ellipse, (x + i) / k, (y + j) / k) for i in (0, 1) for j in (0, 1)))
    return face, covered


def face_group(face, blink, k):
    """The sharp face (frame pixels) inside a figure drawn in pixels k times as large."""
    return (f'<g transform="translate(0 {P.f(.5 * k - .5)}) scale({P.f(k)})">' + P.layer(face) + blink + '</g>')


def ojou():
    """大小姐: her markup inside a pixel group, and her width in cast units."""
    frame = Image.open(f"{P.SRC}/frames/hd_ojou_strip.png").convert("RGBA").crop((0, 0, 284, 420))
    k = OJOU_ROWS / 420
    small = frame.resize((round(284 * k), OJOU_ROWS), Image.LANCZOS)
    palette = P.palette_of(small, 32)
    body = P.bake(small, palette)
    face, covered = sharp_face(frame, palette, OJOU_FACE, 12, k)
    row = lambda y: round(y * k)
    neck, waist, hem = row(NECK), row(WAIST), row(HEM)
    # Each part reaches a row under the part drawn after it, so their edges meet over paint, not over
    # the sea: the feet under the skirt, each strip under the next, the skirt under the torso, the
    # torso under the head and the head under the tuft's root.
    tuft = {p: c for p, c in body.items() if in_tuft((p[0] + .5) / k, (p[1] + .5) / k)}
    base = row(TUFT_BASE)
    head = {p: c for p, c in body.items() if p[1] < neck and (p not in tuft or p[1] >= base - 1) and p not in covered}
    torso = {p: c for p, c in body.items() if neck - 1 <= p[1] < waist}
    feet = {p: c for p, c in body.items() if p[1] >= hem - 1}
    blink = closed_eyes(OJOU_EYES, face, "#4a2418", "b1")
    # The skirt and the hair over it, in strips from the waist to the hem.
    edges = [round(waist + (hem - waist) * i / WAVE_STRIPS) for i in range(WAVE_STRIPS + 1)]
    strips = []
    for top, bottom in zip(edges, edges[1:]):
        at_top, at_bottom = wave_at((top - waist) / (hem - waist)), wave_at((bottom - waist) / (hem - waist))
        slope = (at_bottom - at_top) / (bottom - top)
        part = P.layer({p: c for p, c in body.items() if top - (top == waist) <= p[1] <= bottom})
        strips.append(sway("tx", abs(at_top), WAVE_SECONDS, -cmath.phase(at_top) if at_top else 0) +
                      sway("kx", math.degrees(math.atan(abs(slope))), WAVE_SECONDS, -cmath.phase(slope) if slope else 0,
                           f"0 {top - .5}px") + part + "</g></g>")
    inner = "".join([
        P.layer(feet), *strips,
        sway("kx", LEAN[0], LEAN[1], LEAN[2], f"0 {waist - .5}px"), P.layer(torso),
        sway("kx", TILT[0], TILT[1], TILT[2], f"0 {neck - .5}px"), P.layer(head, covered),
        sway("kx", BOB[0], BOB[1], BOB[2], f"0 {base - .5}px"), P.layer(tuft), "</g>",
        face_group(face, blink, k), "</g></g>",
    ])
    return P.pixel_group(P.OJ_X, P.OJ_Y, P.OJ_H, small.size, inner, crisp=False), small.width * P.OJ_H / OJOU_ROWS


def feiyu():
    """大肥鱼: her markup inside a pixel group, and her width in cast units."""
    frame = Image.open(f"{P.SRC}/frames/feiyu3.png").convert("RGBA").crop((0, 0, 145, 205))
    k = FEIYU_ROWS / 205
    small = frame.resize((round(145 * k), FEIYU_ROWS), Image.LANCZOS)
    palette = P.palette_of(small, 32)
    body = P.bake(small, palette)
    face, covered = sharp_face(frame, palette, FEIYU_FACE, 10, k)
    at = lambda p: ((p[0] + .5) / k, (p[1] + .5) / k)
    tail = {p: c for p, c in body.items() if in_tail(*at(p))}
    fin = {p: c for p, c in body.items() if in_fin(*at(p))}
    # Her body reaches under the roots of the tail and the fin, so their edges meet over paint.
    root, fin_base = round(TAIL_ROOT * k), round(FIN_BASE * k)
    rest = {p: c for p, c in body.items()
            if p not in covered and (p not in tail or p[0] >= root - 1) and (p not in fin or p[1] >= fin_base - 1)}
    blink = closed_eyes(FEIYU_EYES, face, "#241c3c", "b2")
    inner = "".join([
        P.layer(rest, covered),
        sway("ky", FLAP[0], FLAP[1], FLAP[2], f"{root}px 0"), P.layer(tail), "</g>",
        sway("kx", WAG[0], WAG[1], WAG[2], f"0 {fin_base - .5}px"), P.layer(fin), "</g>",
        face_group(face, blink, k),
    ])
    return P.pixel_group(0, 513 - P.FY_H, P.FY_H, small.size, inner, crisp=False), small.width * P.FY_H / FEIYU_ROWS


def is_skin(colour):
    r, g, b = P.rgb(colour)
    return r >= 225 and g >= 150 and b >= 115 and r - b >= 25


def closed_eyes(eyes, pixels, lash, cls):
    """The two closed eyes over a face, in its frame's pixels: each eye, a little beyond its box so the
    upper lashes go too, painted over with the nearest skin on its row (or the nearest row below with
    any); then the lid's line. Hidden but while blinking."""
    patch = {}
    for (cx, cy, rx, ry), _ in eyes:
        rx, ry, cy = rx + 2, ry + 2, cy - 1
        top = round(cy - ry)
        skin_below = None
        rows = []
        for y in range(round(cy + ry), top - 1, -1):
            half = rx * max(0, 1 - ((y - cy) / ry) ** 2) ** .5
            x0, x1 = round(cx - half), round(cx + half)
            sides = [next(((x, pixels[(x, y)]) for x in xs if is_skin(pixels.get((x, y), "#000000"))), None)
                     for xs in (range(x0 - 1, x0 - 14, -1), range(x1 + 1, x1 + 14))]
            sides = [side for side in sides if side is not None]
            if sides:
                skin_below = sides
            rows.append((y, x0, x1, sides or skin_below))
        for y, x0, x1, sides in rows:
            for x in range(x0, x1 + 1):
                c = pixels.get((x, y))
                if c is None or is_skin(c) or sides is None:
                    continue
                patch[(x, y)] = min(sides, key=lambda side: abs(side[0] - x))[1]
    lids = "".join(f'<path d="M{x1} {y1}Q{xm} {ym * 2 - (y1 + y2) / 2} {x2} {y2}" stroke="{lash}" stroke-width="1.6" '
                   'stroke-linecap="round"/>' for _, (x1, y1, xm, ym, x2, y2) in eyes)
    return f'<g class="blink {cls}" opacity="0">{P.layer(patch)}<g transform="translate(0 -.5)">{lids}</g></g>'


def build():
    oj_markup, oj_w = ojou()
    fy_markup, fy_w = feiyu()
    css = style(SCENERY, SWAY, BLINK, BREATH, HOP)
    cast, colours = named_colours(f'<g class="breath">{oj_markup}</g><g class="hop">{fy_markup}</g>',
                                  taken=set(re.findall(r"\.([A-Za-z][\w-]*)", css)))
    return "".join([
        svg_open(), css.replace("\n</style>", "\n" + colours + "\n</style>"), scenery(),
        '<g class="castg">', shadows(oj_w, fy_w), cast, '</g></svg>',
    ])


def main():
    svg = build()
    print(len(svg), "chars (the engine takes up to 131072)", "OVER" if len(svg) > 131072 else "")
    open(sys.argv[1], "w").write(
        "// Generated by source/gen_backdrop.py: the backdrop, one vector SVG moving with CSS animation.\n"
        "// Do not edit by hand; regenerate it instead.\n"
        f"export const BACKDROP = {json.dumps(svg, ensure_ascii=False)}\n")
    open(sys.argv[1].replace(".js", ".d.ts"), "w").write("/** The backdrop's SVG document. */\nexport declare const BACKDROP: string\n")
    if len(sys.argv) > 2:
        open(sys.argv[2], "w").write(svg)


if __name__ == "__main__":
    main()
