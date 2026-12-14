import { expect, test } from 'claude-code/testing'

import { pairAt, SCENE_NAME } from './actions.js'
import { MARKERS, SCENES, WEATHER } from './backdrop.js'
import { pokeLine } from './talk.js'
import { GLASS, PANE, PLUGIN, RUN, sceneName, SKY, START, stubs } from './test-kit.js'
import { dress, SEASONS, WEATHERS } from './weather.js'

// The two scenes: the backdrop behind the conversation, in the season's clothes with the weather laid
// in, leaves (or petals, flakes, drops) falling from the pointer and a line from whichever of the pair
// is clicked; and the stage in a side pane.

type Drawn = { type: string; props?: Record<string, unknown>; children?: Drawn[] }

// The engine takes an Svg shorter than this; each scene's still copy keeps this much under it.
const SVG_LIMIT = 131_072
const STILL_BUDGET = 129_500
const PIECES_BUDGET = 2_500
const PLACED = /--m:[0-9.]+;--s:[0-9.]+/

const backdrop = (scene: string, surface: 'desktop' | 'mobile' = 'desktop') => ({
  plugin: PLUGIN,
  component: 'Backdrop' as const,
  requestId: 'backdrop',
  surface,
  props: { scene, plugin: PLUGIN, glass: GLASS },
})

// The copy written under Reduce Motion spells each self-closing tag out in full and each colour as
// rgb(r, g, b) (source/gen_backdrop.py's `still` reckons it the same way).
function stillLength(source: string): number {
  const closings = [...source.matchAll(/<([a-zA-Z]+)[^<>]*\/>/g)].reduce((sum, m) => sum + (m[1] ?? '').length + 3, 0)

  return source.length + closings + 10 * (source.match(/#[0-9a-fA-F]{6}\b/g)?.length ?? 0)
}

// What shows only in motion: closed eyes, the legs bent in the air, steam over the cup, breath in the
// cold and rings on the sea in the rain.
const MOVING = /<[a-zA-Z]+\b[^>]*\bclass="(?:blink|air|steam|rp)\b[^"]*"[^>]*>/g

// What is wrong with one drawn scene: too long, a marker left, a sway with nothing in it, or something
// of the motion showing in the still picture.
function problemsOf(name: string, source: string): string[] {
  const moving = source.match(MOVING) ?? []

  return [
    source.length < SVG_LIMIT ? '' : `${name}: ${source.length} long`,
    stillLength(source) <= STILL_BUDGET ? '' : `${name}: still copy ${stillLength(source)} long`,
    ...Object.values(MARKERS).filter(marker => source.includes(marker)).map(marker => `${name}: ${marker} left`),
    /<g class="(tx|kx|ky)"[^>]*><\/g>/.test(source) ? `${name}: an empty sway` : '',
    moving.length >= 5 ? '' : `${name}: ${moving.length} parts in motion`,
    ...moving.filter(tag => !tag.includes('opacity="0"')).map(tag => `${name}: shows ${tag}`),
  ].filter(problem => problem !== '')
}

test('the backdrop draws the season and the weather its scene names, placed by it, under the falling leaves', async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const ui = await $.ui.mount(backdrop('ojou-seaside-m40-s35-winter-snow'))
  const drawn = (await ui.drawn()) as Drawn
  const svg = drawn.children?.[0]
  const source = String(svg?.props?.source)

  expect(drawn).toMatchObject({ type: 'Shader', props: { module: 'hooks/leaves.ts', values: { season: 3, weather: 4 } } })
  expect(drawn.children?.length).toBe(1)
  expect(svg).toMatchObject({ type: 'Svg', props: { isInteractive: true } })
  expect(String(svg?.props?.alt)).toContain('冬天下雪的海边')
  expect(source).toBe(dress(SCENES.winter, WEATHER.snow, MARKERS).replace(PLACED, '--m:0.4;--s:0.35'))
  expect(source).toContain('@keyframes')
  await ui.unmount()

  const spring = await $.ui.mount(backdrop('ojou-seaside-m22-s20-spring-rain'))
  const rainy = (await spring.drawn()) as Drawn

  expect(rainy).toMatchObject({ type: 'Shader', props: { values: { season: 0, weather: 3 } } })
  expect(String(rainy.children?.[0]?.props?.alt)).toContain('春天下雨的海边')
  expect(String(rainy.children?.[0]?.props?.alt)).toContain('沙滩伞')
  await spring.unmount()
})

