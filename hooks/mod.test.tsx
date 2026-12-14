import type { TestBody } from 'claude-code/testing'
import { describe, expect, test } from 'claude-code/testing'

// Each test stands for the engine with its own hooks: a store in a Map, a theme that records each set.

const RUN = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
const START = { cwd: '/', surface: 'desktop' as const, isInteractive: true }
const GLASS = { blur: 14, opacity: 0.6 }

type Engine = Parameters<TestBody>[1]

// `refuse`: attributes this build's theme.set throws on, as an older build does.
function stubs(on: Engine, stored: Record<string, unknown> = {}, refuse: string[] = []) {
  const store = new Map<string, unknown>(Object.entries(stored))
  const sets: Record<string, unknown>[] = []
  const toasts: string[] = []
  let cleared = 0

  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })
  on('theme.set', (_, e) => {
    const refused = refuse.find(key => key in e)

    if (refused !== undefined) {
      throw new Error(`${refused} is not taken here`)
    }

    sets.push(e as Record<string, unknown>)

    return { value: { isDrawn: true as const, requestId: 'backdrop' } }
  })
  on('theme.clear', () => {
    cleared++

    return { value: { isDrawn: false as const, reason: 'cleared' } }
  })
  on('ui.toast', (_, e) => {
    toasts.push(String(e.text))

    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'ojou' } }))
  on('ui.open', () => ({ value: { isPlaced: true as const } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return { store, sets, toasts, cleared: () => cleared }
}

function sceneOf(set: Record<string, unknown> | undefined): string | undefined {
  return (set?.backdrop as { scene?: string } | undefined)?.scene
}

describe('the look', () => {
  test('a session starts with the skin on: colors, the moving scene, bubbles and sound', async ($, on) => {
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

    await $.command.run({ ...RUN, command: 'ojou', args: 'move 30' })
    expect(store.get('move')).toBe(30)
    expect(sceneOf(sets.at(-1))).toBe('ojou-seaside-m30-s20')

    await $.command.run({ ...RUN, command: 'ojou', args: 'size 99' })
    expect(store.get('size')).toBe(80)
    expect(sceneOf(sets.at(-1))).toBe('ojou-seaside-m30-s80')
  })

  test('/ojou lists every command', async ($, on) => {
    stubs(on)
    const help = JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: '' }))

    for (const word of ['live', 'off', 'move', 'size', 'pane', 'deco', 'voice']) {
      expect(help).toContain(`/ojou ${word}`)
    }
  })
})

describe('the backdrop', () => {
  test('its scene name places the pair and the scene is framed so it moves', async ($, on) => {
    stubs(on)
    const ui = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'Backdrop',
      requestId: 'backdrop',
      surface: 'desktop',
      props: { scene: 'ojou-seaside-m40-s35', plugin: 'ojousama-teatime', glass: GLASS },
    })
    const svg = await ui.find({ type: 'Svg' })
    const props = svg?.props as { source: string; isInteractive?: boolean } | undefined

    expect(props?.isInteractive).toBe(true)
    expect(props?.source).toContain('--m:0.4;--s:0.35')
    expect(props?.source).toContain('@keyframes')
    expect((props?.source.length ?? 0) < 131072).toBe(true)
    await ui.unmount()
  })

  test('another scene is left to whoever set it', async ($, on) => {
    stubs(on)
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })
    const ui = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'Backdrop',
      requestId: 'backdrop',
      surface: 'desktop',
      props: { scene: 'someone-else', plugin: 'other', glass: GLASS },
    })

    expect(await ui.find({ type: 'Svg' })).toBe(undefined)
    await ui.unmount()
  })
})

describe('the side stage', () => {
  test('/ojou pane opens it, it draws a framed stage sized to the pane, /ojou pane off closes it', async ($, on) => {
    const { store } = stubs(on)

    expect(JSON.stringify(await $.command.run({ ...RUN, command: 'ojou', args: 'pane' }))).toContain('已打开')
    expect(store.get('pane')).toBe(true)

    const ui = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'Pane',
      requestId: 'ojou-stage',
      surface: 'desktop',
      props: {
        title: '大小姐和大肥鱼',
        isFocused: false,
        bodyColumns: 40,
        placement: 'dock',
        scroll: { offset: 0, bodyRows: 40 },
        view: {},
      },
    })
    const props = (await ui.find({ type: 'Svg' }))?.props as { width: number; height: number; isInteractive?: boolean }

    expect(props.width).toBe(360)
    expect(props.isInteractive).toBe(true)
    expect(props.height > props.width).toBe(true)
    await ui.unmount()

    await $.command.run({ ...RUN, command: 'ojou', args: 'pane off' })
    expect(store.get('pane')).toBe(false)
  })
})

