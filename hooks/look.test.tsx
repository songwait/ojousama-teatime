import { expect, test } from 'claude-code/testing'

import { NOW, RUN, sceneName, sceneOf, SKY, START, stubs } from './test-kit.js'
import { weatherAt } from './weather.js'

// The look and the /ojou command: the theme a session starts with, the builds that refuse part of it,
// each word /ojou takes, and the sky the scene names turning with the clock.

const HOUR = 3_600_000

// The start of the first three-hour block after `from` whose autumn weather is not the one before it.
function turnAfter(from: Date): Date {
  const starts = Array.from({ length: 64 }, (_, index) => new Date(from.getTime() + (index + 1) * 3 * HOUR))

  return starts.find(start => weatherAt('autumn', start) !== weatherAt('autumn', new Date(start.getTime() - HOUR)))!
}

test('a session starts with the skin on: colors, the moving scene, bubbles, sound and a greeting', async ($, on) => {
  const { sets, toasts } = stubs(on)

  await $.session.start(START)

  expect(sets.length).toBe(1)
  expect(sceneOf(sets[0])).toBe(sceneName(22, 20))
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
  expect(sceneOf(sets.at(-1))).toBe(sceneName(30, 20))

  await $.command.run({ ...RUN, command: 'ojou', args: 'size 99' })
  expect(store.get('size')).toBe(80)
  expect(sceneOf(sets.at(-1))).toBe(sceneName(30, 80))
})

test('/ojou alone opens the settings pane, and /ojou help lists every command', async ($, on) => {
  const { opened } = stubs(on)

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: '' }))).toContain('设置面板已打开')
  expect(opened).toContain('ojou-settings')

  const help = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'help' }))

  for (const word of ['live', 'off', 'season', 'weather', 'move', 'size', 'leaves', 'pane', 'deco', 'voice']) {
    expect(help).toContain(`/ojou ${word}`)
  }
})

test('/ojou answers a word it does not know, and a switch given no on or off', async ($, on) => {
  stubs(on)

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'dance' }))).toContain('不认得')
  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'leaves' }))).toContain('/ojou leaves on')
})

test('/ojou season and /ojou weather fix the sky in a new scene, and auto lets the date pick again', async ($, on) => {
  const { store, sets } = stubs(on)
  await $.session.start(START)

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'season 冬' }))).toContain('季节定为冬天')
  expect(store.get('season')).toBe('winter')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(22, 20, { season: 'winter', weather: weatherAt('winter', new Date(NOW)) }))

  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'weather snow' }))).toContain('天气定为雪')
  expect(store.get('weather')).toBe('snow')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(22, 20, { season: 'winter', weather: 'snow' }))

  await $.command.run({ ...RUN, command: 'ojou', args: 'season Spring' })
  expect(sceneOf(sets.at(-1))).toBe(sceneName(22, 20, { season: 'spring', weather: 'snow' }))

  await $.command.run({ ...RUN, command: 'ojou', args: '天气 雨' })
  expect(store.get('weather')).toBe('rain')

  const auto = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'season 自动' }))
  expect(auto).toContain('季节改回按月份')
  expect(store.get('season')).toBe('auto')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(22, 20, { season: SKY.season, weather: 'rain' }))

  await $.command.run({ ...RUN, command: 'ojou', args: 'weather auto' })
  expect(store.get('weather')).toBe('auto')
  expect(sceneOf(sets.at(-1))).toBe(sceneName(22, 20))
})

test('/ojou season or weather alone says what the sky is and how to choose; a word it does not know is named', async ($, on) => {
  stubs(on)
  await $.session.start(START)

  const season = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'season' }))
  const weather = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'weather 冰雹' }))
  const help = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'help' }))

  expect(season).toContain('现在是秋天（按月份自动）')
  expect(season).toContain('/ojou season 春|夏|秋|冬|auto')
  expect(weather).toContain('不认得“冰雹”')
  expect(weather).toContain('/ojou weather 晴|多云|风|雨|雪|雾|auto')
  expect(help).toContain('秋天（按月份自动）')
  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'constructor' }))).toContain('不认得')
})

test('a sky chosen with the skin off waits for it, and a fixed sky is read back at the next start', async ($, on) => {
  const { store, sets } = stubs(on, { look: 'off', season: 'spring', weather: 'fog' })
  await $.session.start(START)

  expect(sets.length).toBe(0)
  expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'weather rain' }))).toContain('打开皮肤后生效')
  expect(store.get('weather')).toBe('rain')
  expect(sets.length).toBe(0)

  await $.command.run({ ...RUN, command: 'ojou', args: 'live' })
  expect(sceneOf(sets.at(-1))).toBe(sceneName(22, 20, { season: 'spring', weather: 'rain' }))
})

test('the weather turns as a three-hour block starts, and the scene follows; inside a block nothing is set', async ($, on) => {
  const turn = turnAfter(new Date(2026, 9, 15))
  const before = new Date(turn.getTime() - 90 * 60_000)
  const { clock, sets } = stubs(on, {}, [], before.getTime())
  await $.session.start(START)

  expect(sceneOf(sets[0])).toBe(sceneName(22, 20, { season: 'autumn', weather: weatherAt('autumn', before) }))

  await clock.advance(89 * 60_000)
  expect(sets.length).toBe(1)

  await clock.advance(2 * 60_000)
  expect(sets.length).toBe(2)
  expect(sceneOf(sets[1])).toBe(sceneName(22, 20, { season: 'autumn', weather: weatherAt('autumn', turn) }))
})

test('a new month brings its season at midnight', async ($, on) => {
  const { clock, sets } = stubs(on, {}, [], new Date(2026, 10, 30, 22).getTime())
  await $.session.start(START)

  expect(sceneOf(sets[0])).toMatch(/-autumn-[a-z]+$/)
  await clock.advance(2 * HOUR)
  expect(sceneOf(sets.at(-1))).toMatch(/-winter-[a-z]+$/)
})

test('with both the season and the weather fixed, a day of turning blocks sets nothing again', async ($, on) => {
  const { clock, sets } = stubs(on, { season: 'summer', weather: 'windy' })
  await $.session.start(START)

  await clock.advance(24 * HOUR)
  expect(sets.length).toBe(1)
  expect(sceneOf(sets[0])).toBe(sceneName(22, 20, { season: 'summer', weather: 'windy' }))
})
