"""What each weather adds to the backdrop, at the markers every season's scene carries (gen_backdrop.py
writes both into hooks/backdrop.js): CSS for the style, pieces behind the pair over the sea and sky,
pieces over the pair, and pieces on each head that move with it. A weather's pieces come to at most
WEATHER_BUDGET characters, and each holds by day and by night (dark mode).

Rain and snow are a few long dashed lines whose dashes run down them, not hundreds of drops. What shows
only in motion (ripples, breath) is hidden in the markup itself, so the still picture leaves it out.

The back and front pieces are on the 1600x900 canvas, except the parasol, which stands with the pair: it
sits in a group of class castg, in the cast box's units, drawn in smooth shapes like the sun and the moon. The head pieces are in each figure's frame
pixels (大小姐 284 by 420, 大肥鱼 145 by 205): gen_backdrop.py puts the head markers inside the face
groups, which are drawn at the frame's own resolution, so they fit whatever rows a season bakes at.
"""
import math
import random

from PIL import Image

import parts as P
from pixel_svg import layer

WEATHER_BUDGET = 2500
CANOPY_BOTTOM = -50           # the hem's ends, in the cast box's units: a span of pole over the heads
CANOPY_TOP = -225             # the crown
CANOPY_WIDTH = 500            # wide enough to cover both heads
CANOPY_X = 220                # over the gap between them
PANELS = 8
POLE_FOOT = 470               # where the pole goes into the sand, behind 大小姐's skirt


def dashes(n, x0, step, dx, period, seed):
    """`n` parallel lines from above the canvas to below it, `step` apart from `x0`, each `dx` across on
    its way down, each starting at its own point of a dash pattern `period` long so the dashes do not
    line up across them."""
    random.seed(seed)
    return "".join(f"M{x0 + i * step + random.randint(-9, 9)} {-20 - random.randrange(period)}l{dx} 1100"
                   for i in range(n))


def parasol():
    """A beach parasol over both heads: eight panels, coral and cream, from the crown to a scalloped hem
    that bows towards the viewer, lit from the upper left, and its pole a line down into the sand behind
    them (its foot hidden by her skirt)."""
    hem = [(CANOPY_X - CANOPY_WIDTH / 2 + CANOPY_WIDTH * i / PANELS,
            CANOPY_BOTTOM + 26 * math.sin(math.pi * i / PANELS)) for i in range(PANELS + 1)]
    # A rib from the crown out and down to the hem: flat at the crown, steep at the rim.
    rib = lambda x, y: (CANOPY_X + (x - CANOPY_X) * .5, CANOPY_TOP + 8, x - (x - CANOPY_X) * .05, y - 70)
    n = lambda *v: " ".join(f"{c:.0f}" for c in v)
    crown = f"M{CANOPY_X} {CANOPY_TOP}"
    down = lambda i: "C" + n(*rib(*hem[i]), *hem[i])
    up = lambda i: "C" + n(*rib(*hem[i])[2:], *rib(*hem[i])[:2], CANOPY_X, CANOPY_TOP)
    scallop = lambda i: "Q" + n((hem[i][0] + hem[i + 1][0]) / 2, (hem[i][1] + hem[i + 1][1]) / 2 + 14, *hem[i + 1])
    coral = "".join(crown + down(i) + scallop(i) + up(i + 1) for i in range(0, PANELS, 2))
    whole = crown + down(0) + "".join(scallop(i) for i in range(PANELS)) + up(PANELS)
    # The cream canopy whole and the coral panels over it, each lit from the upper left.
    light = lambda id, top, bottom: (f'<linearGradient id="{id}" x2="1" y2="1"><stop stop-color="{top}"/>'
                                     f'<stop offset="1" stop-color="{bottom}"/></linearGradient>')
    return ('<g class="castg">' + light("pgc", "#fffaf2", "#e2c3ae") + light("pgr", "#f59c88", "#c25a4c")
            + f'<path d="M{CANOPY_X} {CANOPY_BOTTOM + 20}V{POLE_FOOT}" stroke="#7d6152" stroke-width="5"/>'
            '<g stroke="#9c5249" stroke-width="2.5" stroke-linejoin="round">'
            f'<path fill="url(#pgc)" d="{whole}"/><path fill="url(#pgr)" d="{coral}"/></g>'
            f'<circle cx="{CANOPY_X}" cy="{CANOPY_TOP}" r="6" fill="#9c5249"/></g>')


