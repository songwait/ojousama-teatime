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
flapping and the fin on her hood wagging. Both blink now and then. The season's leaves, petals or snow
fall, stars, sea glints and sparkles twinkle, and the sun's glow breathes. The plain markup is everything at rest, so a person who
asked for reduced motion sees a finished still picture.

It is one SVG because the desktop app animates only a backdrop's one root Svg: two stacked in a Box
drew, but held still. Everything is paths, since the app refuses embedded pictures and fonts, and the
whole stays under the engine's 131,072 characters, as does the longer copy the app writes of it under
Reduce Motion. The mod moves and sizes the pair by rewriting CAST_VARS (/ojou move, /ojou size).

There is a whole scene for each season, the pair in that season's clothes (frames/seasons/, the autumn
frames standing in for any not made yet) and that season's falling things and tint, and a set of pieces
for each weather (weather_svg.py). The mod puts the weather's pieces in at the markers every scene
carries, so each season is baked at the most rows that leave room for its scene with the largest
weather, still copy and all. With a preview dir it also writes every season under every weather there.

usage: gen_backdrop.py <out.js> [<preview dir>]
"""
import cmath
import colorsys
import functools
import json
import math
import os
import random
import re
import sys

from PIL import Image, ImageChops

import parts as P
import weather_svg as W
from pixel_svg import named_colours

SEASONS = ("spring", "summer", "autumn", "winter")
WEATHERS = ("clear", "cloudy", "windy", "rain", "snow", "fog")
# Where a weather's pieces go: hooks/backdrop.d.ts says what each is.
MARKERS = {"style": "/*weather*/", "back": "<!--weather-back-->", "front": "<!--weather-front-->",
           "ojouHead": "<!--ojou-head-->", "feiyuHead": "<!--feiyu-head-->"}
# The longest a scene with a weather in it may be, by the still copy's estimate (still()), leaving room
# under the engine's 131,072; and the fewest rows either of them is baked at to fit.
STILL_BUDGET = 129_500
OJOU_FLOOR, FEIYU_FLOOR = 190, 130

# What falls in each season: its shape (None: a dot of snow), its colours, how far left it drifts while
# it falls 900, and how much slower than a leaf.
FALLING = {
    "spring": ("M0 9C-6 4-7-5-2-9L0-6 2-9C7-5 6 4 0 9Z", ("#fffafc", "#ee78a6"), 980, 1),
    "summer": ("M0-10C6-4 5 5 0 10C-5 5-6-4 0-10Z", ("#dcf2a6", "#6cb45a"), 980, 1),
    "autumn": ("M0-9C5-4 5 4 0 9C-5 4-5-4 0-9Z", ("#ffb25e", "#e8682a"), 980, 1),
    "winter": (None, ("#f8fbff",), 380, 1.6),
}
# Each season's tint over the sky and the sea (under the pair), by day and by night, as rectangles: a
# colour, its opacity, and the rows it covers (fading in and out), if not all of them. Autumn has none.
TINT = {
    "spring": [("day", "#ffb6d0", .1, None), ("night", "#e0a6d6", .06, None)],
    "summer": [("day", "#fffbea", .14, None), ("day", "#4aa8f0", .22, (470, 360)), ("night", "#3c78e0", .14, (470, 360))],
    "autumn": [],
    "winter": [("day", "#e8f0fc", .24, None), ("night", "#9cb4e8", .08, None)],
}

# 大小姐's frame is 284 by 420; she is drawn at most OJOU_ROWS pixels tall (fit() sets how many in each
# season). Heights below are in the frame's rows.
OJOU_ROWS = 205
# How tall each row's strokes are: enough overlap that no background shows between rows, even
# through a dark coat at a large size.
ROW_WIDTH = 1.3
NECK, WAIST, HEM = 156, 220, 404                  # where the head, the skirt and the feet begin
OJOU_FACE = (132, 119, 48, 30)                    # the sharp face: an ellipse's centre and half sizes
TUFT_BASE = 33                                    # the tuft on her head, above this row and left of the head


def in_tuft(x, y):
    return (y < 6 and x < 135) or (y < TUFT_BASE and x < 101)


TASSEL_TOP = 127                                  # the gold tassels under the flower hang from this row
# Things between the neck and the waist the colour of her hair that are not her hair: the cup's pattern,
# the bow's gem and the belt.
NOT_HAIR = [(112, 178, 172, 216), (128, 156, 166, 184), (95, 208, 195, 230)]
CUP = (140, 186)                                  # the middle of the teacup's rim


def hue(colour):
    """A colour's hue (degrees), saturation and value."""
    h, sat, val = colorsys.rgb_to_hsv(*(c / 255 for c in P.rgb(colour)))
    return h * 360, sat, val


