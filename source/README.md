# source

How the pictures in `hooks/` were made, and how to make them again. The desktop app shows neither
embedded images in an SVG nor image backdrops, so every picture the mod draws is vector: the
characters are pixel frames turned into one stroke path per colour, each colour's strokes running on
under the colours painted after it. Before that, each row picks its pixels' colours from the palette
so it changes colour as seldom as it can without straying far from the picture (`parts.bake`): fewer,
longer strokes. Each colour's strokes are drawn in whichever of a few orders writes shortest, and
the backdrop names each colour once, as a CSS class.

## What is here

| Path | What it is |
| --- | --- |
| `prompts/` | The image-model prompts: the dusk and night illustrations (also used as the character reference), the two frame sheets, the empty promenade |
| `sheets/` | The generated pictures used: `ojou_sheet1.png` (大小姐, four idle frames), `feiyu_sheet1.png` (大肥鱼, four hop frames), `empty1.png` (the promenade with no one on it, the backdrop's colours) |
| `aseprite/` | Aseprite files: `*.src.aseprite` the frames split and aligned from the sheets, `*.aseprite` the fine-pixel versions (150 and 94 rows) with the head locked across frames, and their palettes |
| `pixel/` | Those fine-pixel frames exported as PNG |
| `frames/` | Full-resolution frames with the head locked: `hd_ojou_strip.png` (four frames), `ojou.png` and `feiyu3.png` (smaller strips, for the avatars) |
| `hd_lock.py` | Locks the head and props across full-resolution frames (exported from the `*.src.aseprite` files as `hd_<name>_<n>.png`) and packs a strip |
| `pixel_svg.py`, `parts.py` | Shared pieces: pixels to SVG paths, the backdrop's placement CSS, drawing helpers |
| `gen_backdrop.py` | Writes `hooks/backdrop.js`: the backdrop moving with CSS. 大小姐 at 205 rows in horizontal bands, each shifted and skewed about its top edge so the bands always meet: a wave down the skirt, a lean, a head tilt, the tuft and the tassels swinging, the hair beside her body bowing between the neck and the waist, steam over the cup; 大肥鱼 at 140 rows hopping, her tail and hood fin skewed about their roots, her legs those of her third frame, bent, while she is in the air. Each face is drawn again at its frame's full resolution (420 and 205 rows). Both baked from `frames/` |
| `gen_stage.py` | Writes `hooks/stage.js`: the side pane's portrait stage, animated with SMIL, the pair baked from the full-resolution frames (大小姐 150 rows, four cross-fading frames; 大肥鱼 90 rows) with smoothed edges |
| `gen_mini.py` | Writes `hooks/mini.js`: the two avatars |

## Regenerating

Python 3 with Pillow:

```bash
cd source
python3 gen_backdrop.py ../hooks/backdrop.js
python3 gen_stage.py ../hooks/stage.js
python3 gen_mini.py . ../hooks/mini.js
```

Each SVG must stay under 131,072 characters (the app's limit for one `Svg`); the scripts print the size.

## What the desktop app does

- Since Claude Code 2.1.335 a backdrop's one root `Svg`, framed (`isInteractive`), runs CSS animation.
  Two SVGs stacked in a Box both draw but hold still, so the backdrop is one SVG. Before 2.1.335 the
  backdrop was drawn as a still picture.
- Embedded `data:` images in the SVG are dropped, in the backdrop and in panes; image backdrops
  (JPEG, PNG, animated PNG) and a Markdown picture did not show.
- In a side pane, a framed SVG runs SMIL animation: that is the stage.
- A backdrop's Svg can sit under one `Shader` (`hooks/leaves.ts`), which the app plays on the GPU
  and feeds the pointer anywhere in the window, over the app too. The leaves are drawn in the
  backdrop, so over the conversation they show through its glass, and straight onto the picture
  (`into: scene`), so the shader keeps no full-window layer of its own.
- The app shows the Svg alone when the shader fails, runs too slowly or is not played, and a hook
  cannot tell which the person got. So the pair's motion lives in the Svg's CSS, and the shader
  only adds the leaves.
- When a backdrop is shown still (reduced motion, or held still), the app writes its markup out again
  (tags spelled out, colours as `rgb()`), and leaves it out past 131,072 characters. The backdrop's
  rewrite comes to about 127,300 (`hooks/scenes.test.tsx` estimates it).
