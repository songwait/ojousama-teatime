import { expect, test } from 'claude-code/testing'

import { pairAt, SCENE_NAME } from './actions.js'
import { pokeLine } from './talk.js'
import { GLASS, PANE, PLUGIN, RUN, START, stubs } from './test-kit.js'

// The two scenes: the backdrop behind the conversation, with leaves falling from the pointer and a line from
// whichever of the pair is clicked; and the stage in a side pane.

type Drawn = { type: string; props?: Record<string, unknown>; children?: Drawn[] }

const backdrop = (scene: string, surface: 'desktop' | 'mobile' = 'desktop') => ({
  plugin: PLUGIN,
  component: 'Backdrop' as const,
  requestId: 'backdrop',
  surface,
  props: { scene, plugin: PLUGIN, glass: GLASS },
})

test('the backdrop draws the moving seaside placed by its scene, under the leaves', async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const ui = await $.ui.mount(backdrop('ojou-seaside-m40-s35'))
  const drawn = (await ui.drawn()) as Drawn
  const svg = drawn.children?.[0]
  const source = String(svg?.props?.source)

  expect(drawn).toMatchObject({ type: 'Shader', props: { module: 'hooks/leaves.ts' } })
  expect(drawn.children?.length).toBe(1)
  expect(svg).toMatchObject({ type: 'Svg', props: { isInteractive: true } })
  expect(source).toContain('--m:0.4;--s:0.35')
  expect(source).toContain('@keyframes')
  expect(source.length < 131072).toBe(true)
  await ui.unmount()
})

test('the still copy written under Reduce Motion fits too, and shows the pair at rest', async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const ui = await $.ui.mount(backdrop('ojou-seaside-m22-s20'))
  const source = String(((await ui.drawn()) as Drawn).children?.[0]?.props?.source)
  // The copy spells each self-closing tag out in full and each colour as rgb(r, g, b).
  const closings = [...source.matchAll(/<([a-zA-Z]+)[^<>]*\/>/g)].reduce((sum, m) => sum + (m[1] ?? '').length + 3, 0)
  const colours = source.match(/#[0-9a-fA-F]{6}\b/g)?.length ?? 0
  // What shows only in motion: closed eyes, the legs bent in the air, the steam over the cup.
  const moving = source.match(/<(g|path) class="(blink|air|steam)[^"]*"[^>]*>/g) ?? []

  expect(source.length + closings + 10 * colours < 131072).toBe(true)
  // Every swaying part has something in it to sway.
  expect(source).not.toMatch(/<g class="(tx|kx|ky)"[^>]*><\/g>/)
  expect(moving.length).toBe(5)
  expect(moving.every(tag => tag.includes('opacity="0"'))).toBe(true)
  await ui.unmount()
})

test('with the leaves off, or on a phone, the backdrop is the Svg alone', async ($, on) => {
  const { store } = stubs(on)
  await $.session.start(START)

  const phone = await $.ui.mount(backdrop('ojou-seaside-m22-s20', 'mobile'))
  expect(await phone.drawn()).toMatchObject({ type: 'Svg' })
  await phone.unmount()

  await $.command.run({ ...RUN, command: 'ojou', args: 'leaves off' })
  expect(store.get('leaves')).toBe(false)

  const desk = await $.ui.mount(backdrop('ojou-seaside-m22-s20'))
  expect(await desk.drawn()).toMatchObject({ type: 'Svg', props: { isInteractive: true } })
  await desk.unmount()
})

test("another plugin's backdrop is left to it", async $ => {
  const ui = await $.ui.mount({ ...backdrop('lagoon'), props: { scene: 'lagoon', plugin: 'someone-else', glass: false } })

  expect(await ui.drawn()).toMatchObject({ type: 'engine' })
})

test('a click on the pair is told apart from one beside it, and each of them answers', () => {
  // At move 22, size 20 the pair's box spans about 0.22 to 0.33 across, 0.72 to 0.92 down.
  const named = SCENE_NAME.exec('ojou-seaside-m22-s20')!

  expect(pairAt(named, 0.6, 0.7)).toBe(undefined)
  expect(pairAt(named, 0.3, 0.5)).toBe(undefined)
  expect(pairAt(named, 0.3, 0.84)).toBe('ojou')
  expect(pairAt(named, 0.235, 0.88)).toBe('feiyu')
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
