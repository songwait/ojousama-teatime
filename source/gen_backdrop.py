#!/usr/bin/env python3
"""The backdrop: a seaside at dusk (night in dark mode) with the two of them, as one vector SVG that
moves with CSS animation.

大小姐 is four frames baked from the full-resolution strip (centre, sway right, centre, sway left),
cross-fading into each other while she breathes; 大肥鱼 is one full-resolution frame hopping twice in
continuous motion, squashing and stretching. Both are drawn with smoothed edges, so rows stay even at any size. Petals fall, stars, sea
glints and sparkles twinkle, and the sun's glow breathes. The plain markup is the first frame of
everything, so a person who asked for reduced motion sees a finished still picture.

It is one SVG because the desktop app animates only a backdrop's one root Svg: two stacked in a Box
drew, but held still. Everything is paths, since the app refuses embedded pictures and fonts, and the
whole stays under the engine's 131,072 characters. The mod moves and sizes the pair by rewriting
CAST_VARS (/ojou move, /ojou size).

usage: gen_backdrop.py <out.js> [<preview.svg>]
"""
import json
import random
import sys

from PIL import Image

import parts as P

# 大小姐's four poses: centre, sway right, centre, sway left; each fades into the next.
SWAY = '''.o2,.o3,.o4{opacity:0}
.o1,.o2,.o3,.o4{animation:2.4s linear infinite}
.o1{animation-name:o1}.o2{animation-name:o2}.o3{animation-name:o3}.o4{animation-name:o4}
@keyframes o1{0%,22%{opacity:1}28%,94%{opacity:0}100%{opacity:1}}
@keyframes o2{0%,22%{opacity:0}28%,47%{opacity:1}53%,100%{opacity:0}}
@keyframes o3{0%,47%{opacity:0}53%,72%{opacity:1}78%,100%{opacity:0}}
@keyframes o4{0%,72%{opacity:0}78%,94%{opacity:1}100%{opacity:0}}'''

# 大肥鱼 hops twice and rests, in continuous motion the browser draws at the screen's own rate: crouch,
# rise stretching, top out, fall, land squashing, recover; her shadow shrinks and fades while she is up.
HOP = '''.hop,.fysh{transform-box:fill-box;animation:3.2s infinite}
.hop{transform-origin:50% 100%;animation-name:hop}.fysh{transform-origin:center;animation-name:fysh}
@keyframes hop{0%,100%{transform:none}
4%,26%{transform:scale(1.08,.88);animation-timing-function:ease-out}
10%,32%{transform:translate(0,-40px) scale(.95,1.06)}
13%,35%{transform:translate(0,-46px);animation-timing-function:ease-in}
18%,40%{transform:scale(1.09,.89)}
23%,45%{transform:none}}
@keyframes fysh{0%,4%,18%,26%,40%,100%{transform:none;opacity:1}13%,35%{transform:scale(.62);opacity:.45}}'''

# 大小姐 breathes, slowly, under her four frames.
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


def frames_markup(shared, layers, prefix):
    return shared + "".join(f'<g class="{prefix}{i + 1}">{layer}</g>' for i, layer in enumerate(layers))


OJOU_ROWS = 170         # 大小姐's height in pixels, the most the length budget allows with four frames
FEIYU_ROWS = 100


def build():
    oj_frames, oj_size = P.hd_frames("frames/hd_ojou_strip.png", 284, 420, 4, rows=OJOU_ROWS, colours=32)
    oj_shared, oj_layers = P.split_frames(oj_frames, snap=130)
    (fy_frame,), fy_size = P.hd_frames("frames/feiyu3.png", 145, 205, 1, rows=FEIYU_ROWS, colours=24)
    fy_shared, fy_layers = P.split_frames([fy_frame])
    oj_w = oj_size[0] * P.OJ_H / oj_size[1]
    fy_w = fy_size[0] * P.FY_H / fy_size[1]
    return "".join([
        svg_open(), style(SCENERY, SWAY, BREATH, HOP), scenery(),
        '<g class="castg">', shadows(oj_w, fy_w),
        '<g class="breath">',
        P.pixel_group(P.OJ_X, P.OJ_Y, P.OJ_H, oj_size, frames_markup(oj_shared, oj_layers, "o"), crisp=False),
        '</g>',
        '<g class="hop">', P.pixel_group(0, 513 - P.FY_H, P.FY_H, fy_size, fy_shared + "".join(fy_layers), crisp=False), '</g>',
        '</g></svg>',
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
