#!/usr/bin/env python3
"""Pixel frames -> SVG paths, so a scene needs no embedded pictures (the desktop app blocks them).

Each pixel row is drawn as horizontal 1-unit strokes, one <path> per colour, biggest colours first. A
colour's stroke runs on across pixels that a later colour paints over, so runs are longer and fewer.
A colour's runs are drawn in whichever of a few orders writes shortest, each run either way.

    from pixel_svg import layer, _load
"""
import re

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


def _move(dx, dy, x, y):
    """The shorter of a relative and an absolute move; a minus sign needs no space before it."""
    rel = f"m{dx}{'' if dy < 0 else ' '}{dy}"
    ab = f"M{x}{'' if y < 0 else ' '}{y}"
    return rel if len(rel) <= len(ab) else ab


def _draw(seq):
    """[(y, start, step)] -> path data: move to each start, then a horizontal line `step` long."""
    d, px, py = [], None, None
    for y, start, step in seq:
        d.append(f"M{start} {y}" if px is None else _move(start - px, y - py, start, y))
        d.append(f"h{step}")
        px, py = start + step, y
    return "".join(d)


def _either_way(runs):
    """Runs in the order given, each drawn from whichever end the pen reaches more cheaply."""
    seq, px, py = [], None, None
    for y, x, n in runs:
        if px is not None:
            ahead, back = _move(x - px, y - py, x, y), _move(x + n - px, y - py, x + n, y)
            if len(back) < len(ahead) or (len(back) == len(ahead) and abs(x + n - px) < abs(x - px)):
                seq.append((y, x + n, -n))
                px, py = x, y
                continue
        seq.append((y, x, n))
        px, py = x + n, y
    return seq


def _nearest(runs, reach):
    """From the pen, the run within `reach` rows that is cheapest to reach next, either way round."""
    rows = {}
    for r in runs:
        rows.setdefault(r[0], []).append(r)
    left = set(runs)
    first = min(runs)
    seq = [first]
    px, py = first[1] + first[2], first[0]
    left.discard(first)
    while left:
        best = None
        for row in range(py - reach, py + reach + 1):
            for r in rows.get(row, ()):
                if r not in left:
                    continue
                y, x, n = r
                for start, step in ((x, n), (x + n, -n)):
                    key = (len(_move(start - px, y - py, start, y)) + len(str(step)), abs(start - px) + 2 * abs(y - py), y)
                    if best is None or key < best[0]:
                        best = (key, r, start, step)
        if best is None:
            r = min(left)
            best = (None, r, r[1], r[2])
        _, r, start, step = best
        seq.append((r[0], start, step))
        px, py = start + step, r[0]
        left.discard(r)
    return seq


def _path(runs):
    runs = sorted(runs)
    tries = [_either_way(runs)]
    for k in (2, 3, 4, 5, 6, 8, 10, 15, 20):
        tries.append(_either_way(sorted(runs, key=lambda r: (r[0] // k, r[1], r[0]))))
        tries.append(_either_way(sorted(runs, key=lambda r: (r[0] // k, r[1] if r[0] // k % 2 == 0 else -r[1], r[0]))))
    tries += [_nearest(runs, reach) for reach in (2, 4, 8)]
    return min((_draw(seq) for seq in tries), key=len)


def named_colours(markup, taken):
    """Every `stroke="#rrggbb"` in the markup -> a class of its own, the commonest colours getting the
    shortest names, and the CSS that gives each class its colour. `taken`: class names already in use."""
    count = {}
    for c in re.findall(r'stroke="(#[0-9a-f]{6})"', markup):
        count[c] = count.get(c, 0) + 1
    letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    names = [n for n in list(letters) + [a + b for a in letters for b in letters] if n not in taken]
    name = {c: names[i] for i, c in enumerate(sorted(count, key=lambda c: -count[c]))}
    markup = re.sub(r'stroke="(#[0-9a-f]{6})"', lambda m: f'class="{name[m.group(1)]}"', markup)
    return markup, "".join(f".{n}{{stroke:{c}}}" for c, n in name.items())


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