def snow_cap(frame, rows, skip, crown):
    """The snow on a head: white along the top of its outline, two rows deep where the top is flat
    enough to hold it and three in a few lumps, on a grid `rows` tall; `skip` leaves out what moves on
    its own (the tuft, the fin) and only tops above `crown` (frame rows) count. As markup in the frame's
    pixels."""
    k = rows / frame.height
    small = frame.resize((round(frame.width * k), rows), Image.LANCZOS)
    a = small.getchannel("A").load()
    tops = {}
    for x in range(small.width):
        y = next((y for y in range(rows) if a[x, y] >= 140 and not skip((x + .5) / k, (y + .5) / k)), None)
        if y is not None and y < crown * k:
            tops[x] = y
    flat = [x for x, y in tops.items() if all(abs(tops.get(x + d, y + 9) - y) <= 2 for d in (-1, 1))]
    # Only stretches of three columns or more: no specks on the tips of petals.
    held = [x for x in flat if any(all(x + d + i in flat for i in range(3)) for d in (-2, -1, 0))]
    snow = {}
    for x in held:
        for d in range(-2 if x % 9 in (3, 4) else -1, 1):
            snow[(x, tops[x] + d)] = "#ffffff"
    sx, sy = frame.width / small.width, frame.height / rows
    return f'<g transform="translate(0 {P.f(sy / 2 - .5)}) scale({P.f(sx)} {P.f(sy)})">{layer(snow)}</g>'


def puff(d, delay=""):
    """A breath at a mouth, in the frame's pixels: a few round blots of white, now and then; hidden but in
    motion."""
    style = f' style="animation-delay:{delay}s"' if delay else ""
    return f'<path class="steam pf" opacity="0"{style} d="{d}"/>'


DARK = "@media (prefers-color-scheme:dark){"

# Clouds: soft grey banks drifting slowly back and forth, the light dimmer, the sun behind them.
CLOUDY = {
    "style": (".sun,.glint,.sp{animation:none;opacity:.3}.wd{fill:#5a5070;opacity:.18}.wc{stop-color:#e6dae4}"
              ".cl{animation:cl 80s ease-in-out infinite alternate}.c2{animation-duration:110s;animation-delay:-50s}"
              "@keyframes cl{to{transform:translateX(180px)}}"
              + DARK + ".wd{fill:#05061a;opacity:.2}.wc{stop-color:#4a4c70}.tw{animation:none;opacity:.3}"
              "circle.night{opacity:.5}}"),
    "back": ('<radialGradient id="wcg"><stop class="wc" offset=".3" stop-opacity=".75"/>'
             '<stop class="wc" offset="1" stop-opacity="0"/></radialGradient>'
             '<rect class="wd" width="1600" height="900"/>'
             '<g class="cl" fill="url(#wcg)">'
             '<ellipse cx="250" cy="430" rx="340" ry="70"/><ellipse cx="190" cy="390" rx="150" ry="70"/>'
             '<ellipse cx="330" cy="380" rx="130" ry="60"/>'
             '<ellipse cx="1000" cy="250" rx="320" ry="64"/><ellipse cx="960" cy="215" rx="140" ry="62"/>'
             '<ellipse cx="1080" cy="220" rx="110" ry="50"/></g>'
             '<g class="cl c2" fill="url(#wcg)">'
             '<ellipse cx="620" cy="110" rx="300" ry="56"/><ellipse cx="580" cy="80" rx="120" ry="50"/>'
             '<ellipse cx="1420" cy="390" rx="320" ry="64"/><ellipse cx="1380" cy="350" rx="130" ry="58"/>'
             '<ellipse cx="1500" cy="356" rx="100" ry="45"/><ellipse cx="560" cy="560" rx="380" ry="50"/></g>'),
    "front": '<rect class="wd" width="1600" height="900" opacity=".35"/>',
    "ojouHead": "",
    "feiyuHead": "",
}

