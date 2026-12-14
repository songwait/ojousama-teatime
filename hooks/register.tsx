import type { Register } from 'claude-code'

import {
  applyLook, chooseLook, chooseSky, type Look, loadSettings, pairAt, placePair, refusedText, SCENE_NAME,
  SEASON_NAMES, settings, showStage, STAGE_PANE, STAGE_TITLE, switchDeco, switchLeaves, switchVoice, themeState,
  watchSky, WEATHER_NAMES,
} from './actions.js'
import { MARKERS, SCENES, WEATHER } from './backdrop.js'
import { registerDecor, startDecor } from './decor.js'
import { COLOR_PROBLEMS } from './look.js'
import { registerSettings, SETTINGS_PANE, SETTINGS_TITLE } from './settings.js'
import { STAGE } from './stage.js'
import { greeting, pokeLine } from './talk.js'
import { registerVoice, startVoice } from './voice.js'
import {
  dress, isSeason, isWeather, type Season, SEASONS, type Sky, sky, type Weather, WEATHERS,
} from './weather.js'

// 大小姐的下午茶 (ojousama-teatime): a fan-made skin of Claude 大小姐 and DeepSeek 大肥鱼.
//   - the look (look.ts): the palette, message bubbles (the person's whale blue, Claude's cream) and a
//     sound of waves with soft cues, which the desktop app plays once the person turns it on;
//   - the backdrop: a seaside at dusk (night in dark mode) behind the conversation, the two of them in
//     the strip left of the conversation column, moving; leaves falling from the pointer (leaves.ts), and a line
//     from whichever of them is clicked; the season's clothes and the weather (weather.ts, /ojou season,
//     /ojou weather), each season a scene and each weather pieces laid into its markers;
//   - the stage: a portrait seaside in a side pane where the two of them move (/ojou pane);
//   - chat decorations: avatars, a line of talk above the prompt, words on the working line and the
//     hint, a status line (decor.tsx, talk.ts, /ojou deco);
//   - the voice: an added system prompt section so small talk comes back as the two of them talking
//     (voice.ts, /ojou voice, off by default);
//   - the settings pane (settings.tsx): /ojou opens it, a button for every choice.
//
// The desktop app animates a backdrop's one root Svg with CSS (since Claude Code 2.1.335); several
// stacked Svgs draw but hold still, and embedded pictures are refused. So the backdrop is one vector
// SVG moving with CSS, and the pane's stage moves with SMIL in its framed Svg.

// The backdrop ships with its placement in CSS variables on its root; the render hook rewrites them.
const SCENE_VARS = /--m:[0-9.]+;--s:[0-9.]+/

// The stage drawing's own size (gen_stage.py), and how the pane's cells measure in pixels.
const STAGE_W = 360
const STAGE_H = 540
const STAGE_TOP = -900
const STAGE_CELL_PX = 9
const STAGE_ROW_PX = 19
const STAGE_MIN_PX = 200
const STAGE_MAX_PX = 700

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value))
}

const NAMES: Record<Look, string> = { live: '海边', off: '关闭' }

// What a person may type after /ojou to pick a look.
const ALIASES: Record<string, Look> = {
  live: 'live', on: 'live', 海边: 'live', 打开: 'live',
  off: 'off', 关: 'off', 关闭: 'off',
}

const SEASON_WORDS: Record<string, Season | 'auto'> = {
  spring: 'spring', 春: 'spring', 春天: 'spring',
  summer: 'summer', 夏: 'summer', 夏天: 'summer',
  autumn: 'autumn', fall: 'autumn', 秋: 'autumn', 秋天: 'autumn',
  winter: 'winter', 冬: 'winter', 冬天: 'winter',
  auto: 'auto', 自动: 'auto',
}

