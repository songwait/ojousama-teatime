import type { ThemeColors, ThemeResult, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import { makeColors } from './make-colors.js'

// The look's data: the palette, how the messages are drawn, and the sound.

const ROLES = {
  accent: '#d9703f',
  danger: '#c43d3a',
  success: '#4f8a55',
  warning: '#c88a16',
  pro: '#4d6bfe',
}

// Peach paper by day.
const LIGHT = {
  gray: {
    anchors: {
      'surface-0': '#f7ece4',
      'surface-1': '#fbf3ec',
      'surface-2': '#fef9f4',
      'surface-3': '#fef9f4',
      'text-primary': '#2d211d',
      'text-secondary': '#5b4740',
      'text-muted': '#76625a',
    },
  },
}

// Night sea by night.
const DARK = {
  gray: {
    anchors: {
      'surface-0': '#121528',
      'surface-1': '#181c33',
      'surface-2': '#1e2340',
      'surface-3': '#232846',
      'text-primary': '#f4ede6',
      'text-secondary': '#d3cbc9',
      'text-muted': '#a7a0b0',
    },
  },
}

const MADE = makeColors({ label: '大小姐的下午茶', roles: ROLES, light: LIGHT, dark: DARK })

// The person's messages in a whale-blue bubble (大肥鱼's side), Claude's in cream (大小姐's).
export const COLORS: ThemeColors = {
  ...MADE.theme,
  inputs: {
    light: {
      ...MADE.theme.inputs.light,
      'bg-user-message': '#e6eff9',
      'text-user-message': '#1d2735',
      'bg-assistant-message': '#fff8f1',
      'text-assistant-message': '#2d211d',
    },
    dark: {
      ...MADE.theme.inputs.dark,
      'bg-user-message': '#1f2b4d',
      'text-user-message': '#e9eefb',
      'bg-assistant-message': '#262238',
      'text-assistant-message': '#f4ede6',
    },
  },
}

export const COLOR_PROBLEMS = MADE.problems

// The corner by each avatar is tight: 大小姐's at the top left, 大肥鱼's at the top right.
export const STYLE: ThemeStyle = {
  UserMessage: {
    backgroundColor: 'bg-user-message',
    color: 'text-user-message',
    borderColor: 'border-pro',
    borderWidth: 1,
    radius: [18, 4, 18, 18],
    shadow: { y: 2, blur: 8, color: '#2b4a7a26' },
    paddingX: 14,
    paddingY: 10,
  },
  AssistantMessage: {
    backgroundColor: 'bg-assistant-message',
    color: 'text-assistant-message',
    borderColor: 'border-accent',
    borderWidth: 1,
    radius: [4, 18, 18, 18],
    shadow: { y: 2, blur: 10, color: '#5a2a1a1f' },
    paddingX: 16,
    paddingY: 12,
  },
}

// Waves on the shore and a far chime now and then; a spoon on a teacup when a reply is done.
export const SOUND: ThemeSound = {
  ambience: {
    layers: [
      { wave: 'brown', drone: true, gain: 0.22, filter: { type: 'lowpass', hz: 420, to: 900 }, tremolo: { hz: 0.11, depth: 0.55 } },
      { wave: 'pink', drone: true, gain: 0.06, filter: { type: 'highpass', hz: 2500 }, tremolo: { hz: 0.11, depth: 0.7 } },
      { wave: 'bell', notes: ['E6', 'G6', 'A6', 'C7', 'D7'], scatter: 0.04, gain: 0.07, release: 2.5 },
    ],
    reverb: 0.35,
  },
  cues: {
    send: { layers: [{ wave: 'triangle', notes: ['G5'], gain: 0.22, release: 0.18, glide: 5 }] },
    tool: { layers: [{ wave: 'sine', notes: ['C6'], gain: 0.07, release: 0.05 }] },
    done: { layers: [{ wave: 'bell', notes: ['E5', 'G5', 'C6'], step: 0.09, gain: 0.28, release: 1.4 }], reverb: 0.3 },
    ask: { layers: [{ wave: 'bell', notes: ['C6', 'A5'], step: 0.14, gain: 0.26, release: 0.9 }] },
    error: { layers: [{ wave: 'triangle', notes: ['E4', 'C4'], step: 0.16, gain: 0.2, release: 0.35 }] },
    compact: { layers: [{ wave: 'pink', gain: 0.12, attack: 0.05, release: 0.6, filter: { type: 'bandpass', hz: 800, to: 300 } }] },
    click: { layers: [{ wave: 'bell', notes: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'], gain: 0.22, release: 1.1 }], reverb: 0.25 },
  },
}

type ThemeSetter = { theme: { set: (args: ThemeSetArgs) => Promise<ThemeResult> } }

/** Sets the look with style and sound, dropping what this build refuses. */
export async function setLook($: ThemeSetter, base: ThemeSetArgs): Promise<{ set: ThemeResult; dropped: string[] }> {
  const tries: [ThemeSetArgs, string[]][] = [
    [{ ...base, style: STYLE, sound: SOUND }, []],
    [{ ...base, style: STYLE }, ['sound']],
    [base, ['style', 'sound']],
  ]
  let last: unknown

  for (const [args, dropped] of tries) {
    try {
      return { set: await $.theme.set(args), dropped }
    } catch (error) {
      last = error
    }
  }

  throw last
}