# Wind: every sway wider and quicker (--w, --v), what falls falls faster and slants more (gen_backdrop.py
# reads both), and gusts blow across from the right.
WINDY = {
    "style": (":root{--w:1.8;--v:.7}.wl{fill:none;stroke:#fff6ee;stroke-width:1.8;stroke-linecap:round;"
              "stroke-dasharray:220 1000;animation:wl 3.2s linear infinite}"
              "@keyframes wl{from{stroke-dashoffset:1220}to{stroke-dashoffset:0}}"
              + DARK + ".wl{stroke:#c4d0f8}}"),
    "back": ('<g class="wl" opacity=".5">'
             '<path d="M1640 170c-160-44-320 40-480 0s-300-40-460 8"/>'
             '<path style="animation-delay:-1.3s" d="M1300 420c-150-38-300 34-450 0s-300-34-450 8"/>'
             '<path style="animation-delay:-2.4s" d="M1660 600c-170-40-340 36-510 0s-320-36-480 8"/>'
             '<path style="animation-delay:-.6s" d="M900 300c-140-34-280 30-420 0s-260-30-420 8"/>'
             '<path style="animation-delay:-2.9s" d="M760 700c-130-32-260 28-390 0s-240-28-400 6"/></g>'),
    "front": ('<g class="wl" opacity=".35">'
              '<path style="animation-delay:-1.8s" d="M1700 820c-180-40-360 36-540 0s-340-36-520 8"/></g>'),
    "ojouHead": "",
    "feiyuHead": "",
}

# Rain: two depths of slanting rain behind the pair, rings spreading on the sea, the light dim and blue,
# and a beach parasol over both of them.
RAIN_PERIOD = 150
RAIN = {
    "style": (".sun,.sp,.glint{display:none}.wr{fill:#2e3c6a;opacity:.26}"
              f".rn{{fill:none;stroke:#e4ecff;stroke-width:1.8;stroke-dasharray:30 {RAIN_PERIOD - 30};"
              "animation:rn .45s linear infinite;opacity:.6}"
              f".r2{{stroke-width:1.2;stroke-dasharray:16 {RAIN_PERIOD - 16};animation-duration:.7s;opacity:.4}}"
              f"@keyframes rn{{to{{stroke-dashoffset:-{RAIN_PERIOD}}}}}"
              ".rp{fill:none;stroke:#eef2ff;stroke-width:1.5;transform-box:fill-box;transform-origin:center;"
              "animation-name:rp;animation-iteration-count:infinite}"
              "@keyframes rp{0%{transform:scale(.2);opacity:0}15%{opacity:.7}100%{transform:scale(1.6);opacity:0}}"
              + DARK + ".wr{fill:#02041a;opacity:.28}.rn{stroke:#a4b4e4}.rp{stroke:#9aaad8}.tw,circle.night{display:none}}"),
    "back": ('<rect class="wr" width="1600" height="900"/>'
             '<path class="rn r2" d="' + dashes(14, 20, 136, -280, RAIN_PERIOD, 3) + '"/>'
             '<path class="rn" d="' + dashes(11, 60, 170, -320, RAIN_PERIOD, 4) + '"/>'
             + "".join(f'<ellipse class="rp a{i + 1}" cx="{x}" cy="{y}" rx="20" ry="4" opacity="0"/>'
                       for i, (x, y) in enumerate([(420, 600), (1080, 585), (760, 650)]))),
    "front": '<rect class="wr" width="1600" height="900" opacity=".3"/>',
    "ojouHead": "",
    "feiyuHead": "",
}

SNOW_PERIOD = 160


