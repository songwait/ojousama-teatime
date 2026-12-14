import { expect, test } from 'claude-code/testing'

import { PANE, PLUGIN, sceneOf, START, stubs } from './test-kit.js'

// The settings pane: a button for every choice, the current one marked, and each press doing what the
// matching /ojou command does.

const pane = {
  plugin: PLUGIN,
  component: 'Pane' as const,
  requestId: 'ojou-settings',
  surface: 'desktop' as const,
  props: { ...PANE, title: '下午茶设置' },
}

test('the pane has a button for every choice and marks the current ones', async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const ui = await $.ui.mount(pane)
  const keys = (await ui.findAll({ type: 'Button' })).map(button => button.key)

  expect(keys).toEqual([
    'look-live', 'look-off', 'ripple-on', 'ripple-off', 'move-down', 'move-up', 'size-down', 'size-up',
    'pane-on', 'pane-off', 'deco-on', 'deco-off', 'voice-on', 'voice-off',
  ])
  expect((await ui.find({ type: 'Button', key: 'look-live' }))?.props?.variant).toBe('primary')
  expect((await ui.find({ type: 'Button', key: 'voice-off' }))?.props?.variant).toBe('primary')
  await ui.unmount()
})

test('a press stores the choice, applies it, says so, and the pane marks it', async ($, on) => {
  const { store, sets, toasts, opened, cleared } = stubs(on)
  await $.session.start(START)
  const ui = await $.ui.mount(pane)
  const variantOf = async (key: string) => (await ui.find({ type: 'Button', key }))?.props?.variant

  await $.ui.press({ plugin: PLUGIN, key: 'ripple-off' })
  expect(store.get('ripple')).toBe(false)
  expect(toasts.at(-1)).toContain('涟漪已关闭')
  expect(await variantOf('ripple-off')).toBe('primary')

  await $.ui.press({ plugin: PLUGIN, key: 'move-up' })
  expect(store.get('move')).toBe(27)
  expect(sceneOf(sets.at(-1))).toBe('ojou-seaside-m27-s20')

  await $.ui.press({ plugin: PLUGIN, key: 'size-down' })
  expect(store.get('size')).toBe(15)

  await $.ui.press({ plugin: PLUGIN, key: 'pane-on' })
  expect(opened).toContain('ojou-stage')

  await $.ui.press({ plugin: PLUGIN, key: 'voice-on' })
  expect(store.get('voice')).toBe(true)

  await $.ui.press({ plugin: PLUGIN, key: 'look-off' })
  expect(cleared()).toBe(1)
  expect(await variantOf('look-off')).toBe('primary')
  await ui.unmount()
})
