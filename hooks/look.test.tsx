import { expect, test } from 'claude-code/testing'

import { RUN, sceneOf, START, stubs } from './test-kit.js'

// The look and the /ojou command: the theme a session starts with, the builds that refuse part of it,
// and each word /ojou takes.

test('a session starts with the skin on: colors, the moving scene, bubbles, sound and a greeting', async ($, on) => {
  const { sets, toasts } = stubs(on)

  await $.session.start(START)

  expect(sets.length).toBe(1)
  expect(sceneOf(sets[0])).toBe('ojou-seaside-m22-s20')
  expect(Object.keys(sets[0] ?? {}).sort()).toEqual(['backdrop', 'colors', 'sound', 'style'])
  expect(toasts.some(line => line.startsWith('大肥鱼：') || line.startsWith('大小姐：'))).toBe(true)
})

test('a build that refuses sound gets the look without it', async ($, on) => {
  const { sets } = stubs(on, {}, ['sound'])

  const answer = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'live' }))

  expect(answer).toContain('不收：sound')
  expect(Object.keys(sets.at(-1) ?? {}).sort()).toEqual(['backdrop', 'colors', 'style'])
})

test('a theme Claude Code refuses comes back as a reason, not a skipped hook', async ($, on) => {
  // A placement stored by hand that makes no valid scene name: theme.set refuses it at the host check.
  const store = new Map<string, unknown>([['move', 1e100]])

  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'ojou' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  await $.session.start(START)

  const answer = await $.command.run({ ...RUN, command: 'ojou', args: 'live' })

  expect(answer.text).toContain('皮肤没能打开')
})

test('/ojou off clears the theme, and so does /ojou live off', async ($, on) => {
  const engine = stubs(on, { look: 'live' })

  await $.command.run({ ...RUN, command: 'ojou', args: 'off' })
  expect(engine.store.get('look')).toBe('off')
  expect(engine.cleared()).toBe(1)

  await $.command.run({ ...RUN, command: 'ojou', args: 'live' })
  expect(engine.store.get('look')).toBe('live')

  await $.command.run({ ...RUN, command: 'ojou', args: 'live off' })
  expect(engine.store.get('look')).toBe('off')
  expect(engine.cleared()).toBe(2)
})

test('/ojou move and size are kept, clamped, and named in a new scene', async ($, on) => {
  const { store, sets } = stubs(on, { look: 'live' })
  await $.session.start(START)

  await $.command.run({ ...RUN, command: 'ojou', args: 'move 30' })
  expect(store.get('move')).toBe(30)
  expect(sceneOf(sets.at(-1))).toBe('ojou-seaside-m30-s20')

  await $.command.run({ ...RUN, command: 'ojou', args: 'size 99' })
  expect(store.get('size')).toBe(80)
  expect(sceneOf(sets.at(-1))).toBe('ojou-seaside-m30-s80')
})

test('/ojou alone opens the settings pane, and /ojou help lists every command', async ($, on) => {
  const { opened } = stubs(on)

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: '' }))).toContain('设置面板已打开')
  expect(opened).toContain('ojou-settings')

  const help = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'help' }))

  for (const word of ['live', 'off', 'move', 'size', 'leaves', 'pane', 'deco', 'voice']) {
    expect(help).toContain(`/ojou ${word}`)
  }
})

test('/ojou answers a word it does not know, and a switch given no on or off', async ($, on) => {
  stubs(on)

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'dance' }))).toContain('不认得')
  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'leaves' }))).toContain('/ojou leaves on')
})