def snow(ojou_cap, feiyu_cap):
    """Snow: big flakes falling at two depths and a few nearer still, swaying, a layer of it on the
    ground, cold light, snow on both heads and their breath white now and then."""
    return {
        "style": (".sun,.glint,.sp{display:none}.ws{fill:#d4e2f6;opacity:.22}.wg{stop-color:#f6f9ff}"
                  f".sn{{fill:none;stroke:#ffffff;stroke-linecap:round;stroke-width:6;stroke-dasharray:0 {SNOW_PERIOD};"
                  "animation:sn 10s linear infinite}.n2{stroke-width:3.5;animation-duration:16s;opacity:.7}"
                  f".n3{{stroke-width:10;stroke-dasharray:0 {SNOW_PERIOD * 2};animation-duration:7s;opacity:.85}}"
                  f"@keyframes sn{{to{{stroke-dashoffset:-{SNOW_PERIOD * 2}}}}}"
                  ".sw{animation:sw 6s ease-in-out infinite alternate}@keyframes sw{to{transform:translateX(44px)}}"
                  ".pf{stroke-width:5;animation:pf 4.6s ease-out infinite}"
                  "@keyframes pf{0%,56%{opacity:0;transform:scale(.4)}66%{opacity:.9}100%{opacity:0;transform:translateY(-8px) scale(1.3)}}"
                  + DARK + ".ws{fill:#1a2650;opacity:.2}.wg{stop-color:#8894c0}.sn{stroke:#dce4ff}.tw,circle.night{display:none}}"),
        "back": ('<linearGradient id="wsg" x2="0" y2="1"><stop class="wg" offset="0" stop-opacity="0"/>'
                 '<stop class="wg" offset=".5" stop-opacity=".85"/></linearGradient>'
                 '<rect class="ws" width="1600" height="900"/>'
                 '<rect y="690" width="1600" height="210" fill="url(#wsg)"/>'
                 '<g class="sw"><path class="sn n2" d="' + dashes(15, 0, 120, -120, SNOW_PERIOD, 5) + '"/>'
                 '<path class="sn" style="animation-delay:-2s" d="' + dashes(11, 40, 165, -160, SNOW_PERIOD, 6) + '"/></g>'),
        "front": ('<g class="sw"><path class="sn n3" d="'
                  + dashes(5, 140, 340, -150, SNOW_PERIOD * 2, 7) + '"/></g>'),
        "ojouHead": ojou_cap + puff("M125 141h-3m-3 3h-3m-1-5h-2"),
        "feiyuHead": feiyu_cap + puff("M101 74h2m3-3h1m3 3h1", -2.3),
    }


# Fog: haze over the distance, and two banks drifting slowly against each other, the far one over the
# horizon, the near one low over the pair.
FOG = {
    "style": (".sun{animation:none;opacity:.4}.glint,.sp{animation:none;opacity:.15}.wh{fill:#efe4ec;opacity:.22}"
              ".wf{stop-color:#f6eef2}.fg{animation:fg 46s ease-in-out infinite alternate}"
              ".f2{animation-duration:64s;animation-direction:alternate-reverse}"
              "@keyframes fg{from{transform:translateX(-140px)}to{transform:translateX(140px)}}"
              + DARK + ".wh{fill:#3c4468;opacity:.3}.wf{stop-color:#4c5478}.tw{display:none}circle.night{opacity:.25}}"),
    "back": ('<radialGradient id="wfg"><stop class="wf" offset=".2" stop-opacity=".8"/>'
             '<stop class="wf" offset="1" stop-opacity="0"/></radialGradient>'
             '<rect class="wh" width="1600" height="900"/>'
             '<g class="fg" fill="url(#wfg)"><ellipse cx="80" cy="560" rx="560" ry="110"/>'
             '<ellipse cx="760" cy="520" rx="600" ry="120"/><ellipse cx="1480" cy="570" rx="560" ry="110"/></g>'),
    "front": ('<g class="fg f2" fill="url(#wfg)" opacity=".55"><ellipse cx="-80" cy="860" rx="620" ry="120"/>'
              '<ellipse cx="760" cy="900" rx="640" ry="130"/><ellipse cx="1600" cy="850" rx="600" ry="120"/></g>'),
    "ojouHead": "",
    "feiyuHead": "",
}


def weathers(ojou_cap, feiyu_cap):
    """Each weather's pieces, given the snow on each head (gen_backdrop.py works it out from the frames)."""
    clear = dict.fromkeys(("style", "back", "front", "ojouHead", "feiyuHead"), "")
    rain = dict(RAIN, back=RAIN["back"] + parasol())
    return {"clear": clear, "cloudy": CLOUDY, "windy": WINDY, "rain": rain, "snow": snow(ojou_cap, feiyu_cap), "fog": FOG}
