import { expect, test } from 'claude-code/testing'

import { lineAfter } from './talk.js'
import { engineText, type Mod, PLUGIN, RUN, SCROLL, SKY, START, stubs } from './test-kit.js'

// The chat decorations: the avatars with a name and a kaomoji over messages, the working line, the
// band above the prompt, and /ojou deco.

type Drawn = { type: string; text?: string; props?: Record<string, unknown>; children?: Drawn[] }

const reply = (text: string, isFirstOfReply = true) => ({
  plugin: PLUGIN,
  component: 'AssistantMessage' as const,
  surface: 'desktop' as const,
  props: { text, isFirstOfReply },
})

const mine = (text: string) => ({
  plugin: PLUGIN,
  component: 'UserMessage' as const,
  surface: 'desktop' as const,
  props: { text, origin: { kind: 'sdk' as const }, isExpanded: false },
})

const band = (isWorking = false, hasSurvey = false) => ({
  plugin: PLUGIN,
  component: 'AbovePrompt' as const,
  surface: 'desktop' as const,
  props: { hasSurvey, isCollapsed: false, isWorking, maxRows: 10, bodyColumns: 80, scroll: SCROLL, view: {} },
})

const KAOMOJI = /[(（].+[)）]/

async function textsOf($: Mod, site: ReturnType<typeof reply> | ReturnType<typeof mine>): Promise<string[]> {
  const ui = await $.ui.mount(site)
  const texts = (await ui.findAll({ type: 'Text' })).map(node => node.text ?? '')

  await ui.unmount()

  return texts
}

// The Boxes from the root down to the engine's node.
function aboveEngine(node: Drawn, path: Drawn[] = []): Drawn[] | undefined {
  if (node.type === 'Text' && JSON.stringify(node).includes('| a | b |')) {
    return path
  }

  return (node.children ?? []).map(child => aboveEngine(child, [...path, node])).find(found => found !== undefined)
}

test('a reply gets 大小姐 with her name over it, the person 大肥鱼, and the working line a word', async ($, on) => {
  stubs(on)
  engineText(on)
  await $.session.start(START)

  const replyTexts = await textsOf($, reply('好的，表格在下面。'))
  const mineTexts = await textsOf($, mine('Ciallo～'))

  expect(replyTexts).toContain('大小姐')
  expect(replyTexts.some(text => KAOMOJI.test(text))).toBe(true)
  expect(mineTexts).toContain('大肥鱼')

  const spinner = await $.ui.mount({
    plugin: PLUGIN,
    component: 'Spinner',
    surface: 'desktop',
    props: { word: 'Thinking', message: null, suffix: '', mode: 'thinking' },
  })
  expect((await spinner.find({ type: 'Text' }))?.text).toContain('大小姐思考中')
  await spinner.unmount()
})

test('a wide message keeps the full width: no row above it, so a table scrolls instead of being cut', async ($, on) => {
  stubs(on)
  engineText(on)
  await $.session.start(START)

  for (const site of [reply('| a | b |'), mine('| a | b |')]) {
    const ui = await $.ui.mount(site)
    const path = aboveEngine((await ui.drawn()) as Drawn)

    expect(path?.length).toBe(1)
    expect((path ?? []).some(node => node.props?.flexDirection === 'row')).toBe(false)
    await ui.unmount()
  }

  // A reply's later blocks are drawn as the app draws them.
  const later = await $.ui.mount(reply('| a | b |', false))
  expect(await later.find({ type: 'Svg' })).toBe(undefined)
  await later.unmount()
})

test("a reply's kaomoji waits until the text says enough, then stays as the text streams on", async ($, on) => {
  stubs(on)
  engineText(on)
  await $.session.start(START)

  const chunks = ['大', '大小姐：测试', '大小姐：测试都通过了，本小姐一个个看过', '大小姐：测试都通过了，本小姐一个个看过了。']
  const faces: (string | undefined)[] = []

  for (const chunk of chunks) {
    faces.push((await textsOf($, reply(chunk))).find(text => KAOMOJI.test(text)))
  }

  expect(faces.slice(0, 2)).toEqual([undefined, undefined])
  expect(faces[2]).not.toBe(undefined)
  expect(new Set(faces.slice(2)).size).toBe(1)
  expect(await textsOf($, reply(chunks[3]!))).toContain(faces[3]!)
})

test('the band shows the two heads, a line that follows the last reply, and yields to a survey', async ($, on) => {
  stubs(on)
  engineText(on)
  await $.session.start(START)

  const answer = '测试失败了，报错在第 12 行。'
  await $.turn.complete({ answer, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })

  const ui = await $.ui.mount(band())
  const drawn = JSON.stringify(await ui.drawn())

  expect(drawn).toContain('"alt":"大肥鱼"')
  expect(drawn).toContain('"alt":"大小姐"')
  expect(drawn).toContain(lineAfter({ reason: 'answer', answer }, new Date(), 1, SKY))
  await ui.unmount()

  const survey = await $.ui.mount(band(false, true))
  expect(JSON.stringify(await survey.drawn())).not.toContain('"alt":"大小姐"')
  await survey.unmount()
})

test('/ojou deco off takes the decorations away', async ($, on) => {
  stubs(on)
  engineText(on)
  await $.session.start(START)
  await $.command.run({ ...RUN, command: 'ojou', args: 'deco off' })

  const ui = await $.ui.mount(reply('好的。'))
  expect(await ui.find({ type: 'Svg' })).toBe(undefined)
  await ui.unmount()
})
