import { expect, test } from 'claude-code/testing'

import { PANE, PLUGIN, sceneName, sceneOf, SKY, START, stubs } from './test-kit.js'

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
    'look-live', 'look-off',
    'season-auto', 'season-spring', 'season-summer', 'season-autumn', 'season-winter',
    'weather-auto', 'weather-clear', 'weather-cloudy', 'weather-windy', 'weather-rain', 'weather-snow', 'weather-fog',
    'leaves-on', 'leaves-off', 'move-down', 'move-up', 'size-down', 'size-up',
    'pane-on', 'pane-off', 'deco-on', 'deco-off', 'voice-on', 'voice-off',
  ])

  for (const key of ['look-live', 'season-auto', 'weather-auto', 'voice-off']) {
    expect((await ui.find({ type: 'Button', key }))?.props?.variant).toBe('primary')
  }

  expect(JSON.stringify(await ui.drawn())).toContain('现在是秋天')
  await ui.unmount()
})

test('a press stores the choice, applies it, says so, and the pane marks it', async ($, on) => {
  const { store, sets, toasts, opened, cleared } = stubs(on)
  await $.session.start(START)
  const ui = await $.ui.mount(pane)
  const variantOf = async (key: string) => (await ui.find({ type: 'Button', key }))?.props?.variant

  await $.ui.press({ plugin: PLUGIN, key: 'leaves-off' })
  expect(store.get('leaves')).toBe(false)
  expect(toasts.at(-1)).toContain('落叶已关闭')
  expect(await variantOf('leaves-off')).toBe('primary')

  await $.ui.press({ plugin: PLUGIN, key: 'move-up' })
  expect(store.get('move')).toBe(27)
  expect(sceneOf(sets.at(-1))).toBe(sceneName(27, 20))

  await $.ui.press({ plugin: PLUGIN, key: 'weather-snow' })
  expect(store.get('weather')).toBe('snow')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(27, 20, { season: SKY.season, weather: 'snow' }))
  expect(await variantOf('weather-snow')).toBe('primary')
  expect(await variantOf('weather-auto')).toBe('secondary')

  await $.ui.press({ plugin: PLUGIN, key: 'season-summer' })
  expect(store.get('season')).toBe('summer')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(27, 20, { season: 'summer', weather: 'snow' }))
  expect(JSON.stringify(await ui.drawn())).toContain('现在是夏天，雪')

  await $.ui.press({ plugin: PLUGIN, key: 'season-auto' })
  await $.ui.press({ plugin: PLUGIN, key: 'weather-auto' })
  expect(store.get('season')).toBe('auto')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(27, 20))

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