def is_hair(colour, x, y):
    h, sat, val = hue(colour)
    return 8 <= h <= 34 and sat >= .42 and .35 <= val <= .98 and not any(
        x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in NOT_HAIR)


def in_tassel(rgb, x, y):
    """Whether a pixel, by its colour before baking, is of the gold tassels: the palette has no gold of
    its own, so they are told from the hair before the colours are chosen."""
    h, sat, val = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    return 180 <= x < 212 and TASSEL_TOP <= y < NECK and 30 <= h * 360 <= 55 and sat >= .45 and val >= .55


# 大肥鱼's frame is 145 by 205; she is drawn at most FEIYU_ROWS pixels tall.
FEIYU_ROWS = 140
FEIYU_FACE = (88, 62, 28, 21)
TAIL_ROOT = 38                                    # her whale tail: left of this column, from row 131 down
FIN_BASE = 10                                     # the fin on her hood: above this row, right of column 54


LEGS = 174                                        # her legs, from under the skirt's hem; bent in the air


def in_tail(x, y):
    return x < TAIL_ROOT and y >= 131


def in_fin(x, y):
    return x >= 54 and y < FIN_BASE


# Eyes, in each frame's own pixels: a box a closed eye covers (centre, half width, half height) and the
# line of the closed lid (left end, its lowest point, right end).
OJOU_EYES = [((151, 112, 15, 11), (138, 110, 151, 118, 164, 108)), ((105, 123, 14, 11), (94, 121, 105, 129, 117, 122))]
FEIYU_EYES = [((77.5, 61, 7, 7), (71, 61, 77.5, 65, 84, 60)), ((98.5, 58, 6.5, 7.5), (93, 58, 98.5, 62, 104, 56))]

# Both blink now and then, a little apart, once and then twice in each cycle; a lid sweeps down from the
# top of the eye and back up. Closed eyes are hidden in the markup itself, so they stay hidden in the
# still picture.
BLINK = '''.blink,.lid{animation:blink 9.2s infinite}.lid{animation-name:lid}
.b2,.b2 .lid{animation-duration:10.6s;animation-delay:-4.2s}
@keyframes blink{0%,45.9%,48.4%,89.9%,92.4%,93.4%,95.9%,100%{opacity:0}46%,48.3%,90%,92.3%,93.5%,95.8%{opacity:1}}
@keyframes lid{0%,46%,48.3%,90%,92.3%,93.5%,95.8%,100%{transform:scaleY(.2)}46.8%,47.4%,90.8%,91.3%,94.3%,94.8%{transform:scaleY(1)}}'''

# Steam curls up from her cup and fades.
STEAM = '''.steam{fill:none;stroke:#fffaf2;stroke-linecap:round;transform-box:fill-box;transform-origin:50% 100%;
animation:steam 3.8s ease-out infinite}.s2{animation-delay:-1.9s}
@keyframes steam{0%{opacity:0;transform:translateY(4px) scaleY(.5)}30%{opacity:.85}100%{opacity:0;transform:translateY(-10px) scaleY(1.2)}}'''

# Every sway is a sine from -a to +a and back: a shift (tx), a horizontal skew (kx) or a vertical one
# (ky), each group giving its amplitude --a (in its pixels or degrees), half its period --t and its delay
# --d. The easing is a sine's, so a skew and the shift of the band below it keep their edges together.
# Wind widens every sway by --w and makes it take --v as long, delays too, so the bands stay in step.
SWAY = '''.tx,.kx,.ky{animation:calc(var(--t)*var(--v,1)) cubic-bezier(.37,0,.63,1) calc(var(--d)*var(--v,1)) infinite alternate}
.tx{animation-name:tx}.kx{animation-name:kx}.ky{animation-name:ky}
@keyframes tx{from{transform:translateX(calc(var(--a)*var(--w,1)*-1px))}to{transform:translateX(calc(var(--a)*var(--w,1)*1px))}}
@keyframes kx{from{transform:skewX(calc(var(--a)*var(--w,1)*-1deg))}to{transform:skewX(calc(var(--a)*var(--w,1)*1deg))}}
@keyframes ky{from{transform:skewY(calc(var(--a)*var(--w,1)*-1deg))}to{transform:skewY(calc(var(--a)*var(--w,1)*1deg))}}'''

