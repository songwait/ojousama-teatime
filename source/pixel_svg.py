#!/usr/bin/env python3
"""Pixel frames -> SVG paths, so a scene needs no embedded pictures (the desktop app blocks them).

Each pixel row is drawn as horizontal 1-unit strokes, one <path> per colour, biggest colours first. A
colour's stroke runs on across pixels that a later colour paints over, so runs are longer and fewer.

    from pixel_svg import layer, _load
"""
from PIL import Image


def _runs(pixels, cover=frozenset()):
    """pixels: {(x, y): '#rrggbb'} -> (colours in paint order, {colour: [(y, x, n), ...]}).

    A run of a colour may cross pixels of colours painted after it, and positions in `cover`, which
    something drawn later paints over."""
    count = {}
    for c in pixels.values():
        count[c] = count.get(c, 0) + 1
    order = sorted(count, key=lambda c: -count[c])
    rank = {c: i for i, c in enumerate(order)}
    rows = {}
    for (x, y), c in pixels.items():
        rows.setdefault(y, {})[x] = c
    out = {c: [] for c in order}
    for y in sorted(rows):
        row = rows[y]
        for c in order:
            r = rank[c]
            run = None
            for x in sorted(x for x, cc in row.items() if cc == c):
                gap = range(run[1] + run[2], x) if run else ()
                if run and all((k in row and rank[row[k]] > r) or (k, y) in cover for k in gap):
                    run = (y, run[1], x - run[1] + 1)
                else:
                    if run:
                        out[c].append(run)
                    run = (y, x, 1)
            if run:
                out[c].append(run)
    return order, out


def _path(runs):
    d = []
    px = py = None
    for y, x, n in sorted(runs):
        if px is None:
            d.append(f"M{x} {y}")
        else:
            rel = f"m{x - px} {y - py}"
            ab = f"M{x} {y}"
            d.append(rel if len(rel) <= len(ab) else ab)
        d.append(f"h{n}")
        px, py = x + n, y
    return "".join(d)


def layer(pixels, cover=frozenset()):
    order, runs = _runs(pixels, cover)
    return "".join(f'<path stroke="{c}" d="{_path(runs[c])}"/>' for c in order)


def _load(path, alpha_min=128):
    im = Image.open(path).convert("RGBA")
    px = im.load()
    W, H = im.size
    pix = {}
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a >= alpha_min:
                pix[(x, y)] = f"#{r:02x}{g:02x}{b:02x}"
    return pix, (W, H)