describe('the chat decorations', () => {
  const engineText = (on: Engine) =>
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      const props = e.props as { word?: string; text?: string }

      return <Text>{props.word ?? props.text ?? 'engine'}</Text>
    })

  test('a reply gets 大小姐 beside it, the person 大肥鱼, and the working line a word', async ($, on) => {
    stubs(on)
    engineText(on)
    await $.session.start(START)

    const reply = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'AssistantMessage',
      surface: 'desktop',
      props: { text: '好的', isFirstOfReply: true },
    })
    expect((await reply.find({ type: 'Svg' }))?.props).toMatchObject({ alt: '大小姐' })
    await reply.unmount()

    const mine = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'UserMessage',
      surface: 'desktop',
      props: { text: 'Ciallo', origin: { kind: 'sdk' }, isExpanded: false },
    })
    expect((await mine.find({ type: 'Svg' }))?.props).toMatchObject({ alt: '大肥鱼' })
    await mine.unmount()

    const spinner = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'Spinner',
      surface: 'desktop',
      props: { word: 'Thinking', message: null, suffix: '', mode: 'thinking' },
    })
    expect((await spinner.find({ type: 'Text' }))?.text).toContain('大小姐思考中')
    await spinner.unmount()
  })

  test('/ojou deco off takes them away', async ($, on) => {
    stubs(on)
    engineText(on)
    await $.session.start(START)
    await $.command.run({ ...RUN, command: 'ojou', args: 'deco off' })

    const reply = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'AssistantMessage',
      surface: 'desktop',
      props: { text: '好的', isFirstOfReply: true },
    })
    expect(await reply.find({ type: 'Svg' })).toBe(undefined)
    await reply.unmount()
  })
})

describe('wide content in a message', () => {
  // A row beside the avatar propped the message open to a wide table's width, so the table was cut
  // off instead of scrolling: the message stays a full-width child of a column, never in a row.
  const engineNode = (on: Engine) =>
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })

  type Node = { type: string; props?: Record<string, unknown>; children?: Node[] }

  // The Boxes from the root down to the engine's node.
  function aboveEngine(node: Node, path: Node[] = []): Node[] | undefined {
    if (node.type === 'Text' && JSON.stringify(node).includes('engine')) {
      return path
    }

    return (node.children ?? []).map(child => aboveEngine(child, [...path, node])).find(found => found !== undefined)
  }

  const inRow = (path: Node[] | undefined) => (path ?? []).some(node => node.props?.flexDirection === 'row')

  test("a reply's first block sits under 大小姐 in a column, and later blocks are left as they are", async ($, on) => {
    stubs(on)
    engineNode(on)
    await $.session.start(START)

    const first = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'AssistantMessage',
      surface: 'desktop',
      props: { text: '| a | b |', isFirstOfReply: true },
    })
    const firstPath = aboveEngine((await first.drawn()) as Node)

    expect(firstPath?.length).toBe(1)
    expect(inRow(firstPath)).toBe(false)
    await first.unmount()

    const later = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'AssistantMessage',
      surface: 'desktop',
      props: { text: '| a | b |', isFirstOfReply: false },
    })
    expect(await later.find({ type: 'Svg' })).toBe(undefined)
    await later.unmount()
  })

  test("the person's message sits under 大肥鱼 in a column", async ($, on) => {
    stubs(on)
    engineNode(on)
    await $.session.start(START)

    const mine = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'UserMessage',
      surface: 'desktop',
      props: { text: '| a | b |', origin: { kind: 'sdk' }, isExpanded: false },
    })
    const minePath = aboveEngine((await mine.drawn()) as Node)

    expect(minePath?.length).toBe(1)
    expect(inRow(minePath)).toBe(false)
    await mine.unmount()
  })
})

describe('the name tag beside each avatar', () => {
  const faces = async ($: Parameters<TestBody>[0], component: 'AssistantMessage' | 'UserMessage', text: string) => {
    const props =
      component === 'AssistantMessage'
        ? { text, isFirstOfReply: true }
        : { text, origin: { kind: 'sdk' as const }, isExpanded: false }
    const ui = await $.ui.mount({ plugin: 'ojousama-teatime', component, surface: 'desktop', props } as never)
    const texts = (await ui.findAll({ type: 'Text' })).map(node => node.text)

    await ui.unmount()

    return texts
  }

  test('carries the name and a kaomoji that stays the same for the same message', async ($, on) => {
    stubs(on)
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })
    await $.session.start(START)

    const reply = await faces($, 'AssistantMessage', '好的，表格在下面。')
    const mine = await faces($, 'UserMessage', 'Ciallo')

    expect(reply).toContain('大小姐')
    expect(mine).toContain('大肥鱼')
    expect(reply.some(text => /[(（].+[)）]/.test(text ?? ''))).toBe(true)
    expect(await faces($, 'AssistantMessage', '好的，表格在下面。')).toEqual(reply)
  })
})

test("a streaming reply's kaomoji waits until the text says enough, then stays as it grows", async ($, on) => {
  stubs(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
  await $.session.start(START)

  const faceAt = async (text: string) => {
    const ui = await $.ui.mount({
      plugin: 'ojousama-teatime',
      component: 'AssistantMessage',
      surface: 'desktop',
      props: { text, isFirstOfReply: true },
    })
    const texts = (await ui.findAll({ type: 'Text' })).map(node => node.text ?? '')

    await ui.unmount()

    return texts.find(text => /[(（].+[)）]/.test(text))
  }

  const chunks = ['大', '大小姐：测试', '大小姐：测试都通过了，本小姐一个个看过', '大小姐：测试都通过了，本小姐一个个看过了。']
  const faces = []

  for (const chunk of chunks) {
    faces.push(await faceAt(chunk))
  }

  expect(faces.slice(0, 2)).toEqual([undefined, undefined])
  expect(new Set(faces.slice(2)).size).toBe(1)
  expect(faces[2]).not.toBe(undefined)
})