# The skirt's wave: its widest sway (in her drawn pixels) and where along the skirt it is widest, how
# far it lags from waist to hem (radians), and its period.
WAVE_PX, WAVE_PEAK, WAVE_LAG, WAVE_SECONDS = 2.4, .72, 1.9, 4.8
WAVE_STRIPS = 8
# Her lean at the waist, her head's tilt at the neck and the tuft's bob, in degrees of skew, their
# periods, and how far each lags (radians).
LEAN = (.45, 6.4, 0)
TILT = (1.1, 6.4, 1.1)
BOB = (5, 3.2, 2.2)
# Her hair beside her body bows out and back between the neck and the waist with the breeze (its widest
# in her drawn pixels), and the tassels swing from their tops a beat behind her head (degrees).
HAIR = (1.1, WAVE_SECONDS, -.5)
SWING = (12, 3.2, 2.6)
# 大肥鱼's tail and fin, in degrees, with periods and lags.
FLAP = (6, 1.6, 0)
WAG = (10, 1.6, 1.4)

# 大肥鱼 hops twice and rests, in continuous motion the browser draws at the screen's own rate: crouch,
# rise stretching, top out, fall, land squashing, recover; her shadow shrinks and fades while she is up,
# and from take-off to landing her legs are those of her frame in the air, bent.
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
@keyframes fysh{0%,4%,18%,26%,40%,100%{transform:none;opacity:1}13%,35%{transform:scale(.62);opacity:.45}}
.legs,.air{animation:3.2s infinite}.legs{animation-name:legs}.air{animation-name:air}
@keyframes legs{0%,6%,16.5%,28%,38.5%,100%{opacity:1}6.1%,16.4%,28.1%,38.4%{opacity:0}}
@keyframes air{0%,6%,16.5%,28%,38.5%,100%{opacity:0}6.1%,16.4%,28.1%,38.4%{opacity:1}}'''

# 大小姐 breathes, slowly.
BREATH = '''.breath{transform-box:fill-box;transform-origin:50% 100%;animation:breath 3.6s ease-in-out infinite}
@keyframes breath{0%,100%{transform:none}50%{transform:scale(1.004,1.009)}}'''

# What falls takes its period --t, delay --d and spin --r from its own style, each --v times as long in
# the wind, which also blows it --w times as far aside.
SCENERY = '''.glint{fill:#fff4dc}.sp{fill:#ffe1a0}.tw{stroke:#fff6ea;stroke-linecap:round}
.pt{animation:fall calc(var(--t)*var(--v,1)) linear calc(var(--d)*var(--v,1)) infinite}
.spin{fill:url(#petalG);animation:spin calc(var(--r)*var(--v,1)) linear infinite;transform-box:fill-box;transform-origin:center}
@keyframes fall{0%{transform:translate(0,0);opacity:0}6%{opacity:1}88%{opacity:1}100%{transform:translate(calc(var(--w,1)*-980px),900px);opacity:0}}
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


def season_css(season):
    """The scenery's CSS for a season: how far its things drift as they fall, and snow's colour."""
    shape, colours, drift, _ = FALLING[season]
    css = SCENERY.replace("-980px", f"-{drift}px")
    return css if shape else css + f"\n.pt circle{{fill:{colours[0]}}}"


def svg_open():
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" style="{P.CAST_VARS}">'


def beat():
    return f"a{random.randint(1, 4)}"


def twinkling(markup, cls):
    """Gives each element of a class one of four beats, so they do not twinkle together."""
    parts = markup.split(f'class="{cls}"')
    return parts[0] + "".join(f'class="{cls} {beat()}"' + rest for rest in parts[1:])


def petals(season):
    """What falls in the season, from upper right to lower left: leaves or petals spinning, or snow; the
    plain markup holds each one mid-fall."""
    shape, _, drift, slow = FALLING[season]
    random.seed(23)
    out = []
    for _ in range(10):
        x0, y0 = random.uniform(500, 1750), random.uniform(-140, 260)
        dur = random.uniform(13, 21) * slow
        p = random.random()
        fade = p / .06 if p < .06 else (1 - p) / .12 if p > .88 else 1
        scale = random.uniform(.7, 1.25)
        spin = random.uniform(3, 6)
        thing = (f'<g transform="translate({x0:.0f} {y0:.0f}) scale({scale:.2f})">'
                 f'<path class="spin" style="--r:{spin:.1f}s" d="{shape}"/></g>' if shape else
                 f'<circle cx="{x0:.0f}" cy="{y0:.0f}" r="{2.6 * scale:.1f}"/>')
        opacity = f' opacity="{fade:.2f}"' if fade < 1 else ""
        out.append(f'<g class="pt" style="--t:{dur:.1f}s;--d:{-p * dur:.1f}s" '
                   f'transform="translate({-drift * p:.0f} {900 * p:.0f})"{opacity}>{thing}</g>')
    return "".join(out)


def tint(season):
    """The season's tint over the sky and the sea."""
    out = []
    for cls, colour, opacity, rows in TINT[season]:
        if rows is None:
            out.append(f'<rect class="{cls}" width="1600" height="900" fill="{colour}" opacity="{P.f(opacity)}"/>')
            continue
        top, height = rows
        out.append(f'<linearGradient id="t{cls}" x2="0" y2="1"><stop offset="0" stop-color="{colour}" stop-opacity="0"/>'
                   f'<stop offset=".25" stop-color="{colour}"/><stop offset="1" stop-color="{colour}" stop-opacity="0"/>'
                   f'</linearGradient><rect class="{cls}" y="{top}" width="1600" height="{height}" fill="url(#t{cls})" '
                   f'opacity="{P.f(opacity)}"/>')
    return "".join(out)


def scenery(season):
    """Everything behind the pair."""
    random.seed(11)
    empty = Image.open(f"{P.SRC}/sheets/empty1.png").convert("RGB")
    sparkles = "".join(P.sparkle(x, y, r, "sp")
                       for x, y, r in [(560, 260, 9), (840, 180, 7), (1240, 150, 8), (420, 420, 6), (960, 340, 6), (1500, 120, 8)])
    return "".join([
        P.defs(FALLING[season][1]),
        P.smooth_bg(empty, "day", "bgD", [(250, 500, 420, "#ffd2a0", .55), (1560, 430, 360, "#f08a4a", .28),
                                          (900, 160, 500, "#e9b6d6", .25), (300, 820, 420, "#5a3a44", .25)]),
        P.smooth_bg(P.night_grade(empty), "night", "bgN", [(250, 500, 360, "#ffe2c8", .28), (1560, 430, 320, "#c06a3a", .2),
                                                           (300, 820, 420, "#0a0a18", .35)]),
        '<circle class="day sun" cx="258" cy="492" r="150" fill="url(#sunG)"/>',
        '<circle class="night" cx="250" cy="495" r="140" fill="url(#moonG)"/>',
        f'<g class="night">{P.stars("tw")}</g>',
        twinkling(P.glints(), "glint"),
        f'<g class="day">{twinkling(sparkles, "sp")}</g>',
        tint(season),
        petals(season),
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


def face_group(face, blink, k, marker):
    """The sharp face (frame pixels) inside a figure drawn in pixels k times as large, and last the
    marker for what a weather puts on the head, which so is drawn in the frame's pixels too."""
    return (f'<g transform="translate(0 {P.f(.5 * k - .5)}) scale({P.f(k)})">' + P.layer(face) + blink + marker + '</g>')


def fill_under(part, around):
    """For each pixel of `part`, the colour of the nearest pixel on its row in `around` that is not in
    `part`: what shows when the part moves off it."""
    out = {}
    for (x, y) in part:
        for d in range(1, 12):
            c = next((around[q] for q in ((x - d, y), (x + d, y)) if q in around and q not in part), None)
            if c is not None:
                out[(x, y)] = c
                break
    return out


def near_other(p, part, others, reach=2):
    """Whether a pixel of `part` is within `reach` on its row of a pixel in `others`."""
    x, y = p
    return any((x + d, y) in others for d in range(-reach, reach + 1) if d)


def bowing(hair, neck, mid, waist):
    """Her hair between the neck and the waist, bowing out and back: the upper half skewed from the neck,
    the lower half shifted as far and skewed back to the waist, so it bends at the middle and stays joined
    at both ends. Each half reaches a row under the next part."""
    amp, seconds, lag = HAIR
    upper = {p: c for p, c in hair.items() if p[1] <= mid}
    lower = {p: c for p, c in hair.items() if p[1] >= mid}
    up = math.degrees(math.atan(amp / (mid - neck)))
    down = -math.degrees(math.atan(amp / (waist - mid)))
    return (sway("kx", up, seconds, lag, f"0 {neck - .5}px") + P.layer(upper) + "</g>" +
            sway("tx", amp, seconds, lag) + sway("kx", down, seconds, lag, f"0 {mid - .5}px") + P.layer(lower) +
            "</g></g>")


def steam(k):
    """Two wisps over her cup, in her drawn pixels."""
    x, y = CUP[0] * k, CUP[1] * k
    wisp = lambda dx, cls: (f'<path class="steam {cls}" stroke-width="2" opacity="0" '
                            f'd="M{P.f(x + dx)} {P.f(y - 1)}c-2.4 -3 2.4 -5 0 -8s2.2 -5 0 -8"/>')
    return wisp(-2.5, "s1") + wisp(2.8, "s2")


def outfit(name, season):
    """A season's frames, aligned with the autumn ones; None where they are the autumn ones (autumn, and
    any season whose clothes are not made yet)."""
    path = f"{P.SRC}/frames/seasons/{name}_{season}.png"
    return Image.open(path).convert("RGBA") if season != "autumn" and os.path.exists(path) else None


def unchanged(new, old, k):
    """Whether a pixel of a figure drawn k times the frame's size covers only frame pixels the new
    clothes left as they were."""
    if new is None:
        return lambda p: True
    changed = functools.reduce(ImageChops.lighter, ImageChops.difference(new, old).split()).load()
    w, h = old.size

    def test(p):
        xs = range(math.floor(p[0] / k), min(math.ceil((p[0] + 1) / k), w))
        ys = range(math.floor(p[1] / k), min(math.ceil((p[1] + 1) / k), h))
        return not any(changed[x, y] for x in xs for y in ys)
    return test


@functools.lru_cache(maxsize=None)
def ojou_reference(rows):
    """大小姐's autumn frame at `rows`, baked on its own palette: every season tells her parts by it."""
    frame = Image.open(f"{P.SRC}/frames/hd_ojou_strip.png").convert("RGBA").crop((0, 0, 284, 420))
    k = rows / 420
    small = frame.resize((round(284 * k), rows), Image.LANCZOS)
    at = lambda p: ((p[0] + .5) / k, (p[1] + .5) / k)
    px = small.load()
    gold = [(x, y) for x in range(small.width) for y in range(small.height)
            if px[x, y][3] >= 140 and in_tassel(px[x, y][:3], *at((x, y)))]
    # The tassels' own two golds, light and dark, so they bake gold and not the hair's orange.
    shades = sorted((px[q][:3] for q in gold), key=sum)
    halves = (shades[:len(shades) // 2], shades[len(shades) // 2:])
    golds = [tuple(sum(c[i] for c in half) // len(half) for i in range(3)) for half in halves]
    return frame, small, gold, golds, P.bake(small, P.palette_of(small, 32) + golds)


@functools.lru_cache(maxsize=None)
def ojou(season, rows, colours=32):
    """大小姐 in the season's clothes, `rows` tall on `colours` colours (and the tassels' two golds): her
    markup inside a pixel group, and her width in cast units. Her parts are where they are in the autumn
    frame; her hair, which sways, is only what is hair there and what the new clothes left as it was, so
    their colours do not sway with it."""
    frame, small0, gold, golds, body0 = ojou_reference(rows)
    clothes = outfit("ojou", season)
    if clothes is not None and clothes.size != frame.size:
        raise SystemExit(f"frames/seasons/ojou_{season}.png is {clothes.size}, not {frame.size}")
    k = rows / 420
    small = small0 if clothes is None else clothes.resize(small0.size, Image.LANCZOS)
    at = lambda p: ((p[0] + .5) / k, (p[1] + .5) / k)
    same = unchanged(clothes, frame, k)
    palette = P.palette_of(small, colours) + golds
    body = body0 if clothes is None and colours == 32 else P.bake(small, palette)
    face, covered = sharp_face(frame, palette, OJOU_FACE, 12, k)
    row = lambda y: round(y * k)
    neck, waist, hem = row(NECK), row(WAIST), row(HEM)
    # Each part reaches a row under the part drawn after it, so their edges meet over paint, not over
    # the sea: the feet under the skirt, each strip under the next, the skirt under the torso, the
    # torso under the head and the head under the tuft's root.
    tuft = {p: c for p, c in body.items() if p in body0 and in_tuft(*at(p))}
    tassels = {p: body[p] for p in gold if p in body}
    hair = {p: c for p, c in body.items() if neck - 1 <= p[1] < waist and p in body0 and is_hair(body0[p], *at(p))
            and same(p)}
    base, tassel_top, mid = row(TUFT_BASE), row(TASSEL_TOP), (neck + waist) // 2
    # Where the tassels and the hair move off, what lay beside them shows: under the tassels and the
    # hair's inner edge, the nearest other colour on the row.
    head = {p: c for p, c in body.items() if p[1] < neck and (p not in tuft or p[1] >= base - 1) and p not in covered}
    head.update(fill_under(tassels, head))
    torso = {p: c for p, c in body.items() if neck - 1 <= p[1] < waist and p not in hair}
    torso.update(fill_under({p: c for p, c in hair.items() if near_other(p, hair, torso)}, torso))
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
        bowing(hair, neck, mid, waist), steam(k),
        sway("kx", TILT[0], TILT[1], TILT[2], f"0 {neck - .5}px"), P.layer(head, covered),
        sway("kx", SWING[0], SWING[1], SWING[2], f"0 {tassel_top - .5}px"), P.layer(tassels), "</g>",
        sway("kx", BOB[0], BOB[1], BOB[2], f"0 {base - .5}px"), P.layer(tuft), "</g>",
        face_group(face, blink, k, MARKERS["ojouHead"]), "</g></g>",
    ])
    return P.pixel_group(P.OJ_X, P.OJ_Y, P.OJ_H, small.size, inner, crisp=False, width=ROW_WIDTH), small.width * P.OJ_H / rows


@functools.lru_cache(maxsize=None)
def feiyu_reference(rows):
    """大肥鱼's autumn strip, and her standing frame at `rows` baked on its own palette."""
    strip = Image.open(f"{P.SRC}/frames/feiyu3.png").convert("RGBA")
    k = rows / 205
    small = strip.crop((0, 0, 145, 205)).resize((round(145 * k), rows), Image.LANCZOS)
    return strip, P.bake(small, P.palette_of(small, 32))


@functools.lru_cache(maxsize=None)
def feiyu(season, rows, colours=32):
    """大肥鱼 in the season's clothes, `rows` tall on `colours` colours: her markup inside a pixel group,
    and her width in cast units. Her tail and fin are where they are in the autumn frames."""
    strip0, body0 = feiyu_reference(rows)
    clothes = outfit("feiyu3", season)
    if clothes is not None and clothes.size != strip0.size:
        raise SystemExit(f"frames/seasons/feiyu3_{season}.png is {clothes.size}, not {strip0.size}")
    strip = strip0 if clothes is None else clothes
    frame, flying = strip.crop((0, 0, 145, 205)), strip.crop((290, 0, 435, 205))
    k = rows / 205
    small = frame.resize((round(145 * k), rows), Image.LANCZOS)
    palette = P.palette_of(small, colours)
    body = body0 if clothes is None and colours == 32 else P.bake(small, palette)
    face, covered = sharp_face(strip0.crop((0, 0, 145, 205)), palette, FEIYU_FACE, 10, k)
    at = lambda p: ((p[0] + .5) / k, (p[1] + .5) / k)
    tail = {p: c for p, c in body.items() if p in body0 and in_tail(*at(p))}
    fin = {p: c for p, c in body.items() if p in body0 and in_fin(*at(p))}
    legs_top = round(LEGS * k)
    legs = {p: c for p, c in body.items() if p[1] >= legs_top}
    bent = {p: c for p, c in P.bake(flying.resize(small.size, Image.LANCZOS), palette).items() if p[1] >= legs_top}
    # Her body reaches under the roots of the tail, the fin and the legs, so their edges meet over paint.
    root, fin_base = round(TAIL_ROOT * k), round(FIN_BASE * k)
    rest = {p: c for p, c in body.items()
            if p not in covered and (p not in tail or p[0] >= root - 1) and (p not in fin or p[1] >= fin_base - 1)
            and (p not in legs or p[1] == legs_top)}
    blink = closed_eyes(FEIYU_EYES, face, "#241c3c", "b2")
    inner = "".join([
        P.layer(rest, covered),
        f'<g class="legs">{P.layer(legs)}</g><g class="air" opacity="0">{P.layer(bent)}</g>',
        sway("ky", FLAP[0], FLAP[1], FLAP[2], f"{root}px 0"), P.layer(tail), "</g>",
        sway("kx", WAG[0], WAG[1], WAG[2], f"0 {fin_base - .5}px"), P.layer(fin), "</g>",
        face_group(face, blink, k, MARKERS["feiyuHead"]),
    ])
    return P.pixel_group(0, 513 - P.FY_H, P.FY_H, small.size, inner, crisp=False, width=ROW_WIDTH), small.width * P.FY_H / rows


def is_skin(colour):
    r, g, b = P.rgb(colour)
    return r >= 225 and g >= 150 and b >= 115 and r - b >= 25


def closed_eyes(eyes, pixels, lash, cls):
    """The two closed eyes over a face, in its frame's pixels: each eye, a little beyond its box so the
    upper lashes go too, all skin (the nearest skin on its row, or the nearest row below with any), and
    the lid's line. Each eye sweeps shut from its top: the skin and the line squeezed up to a fifth of
    their height open out to full and back. Hidden but while blinking."""
    out = []
    for (cx, cy, rx, ry), (x1, y1, xm, ym, x2, y2) in eyes:
        rx, ry, cy = rx + 2, ry + 2, cy - 1
        top = round(cy - ry)
        patch, skin_below = {}, None
        for y in range(round(cy + ry), top - 1, -1):
            half = rx * max(0, 1 - ((y - cy) / ry) ** 2) ** .5
            x0, x1_ = round(cx - half), round(cx + half)
            sides = [next(((x, pixels[(x, y)]) for x in xs if is_skin(pixels.get((x, y), "#000000"))), None)
                     for xs in (range(x0 - 1, x0 - 14, -1), range(x1_ + 1, x1_ + 14))]
            sides = [side for side in sides if side is not None] or skin_below
            skin_below = sides
            for x in range(x0, x1_ + 1):
                c = pixels.get((x, y))
                if c is None or sides is None:
                    continue
                patch[(x, y)] = c if is_skin(c) else min(sides, key=lambda side: abs(side[0] - x))[1]
        lid = (f'<path d="M{x1} {y1}Q{xm} {ym * 2 - (y1 + y2) / 2} {x2} {y2}" stroke="{lash}" stroke-width="1.6" '
               'stroke-linecap="round" transform="translate(0 -.5)"/>')
        out.append(f'<g class="lid" style="transform-origin:0 {top - .5}px">{P.layer(patch)}{lid}</g>')
    return f'<g class="blink {cls}" opacity="0">{"".join(out)}</g>'


def build(season, rows, colours, taken):
    """A season's scene with the pair `rows` tall (大小姐's, 大肥鱼's) on `colours` colours each, and every
    marker in it once. `taken`: class names the weathers' CSS uses."""
    oj_markup, oj_w = ojou(season, rows[0], colours)
    fy_markup, fy_w = feiyu(season, rows[1], colours)
    css = style(season_css(season), SWAY, BLINK, STEAM, BREATH, HOP)
    cast, colour_css = named_colours(f'<g class="breath">{oj_markup}</g><g class="hop">{fy_markup}</g>',
                                     taken=set(re.findall(r"\.([A-Za-z][\w-]*)", css)) | taken)
    return "".join([
        svg_open(), css.replace("\n</style>", "\n" + colour_css + "\n" + MARKERS["style"] + "\n</style>"),
        scenery(season), MARKERS["back"],
        '<g class="castg">', shadows(oj_w, fy_w), cast, '</g>',
        MARKERS["front"], '<rect width="1600" height="900" fill="url(#vig)"/></svg>',
    ])


def compose(scene, pieces):
    """A scene with a weather's pieces in at its markers, as the mod puts them."""
    for key, marker in MARKERS.items():
        scene = scene.replace(marker, pieces[key])
    return scene


def still(svg):
    """How long the still copy the app writes under Reduce Motion comes to: every self-closing tag
    spelled out and every colour written as rgb() (hooks/scenes.test.tsx estimates it the same way)."""
    closings = sum(len(m.group(1)) + 3 for m in re.finditer(r"<([a-zA-Z]+)[^<>]*/>", svg))
    return len(svg) + closings + 10 * len(re.findall(r"#[0-9a-fA-F]{6}\b", svg))


def fit(season, weathers, taken):
    """The season's scene at the most rows (both of them stepping down together, to their floors, and
    then fewer colours) with which it and every weather's pieces in it fit the still budget."""
    steps = OJOU_ROWS - OJOU_FLOOR
    for colours in (32, 28, 24, 20):
        for t in range(steps + 1):
            rows = (OJOU_ROWS - t, FEIYU_ROWS - round(t * (FEIYU_ROWS - FEIYU_FLOOR) / steps))
            scene = build(season, rows, colours, taken)
            if max(still(compose(scene, pieces)) for pieces in weathers.values()) <= STILL_BUDGET:
                return scene, rows, colours
    raise SystemExit(f"{season}: no rows fit the budget")


def snow_caps():
    """The snow on each head, in their frames' pixels, on the grids they are drawn at in autumn."""
    ojou_frame = Image.open(f"{P.SRC}/frames/hd_ojou_strip.png").convert("RGBA").crop((0, 0, 284, 420))
    feiyu_frame = Image.open(f"{P.SRC}/frames/feiyu3.png").convert("RGBA").crop((0, 0, 145, 205))
    return (W.snow_cap(ojou_frame, OJOU_ROWS, in_tuft, 70),
            W.snow_cap(feiyu_frame, FEIYU_ROWS, lambda x, y: in_fin(x, y) or in_tail(x, y), 40))


def main():
    weathers = W.weathers(*snow_caps())
    for name, pieces in weathers.items():
        size = sum(map(len, pieces.values()))
        print(f"{name:7} pieces {size:5} chars", "OVER" if size > W.WEATHER_BUDGET else "")
    taken = {name for pieces in weathers.values() for name in re.findall(r"\.([A-Za-z][\w-]*)", pieces["style"])}
    scenes = {}
    print(f"{'':8}" + "".join(f"{w:>16}" for w in WEATHERS))
    for season in SEASONS:
        scenes[season], rows, colours = fit(season, weathers, taken)
        if rows != (OJOU_ROWS, FEIYU_ROWS):
            raise SystemExit(f"{season}: baked at {rows[0]}/{rows[1]} rows, but the snow on the heads is laid on the "
                             f"{OJOU_ROWS}/{FEIYU_ROWS} grid (snow_caps); lay it on each season's own grid first")
        if any(scenes[season].count(marker) != 1 for marker in MARKERS.values()):
            raise SystemExit(f"{season}: a marker is missing or doubled")
        cells = [compose(scenes[season], weathers[w]) for w in WEATHERS]
        print(f"{season:8}" + "".join(f"{len(c):>8}/{still(c):<7}" for c in cells),
              f"rows {rows[0]}/{rows[1]}, {colours} colours")
        if len(sys.argv) > 2:
            for w, c in zip(WEATHERS, cells):
                open(f"{sys.argv[2]}/{season}-{w}.svg", "w").write(c)
    print("each cell: source / still copy (the budget is", STILL_BUDGET, "and the engine takes up to 131072)")
    js = lambda value: json.dumps(value, ensure_ascii=False, indent=1)
    open(sys.argv[1], "w").write(
        "// Generated by source/gen_backdrop.py: the backdrop, one vector SVG moving with CSS animation, for\n"
        "// each season, and what each weather puts in at the markers. Do not edit by hand; regenerate it.\n"
        f"export const MARKERS = {js(MARKERS)}\n"
        f"export const SCENES = {js(scenes)}\n"
        f"export const WEATHER = {js(weathers)}\n")


if __name__ == "__main__":
    main()
