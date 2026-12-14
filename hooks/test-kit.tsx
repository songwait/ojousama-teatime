import type { TestBody } from 'claude-code/testing'

// What the tests share: the engine's answers stubbed with a store in a Map, a theme that records each
// set, and the toasts and opened panes kept for a look afterwards.

export const PLUGIN = 'ojousama-teatime'
export const RUN = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
export const START = { cwd: '/', surface: 'desktop' as const, isInteractive: true }
export const GLASS = { blur: 14, opacity: 0.6 }
export const SCROLL = { offset: 0, bodyRows: 30 }
export const PANE = { isFocused: false, bodyColumns: 40, placement: 'dock' as const, scroll: SCROLL, view: {} }

export type Mod = Parameters<TestBody>[0]
export type Engine = Parameters<TestBody>[1]

/** Stubs the engine beneath the mod. `refuse`: attributes theme.set throws on, as an older build does. */
export function stubs(on: Engine, stored: Record<string, unknown> = {}, refuse: string[] = []) {
  const store = new Map<string, unknown>(Object.entries(stored))
  const sets: Record<string, unknown>[] = []
  const toasts: string[] = []
  const opened: string[] = []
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
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true as const } }
  })
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))

  return { store, sets, toasts, opened, cleared: () => cleared }
}

/** The engine's own drawing beneath a hook: a Text with what the site carries. */
export function engineText(on: Engine): void {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const props = e.props as { word?: string; text?: string }

    return <Text>{props.word ?? props.text ?? 'engine'}</Text>
  })
}

export function sceneOf(set: Record<string, unknown> | undefined): string | undefined {
  return (set?.backdrop as { scene?: string } | undefined)?.scene
}