const WEATHER_WORDS: Record<string, Weather | 'auto'> = {
  clear: 'clear', sunny: 'clear', 晴: 'clear', 晴天: 'clear',
  cloudy: 'cloudy', clouds: 'cloudy', 多云: 'cloudy', 阴: 'cloudy', 阴天: 'cloudy',
  windy: 'windy', wind: 'windy', 风: 'windy', 大风: 'windy', 刮风: 'windy',
  rain: 'rain', rainy: 'rain', 雨: 'rain', 下雨: 'rain',
  snow: 'snow', snowy: 'snow', 雪: 'snow', 下雪: 'snow',
  fog: 'fog', foggy: 'fog', 雾: 'fog', 起雾: 'fog', 大雾: 'fog',
  auto: 'auto', 自动: 'auto',
}

// How the backdrop's alt text speaks of each weather, and what it adds of the pair.
const WEATHER_ALT: Record<Weather, readonly [string, string]> = {
  clear: ['晴朗', ''],
  cloudy: ['多云', ''],
  windy: ['刮着大风', '，头发和裙摆被吹得飘起来'],
  rain: ['下雨', '，两人身后插着一把沙滩伞'],
  snow: ['下雪', '，两人头上落了一层雪'],
  fog: ['起雾', ''],
}

const ON_WORDS = ['on', '开', '打开']
const OFF_WORDS = ['off', '关', '关闭']

// A word among the table's own keys, so `constructor` and the like are no words.
function wordIn<T>(table: Record<string, T>, word: string | undefined): T | undefined {
  return word !== undefined && Object.hasOwn(table, word) ? table[word] : undefined
}

function switchOf(arg: string | undefined): boolean | null {
  return arg !== undefined && ON_WORDS.includes(arg) ? true : arg !== undefined && OFF_WORDS.includes(arg) ? false : null
}

function seasonText(): string {
  return `${SEASON_NAMES[sky.season]}天（${settings.season === 'auto' ? '按月份自动' : '固定'}）`
}

function weatherText(): string {
  return `${WEATHER_NAMES[sky.weather]}（${settings.weather === 'auto' ? '自动，每三小时随季节变' : '固定'}）`
}

function helpText(): string {
  return (
    `现在：${NAMES[settings.look]}；${seasonText()}，${weatherText()}；两人在左起 ${settings.move}%，高 ${settings.size}%。\n` +
    '/ojou          打开设置面板，每一项都有按钮\n' +
    '/ojou live     打开皮肤（黄昏海边，深色模式是夜景）\n' +
    '/ojou off      关闭皮肤\n' +
    '/ojou season 春|夏|秋|冬|auto  季节：两人穿当季的衣服，落叶跟着换（auto 按月份）\n' +
    '/ojou weather 晴|多云|风|雨|雪|雾|auto  天气（auto 每三小时随季节变一次）\n' +
    '/ojou move N   两人离窗口左边多远，占窗口宽的百分比（0–85）\n' +
    '/ojou size N   两人多高，占窗口高的百分比（5–80）\n' +
    '/ojou leaves on|off  落叶：鼠标在窗口里移动时落下几片叶子，点一下撒一把\n' +
    '/ojou pane [off]  侧边小舞台：竖版的黄昏海边，两个人在里面动（off 关上）\n' +
    '/ojou deco on|off  聊天装饰：头像和颜文字、输入框上方的小人和台词、工作中那一行、提示行和状态栏\n' +
    '/ojou voice on|off  角色口吻：闲聊时 Claude 用大小姐和大肥鱼的对话回复（默认关）'
  )
}