test('every season under every weather fits, its still copy too, with no marker left and the pair at rest', async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const problems = WEATHERS.map(weather => [weather, Object.values(WEATHER[weather]).join('').length] as const)
    .filter(([, length]) => length > PIECES_BUDGET)
    .map(([weather, length]) => `${weather}: pieces ${length} long`)

  for (const season of SEASONS) {
    for (const weather of WEATHERS) {
      const ui = await $.ui.mount(backdrop(sceneName(22, 20, { season, weather })))

      problems.push(...problemsOf(`${season}-${weather}`, String(((await ui.drawn()) as Drawn).children?.[0]?.props?.source)))
      await ui.unmount()
    }
  }

  expect(problems).toEqual([])
})

test("a scene named without the sky, as an earlier version's, shows the sky of now", async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const ui = await $.ui.mount(backdrop('ojou-seaside-m22-s20'))
  const source = String(((await ui.drawn()) as Drawn).children?.[0]?.props?.source)

  expect(source).toBe(dress(SCENES[SKY.season], WEATHER[SKY.weather], MARKERS).replace(PLACED, '--m:0.22;--s:0.2'))
  await ui.unmount()
})

test('with the leaves off, or on a phone, the backdrop is the Svg alone', async ($, on) => {
  const { store } = stubs(on)
  await $.session.start(START)

  const phone = await $.ui.mount(backdrop(sceneName(22, 20), 'mobile'))
  expect(await phone.drawn()).toMatchObject({ type: 'Svg' })
  await phone.unmount()

  await $.command.run({ ...RUN, command: 'ojou', args: 'leaves off' })
  expect(store.get('leaves')).toBe(false)

  const desk = await $.ui.mount(backdrop(sceneName(22, 20)))
  expect(await desk.drawn()).toMatchObject({ type: 'Svg', props: { isInteractive: true } })
  await desk.unmount()
})

test("another plugin's backdrop is left to it", async $ => {
  const ui = await $.ui.mount({ ...backdrop('lagoon'), props: { scene: 'lagoon', plugin: 'someone-else', glass: false } })

  expect(await ui.drawn()).toMatchObject({ type: 'engine' })
})

test('a click on the pair is told apart from one beside it, and each of them answers', () => {
  // At move 22, size 20 the pair's box spans about 0.22 to 0.33 across, 0.72 to 0.92 down.
  const named = SCENE_NAME.exec('ojou-seaside-m22-s20-autumn-windy')!

  expect(pairAt(named, 0.6, 0.7)).toBe(undefined)
  expect(pairAt(named, 0.3, 0.5)).toBe(undefined)
  expect(pairAt(named, 0.3, 0.84)).toBe('ojou')
  expect(pairAt(named, 0.235, 0.88)).toBe('feiyu')
  expect(pairAt(SCENE_NAME.exec('ojou-seaside-m22-s20')!, 0.3, 0.84)).toBe('ojou')
  expect(SCENE_NAME.exec('ojou-seaside-m22-s20-autumn-hail')).toBe(null)
  expect(pokeLine('ojou', 1).startsWith('大小姐：')).toBe(true)
  expect(pokeLine('feiyu', 4).startsWith('大肥鱼：')).toBe(true)
})

test('/ojou pane opens the stage, drawn framed and sized to the pane; /ojou pane off closes it', async ($, on) => {
  const { store } = stubs(on)

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'pane' }))).toContain('已打开')
  expect(store.get('pane')).toBe(true)

  const ui = await $.ui.mount({
    plugin: PLUGIN,
    component: 'Pane',
    requestId: 'ojou-stage',
    surface: 'desktop',
    props: { ...PANE, title: '大小姐和大肥鱼', scroll: { offset: 0, bodyRows: 40 } },
  })
  const props = (await ui.find({ type: 'Svg' }))?.props as { width: number; height: number; isInteractive?: boolean }

  expect(props.width).toBe(360)
  expect(props.isInteractive).toBe(true)
  expect(props.height > props.width).toBe(true)
  await ui.unmount()

  await $.command.run({ ...RUN, command: 'ojou', args: 'pane off' })
  expect(store.get('pane')).toBe(false)
})
