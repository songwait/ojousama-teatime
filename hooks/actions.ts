import type { EngineInterface, ThemeResult, ThemeSetArgs } from 'claude-code'

import { startDecor } from './decor.js'
import { COLORS, setLook } from './look.js'
import type { Who } from './talk.js'
import { startVoice } from './voice.js'

// What /ojou and the settings pane change: the look, where the pair stands, the side stage, the ripples,
// the decorations and the voice. Each action stores its choice, applies it and answers one line.

export type Look = 'live' | 'off'

const DEFAULT_LOOK: Look = 'live'

// Where the pair stands, as window percentages: move = left edge (share of the width), size = height
// (share of the height). Both ride in the scene's name, so a change is a new scene the app has to draw
// afresh, and the backdrop's render hook reads them back from the name.
const SCENE_PREFIX = 'ojou-seaside'
export const SCENE_NAME = /^ojou-seaside-m(\d+)-s(\d+)$/
export const MOVE_RANGE = [0, 85] as const
export const SIZE_RANGE = [5, 80] as const

// The stage in a side pane: a portrait seaside where the two of them move. Whether it is open is
// remembered and reopened at the session's start.
export const STAGE_PANE = 'ojou-stage'
export const STAGE_TITLE = '大小姐和大肥鱼'

/** The choices as last read or set; what the backdrop and the settings pane draw from. */
export const settings = { look: DEFAULT_LOOK as Look, move: 22, size: 20, pane: false, ripple: true, voice: false }

function isLook(value: unknown): value is Look {
  return value === 'live' || value === 'off'
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** Reads every choice from the store (an earlier version's look falls back to the seaside). */
export async function loadSettings($: EngineInterface): Promise<void> {
  const look = await $.store.get('look')

  settings.look = isLook(look) ? look : DEFAULT_LOOK
  settings.move = numberOr(await $.store.get('move'), 22)
  settings.size = numberOr(await $.store.get('size'), 20)
  settings.pane = (await $.store.get('pane')) === true
  settings.ripple = (await $.store.get('ripple')) !== false
  settings.voice = (await $.store.get('voice')) === true
}

function liveTheme(): ThemeSetArgs {
  return {
    colors: COLORS,
    backdrop: { scene: `${SCENE_PREFIX}-m${settings.move}-s${settings.size}`, glass: { blur: 14, opacity: 0.6 } },
  }
}

// theme.set throws where this Claude Code refuses the theme, as one that spells the backdrop otherwise
// does (2.1.321 wanted `backdrop: { id }`; 2.1.325 takes `scene`). Left to throw, it skipped the whole
// hook: no colors or greeting at the start, and /ojou answering "no command.run hook answered it".
// Caught, it comes back as one line saying why. setLook first drops what an older build refuses
// (sound, then style), so only a theme refused even without them is reported.
export async function applyLook(
  $: EngineInterface,
): Promise<{ set: ThemeResult; dropped: string[] } | { refused: string }> {
  try {
    return await setLook($, liveTheme())
  } catch (error) {
    return { refused: error instanceof Error ? error.message : String(error) }
  }
}

export function refusedText(reason: string): string {
  return `皮肤没能打开，Claude Code 不认这次设置（${reason}）。Claude Code 不是最新版的话，更新后再试。`
}

export async function chooseLook($: EngineInterface, look: Look): Promise<string> {
  settings.look = look
  await $.store.set('look', look)

  if (look === 'off') {
    await $.theme.clear()

    return '皮肤已关闭。/ojou live 可以再打开。'
  }

  const theme = await applyLook($)

  if ('refused' in theme) {
    return refusedText(theme.refused)
  }

  if (!theme.set.isDrawn) {
    return `已记下，但这里画不出主题：${theme.set.reason}`
  }

  return theme.dropped.length > 0 ? `皮肤已打开（这个版本的应用不收：${theme.dropped.join('、')}）。` : '皮肤已打开。'
}

/** Moves the pair (`move`, left edge) or sizes it (`size`, height), in window percentages. */
export async function placePair($: EngineInterface, which: 'move' | 'size', value: number): Promise<string> {
  const [low, high] = which === 'move' ? MOVE_RANGE : SIZE_RANGE
  const clamped = Math.round(Math.min(high, Math.max(low, value)))

  settings[which] = clamped
  await $.store.set(which, clamped)

  const done = which === 'move' ? `两人挪到左起 ${clamped}%。` : `两人的高度改成窗口的 ${clamped}%。`

  if (settings.look !== 'live') {
    return `${done}打开皮肤后生效：/ojou live`
  }

  // A new scene name makes the app draw the backdrop again with the new placement.
  const theme = await applyLook($)

  return 'refused' in theme ? refusedText(theme.refused) : done
}

export async function showStage($: EngineInterface, isOn: boolean): Promise<string> {
  settings.pane = isOn
  await $.store.set('pane', isOn)

  if (!isOn) {
    await $.ui.close({ id: STAGE_PANE })

    return '侧边小舞台已关上。/ojou pane 可以再打开。'
  }

  const opened = await $.ui.open({ id: STAGE_PANE, title: STAGE_TITLE })

  return opened.isPlaced
    ? '侧边小舞台已打开，下次开会话会自动打开。/ojou pane off 关上。'
    : `记下了，但这里摆不下面板：${opened.reason}`
}

export async function switchRipple($: EngineInterface, isOn: boolean): Promise<string> {
  settings.ripple = isOn
  await $.store.set('ripple', isOn)
  $.ui.invalidate('ui.render')

  return isOn ? '海面涟漪已打开：鼠标划过窗口边上露出的海面会起波纹，点一下起水花。' : '海面涟漪已关闭。'
}

export async function switchDeco($: EngineInterface, isOn: boolean): Promise<string> {
  await $.store.set('deco', isOn)
  await startDecor($)
  $.ui.invalidate('ui.render')

  return isOn ? '聊天装饰已打开。' : '聊天装饰已关闭。'
}

export async function switchVoice($: EngineInterface, isOn: boolean): Promise<string> {
  settings.voice = isOn
  await $.store.set('voice', isOn)
  await startVoice($)

  return isOn ? '角色口吻已打开：闲聊时由大小姐和大肥鱼来回话，做正事照常。从下一条消息起生效。' : '角色口吻已关闭。'
}

// The pair's box in window shares (gen_backdrop.py: feet at 92% of the height, the cast box 447 wide
// for 513 tall). A click carries no window shape, so its width is reckoned for a 16:10 window.
const FEET = 0.92
const CAST_ASPECT = 447 / 513
const WINDOW_ASPECT = 16 / 10
const FEIYU_SHARE = 0.36                    // 大肥鱼 stands in the left part of the box

/** Which of the pair a click lands on, from the scene's name (its move and size) and the click's place. */
export function pairAt(named: RegExpExecArray, x: number, y: number): Who | undefined {
  const left = Number(named[1]) / 100
  const tall = Number(named[2]) / 100
  const across = (x - left) / ((tall * CAST_ASPECT) / WINDOW_ASPECT)

  if (across < -0.05 || across > 1.05 || y < FEET - tall || y > FEET + 0.02) {
    return undefined
  }

  return across < FEIYU_SHARE ? 'feiyu' : 'ojou'
}