export const register: Register = on => {
  registerDecor(on)
  registerVoice(on)
  registerSettings(on)

  let pokes = 0

  // Another mod's theme, or a clear, takes the window from ours: a new block then leaves it be.
  on('theme.set', ($, e, next) => {
    themeState.isOurs = e.backdrop !== undefined && 'scene' in e.backdrop && SCENE_NAME.test(e.backdrop.scene ?? '')

    return next(e)
  })

  on('theme.clear', ($, e, next) => {
    themeState.isOurs = false

    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'ojou',
      description:
        '大小姐的下午茶：不带参数打开设置面板；live 打开 / off 关闭 / season 季节 / weather 天气 / move、size 调位置 / leaves 落叶 / pane 小舞台 / deco 装饰 / voice 口吻',
      argumentHint:
        '[help|live|off|season 春…|weather 晴…|move N|size N|leaves on/off|pane on/off|deco on/off|voice on/off]',
    })
    await loadSettings($)
    await watchSky($)
    await startDecor($)
    await startVoice($)

    if (settings.pane) {
      await $.ui.open({ id: STAGE_PANE, title: STAGE_TITLE })
    }

    if (settings.look === 'live') {
      // While building: the line that would stop Desktop painting the colors.
      const unpainted = COLOR_PROBLEMS.find(line => line.startsWith("Desktop won't paint"))

      if (unpainted !== undefined) {
        $.ui.toast(unpainted)
      }

      const theme = await applyLook($)

      if ('refused' in theme) {
        $.ui.toast(refusedText(theme.refused))
      } else if (theme.set.isDrawn) {
        $.ui.toast(greeting(new Date(), Math.floor(Math.random() * 60), sky))
      }
    }

    return next(e)
  })

  on('command.run', { command: 'ojou' }, async ($, e) => {
    const [word = '', arg] = e.args.trim().toLowerCase().split(/\s+/)

    if (word === '' || word === 'set' || word === '设置' || word === 'panel') {
      const opened = await $.ui.open({ id: SETTINGS_PANE, title: SETTINGS_TITLE, focus: true })

      return { text: opened.isPlaced ? '设置面板已打开。/ojou help 列出全部命令。' : helpText() }
    }

    if (word === 'help' || word === '帮助') {
      return { text: helpText() }
    }

    if (word === 'move' || word === 'size' || word === '位置' || word === '大小') {
      const which = word === 'move' || word === '位置' ? 'move' : 'size'
      const value = Number(arg)

      if (arg === undefined || !Number.isFinite(value)) {
        return {
          text: which === 'move' ? `现在左起 ${settings.move}%。用法：/ojou move 30` : `现在高 ${settings.size}%。用法：/ojou size 20`,
        }
      }

      return { text: await placePair($, which, value) }
    }

    if (word === 'season' || word === '季节') {
      const choice = wordIn(SEASON_WORDS, arg)

      if (choice === undefined) {
        return {
          text: `${arg === undefined ? '' : `不认得“${arg}”。`}现在是${seasonText()}。用法：/ojou season 春|夏|秋|冬|auto`,
        }
      }

      return { text: await chooseSky($, 'season', choice) }
    }

    if (word === 'weather' || word === '天气') {
      const choice = wordIn(WEATHER_WORDS, arg)

      if (choice === undefined) {
        return {
          text: `${arg === undefined ? '' : `不认得“${arg}”。`}现在的天气：${weatherText()}。用法：/ojou weather 晴|多云|风|雨|雪|雾|auto`,
        }
      }

      return { text: await chooseSky($, 'weather', choice) }
    }

    if (word === 'pane' || word === '舞台' || word === '面板') {
      return { text: await showStage($, switchOf(arg) !== false) }
    }

    const toggles: Record<string, readonly [string, (isOn: boolean) => Promise<string>]> = {
      leaves: ['leaves', isOn => switchLeaves($, isOn)],
      落叶: ['leaves', isOn => switchLeaves($, isOn)],
      deco: ['deco', isOn => switchDeco($, isOn)],
      装饰: ['deco', isOn => switchDeco($, isOn)],
      voice: ['voice', isOn => switchVoice($, isOn)],
      口吻: ['voice', isOn => switchVoice($, isOn)],
      角色: ['voice', isOn => switchVoice($, isOn)],
    }
    const toggle = wordIn(toggles, word)

    if (toggle !== undefined) {
      const [name, set] = toggle
      const isOn = switchOf(arg)

      if (isOn !== null) {
        return { text: await set(isOn) }
      }

      const now = name === 'leaves' ? settings.leaves : name === 'voice' ? settings.voice : null

      return { text: `${now === null ? '' : `现在${now ? '开着' : '关着'}。`}用法：/ojou ${name} on 或 /ojou ${name} off` }
    }

    // "/ojou live off" reads as off, "/ojou live on" as on.
    const look = (word === 'live' ? wordIn(ALIASES, arg) : undefined) ?? wordIn(ALIASES, word)

    if (look === undefined) {
      return { text: `不认得“${e.args.trim()}”。/ojou help 列出全部命令，/ojou 打开设置面板。` }
    }

    return { text: await chooseLook($, look) }
  })

  on('ui.render', { component: 'Pane', requestId: STAGE_PANE }, ($, e) => {
    if (e.surface === 'terminal') {
      const { Text } = $.ui.resolve(e)

      return <Text dimColor>小舞台只在桌面应用里画得出来。</Text>
    }

    const { Svg } = $.ui.resolve(e)
    // The pane gives its body in character cells: bodyColumns across, scroll.bodyRows down. At about
    // STAGE_CELL_PX by STAGE_ROW_PX each that is its size in pixels (measured off a screenshot). The
    // stage keeps its ground, sea and the two of them at the bottom and shows more sky the taller the
    // pane is: the viewBox grows upward (the sky runs up to STAGE_TOP).
    const width = clamp(Math.round(e.props.bodyColumns * STAGE_CELL_PX), STAGE_MIN_PX, STAGE_MAX_PX)
    const room = Math.round(e.props.scroll.bodyRows * STAGE_ROW_PX) - STAGE_ROW_PX
    const tall = (STAGE_H - STAGE_TOP) / STAGE_W                  // the most sky the drawing has
    const height = clamp(room, Math.round(width * (STAGE_H / STAGE_W)), Math.round(width * tall))
    const viewHeight = Math.round((STAGE_W * height) / width)
    const source = STAGE.replace(
      `viewBox="0 0 ${STAGE_W} ${STAGE_H}"`,
      `viewBox="0 ${STAGE_H - viewHeight} ${STAGE_W} ${viewHeight}"`,
    )

    // Framed (isInteractive): SMIL animation runs there.
    return (
      <Svg
        source={source}
        width={width}
        height={height}
        alt="黄昏的海边，大小姐捧着茶杯，大肥鱼捧着饭蹦蹦跳跳"
        isInteractive
      />
    )
  })

  // The person closing the stage from its mark: it stays closed in later sessions too.
  on('ui.close', { id: STAGE_PANE }, async ($, e, next) => {
    if (e.origin.kind === 'person') {
      settings.pane = false
      await $.store.set('pane', false)
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    const named = SCENE_NAME.exec(e.props.scene)

    if (named === null || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }

    const { Shader, Svg } = $.ui.resolve(e)
    const shown: Sky = isSeason(named[3]) && isWeather(named[4]) ? { season: named[3], weather: named[4] } : { ...sky }
    const vars = `--m:${Number(named[1]) / 100};--s:${Number(named[2]) / 100}`
    const scene = (
      <Svg
        source={dress(SCENES[shown.season], WEATHER[shown.weather], MARKERS).replace(SCENE_VARS, vars)}
        alt={`${SEASON_NAMES[shown.season]}天${WEATHER_ALT[shown.weather][0]}的海边，Claude 大小姐捧着茶杯，大肥鱼捧着一碗白米饭${WEATHER_ALT[shown.weather][1]}`}
        isInteractive
      />
    )

    if (!settings.leaves || e.surface !== 'desktop') {
      return scene
    }

    // What falls follows the season and the weather: petals, leaves, snowflakes or raindrops.
    const values = { season: SEASONS.indexOf(shown.season), weather: WEATHERS.indexOf(shown.weather) }

    return (
      <Shader module="./leaves.ts" values={values}>
        {scene}
      </Shader>
    )
  })

  // A click on the pair in the bare backdrop: whichever was clicked says something.
  on('ui.pointer', ($, e, next) => {
    const named = SCENE_NAME.exec(e.scene)

    if (named === null) {
      return next(e)
    }

    const who = pairAt(named, e.x, e.y)

    if (who !== undefined) {
      pokes += 1
      $.ui.toast(pokeLine(who, pokes))
    }

    return next(e)
  })
}
