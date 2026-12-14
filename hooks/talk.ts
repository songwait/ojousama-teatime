// What the two of them say and how they look: a mood read off a message's words, a kaomoji for each
// character and mood, the line above the prompt after a turn, and words that follow the time of day.
// All plain functions of their input, so a redraw or a test gets the same answer.

export type Mood = 'fret' | 'proud' | 'curious' | 'happy' | 'calm'

// Words that set a mood. A message takes the mood whose word comes first in it.
const MOOD_WORDS: ReadonlyArray<readonly [Exclude<Mood, 'calm'>, RegExp]> = [
  ['fret', /报错|错误|失败|出错|异常|崩溃|崩了|挂了|卡住|卡死|不行|没法|不全|不对|问题|bug|error|fail|exception|crash|broken/i],
  ['proud', /通过|成功|修好|搞定|完成|推送|提交了|已更新|好了|全绿|done|passed|success|fixed|merged|✓|✔/i],
  ['curious', /[吗呢][？?。]?\s*$|怎么|为什么|如何|能不能|可不可以|要不要|是不是|[？?]\s*$/],
  ['happy', /哈哈|嘿嘿|谢谢|感谢|好耶|太好了|好棒|可爱|喜欢|ciallo|[☆★♪]/i],
]

export function moodOf(text: string): Mood {
  let mood: Mood = 'calm'
  let first = Infinity

  for (const [name, words] of MOOD_WORDS) {
    const at = text.search(words)

    if (at >= 0 && at < first) {
      mood = name
      first = at
    }
  }

  return mood
}

export type Who = 'ojou' | 'feiyu'

export const FACES: Record<Who, Record<Mood, readonly string[]>> = {
  ojou: {
    calm: ['(￣ー￣)', '( ˘ω˘ )', '(￣▽￣)ノ☕', '( ´ ▽ ` )ﾉ'],
    proud: ['(￣︶￣)↗', '( •̀ ω •́ )✧', '(｀・ω・´)ゞ', '(￣^￣)ゞ'],
    fret: ['(；′⌒`)', '(・_・;)', '(￣ヘ￣;)', '( ˘•ω•˘ )'],
    curious: ['(・ω・)?', '( ˙-˙ )?', '(｡･ω･｡)?', '(￢_￢)?'],
    happy: ['(〃▽〃)', '(・ω<)☆', '(≧◡≦)', '(*´▽`*)'],
  },
  feiyu: {
    calm: ['(*^▽^*)', '٩(ˊᗜˋ*)و', "(〃'▽'〃)", 'o(*≧▽≦)ツ🍚'],
    proud: ['(๑•̀ㅂ•́)و✧', '＼(^o^)／', 'ヾ(≧▽≦*)o', '(ง •̀_•́)ง'],
    fret: ['(；´д｀)ゞ', '(⊙_⊙;)', '(>_<)', 'ヽ(°〇°)ﾉ'],
    curious: ['(・∀・)?', '(｡ŏ_ŏ)?', '(๑•̀ω•́)?', '(・o・)?'],
    happy: ['(≧▽≦)', '(ノ>ω<)ノ', '(*≧ω≦)', '(⁄ ⁄•⁄ω⁄•⁄ ⁄)'],
  },
}

function hashOf(text: string): number {
  let hash = 0

  for (const ch of text) {
    hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) | 0
  }

  return Math.abs(hash)
}

function pick<T>(list: readonly T[], index: number): T {
  return list[index % list.length] ?? list[0]!
}

// A text this long, or one that ends a sentence, says enough to read a mood off.
const READ_AFTER = 16
const SENTENCE_END = /[。！？!?.…～~)）]\s*$/

// A streaming reply's text grows chunk by chunk: one that extends a text seen lately keeps its face.
const GROWING_MS = 30_000
const SEEN_MAX = 400
const seen = new Map<string, { face: string; at: number }>()

/** The face beside a message, empty until its text says enough; the same face as its text grows. */
export function faceFor(who: Who, text: string, now: number = Date.now()): string {
  const known = seen.get(text)

  if (known !== undefined) {
    known.at = now

    return known.face
  }

  const faces = FACES[who]
  const own = new Set(Object.values(faces).flat())
  let grown = ''

  for (const [earlier, entry] of seen) {
    if (earlier.length > grown.length && now - entry.at < GROWING_MS && own.has(entry.face) && text.startsWith(earlier)) {
      grown = earlier
    }
  }

  const kept = seen.get(grown)?.face

  if (kept === undefined && text.trim().length < READ_AFTER && !SENTENCE_END.test(text)) {
    return ''
  }

  const face = kept ?? pick(faces[moodOf(text)], hashOf(text))

  seen.delete(grown)
  seen.set(text, { face, at: now })

  if (seen.size > SEEN_MAX) {
    seen.delete(seen.keys().next().value ?? '')
  }

  return face
}

export type DayPart = 'late' | 'morning' | 'noon' | 'afternoon' | 'evening'

export function dayPart(hour: number): DayPart {
  return hour < 5 ? 'late' : hour < 11 ? 'morning' : hour < 14 ? 'noon' : hour < 18 ? 'afternoon' : 'evening'
}

const TIME_LINES: Record<DayPart, readonly string[]> = {
  late: ['大小姐：都这么晚了，早点睡。', '大肥鱼：夜宵时间！……不对，该睡觉啦。', '大小姐：本小姐的茶都换成热牛奶了，快去睡。'],
  morning: ['大肥鱼：早饭吃了吗？我吃了三碗！', '大小姐：早。先把今天要做的理一理。'],
  noon: ['大肥鱼：午饭时间到！白米饭冲呀！', '大小姐：吃完饭再写，不差这一会儿。'],
  afternoon: ['大小姐：下午茶的时间。', '大肥鱼：大小姐，点心我偷吃了一块～'],
  evening: ['大肥鱼：晚饭吃什么？我投白米饭一票！', '大小姐：今天辛苦了。'],
}

const WEEKEND_LINES = ['大肥鱼：周末还在写代码，好厉害！', '大小姐：周末也别太累了。']

// Lines that take turns when nothing else has something to say.
const CALM_LINES = [
  '大肥鱼：大小姐，饭盛好啦！',
  '大小姐：……再改完这一处就去吃。',
  '大肥鱼：这个 bug 交给我！',
  '大小姐：测试跑过了，才算做完。',
  '大肥鱼：今天也要吃饱饱再写代码～',
  '大小姐：别忘了提交。',
  '大肥鱼：大小姐，你的茶要凉啦。',
  '大小姐：想清楚再动手，不急。',
]

const MOOD_LINES: Record<Exclude<Mood, 'calm'>, readonly string[]> = {
  fret: ['大肥鱼：别急别急，我陪你一起查！', '大小姐：先看报错，再动手。', '大肥鱼：bug 跑不远的，包围它！'],
  proud: ['大小姐：哼，本小姐早说过没问题。', '大肥鱼：好耶！今晚加一碗饭！', '大小姐：做完了，喝口茶吧。'],
  curious: ['大小姐：还有想问的，尽管问。', '大肥鱼：我也想知道！'],
  happy: ['大肥鱼：嘿嘿，大小姐笑了～', '大小姐：……也、也不是很开心啦。'],
}

const ABORTED_LINES = ['大小姐：打断也没关系，你说。', '大肥鱼：停！收到～']
const TROUBLE_LINES = ['大肥鱼：网好像打了个嗝，再试一次？', '大小姐：连接断了，不是你的错。']

export const WORKING_LINE = '大肥鱼：在跑了在跑了……'

function isWeekend(now: Date): boolean {
  return now.getDay() === 0 || now.getDay() === 6
}

function timeLine(now: Date, index: number): string {
  if (isWeekend(now) && index % 2 === 1) {
    return pick(WEEKEND_LINES, index)
  }

  return pick(TIME_LINES[dayPart(now.getHours())], index)
}

/** The line above the prompt once a turn has ended: by how it ended and what the reply says. */
export function lineAfter(turn: { reason: string; answer: string }, now: Date, count: number): string {
  if (turn.reason === 'aborted') {
    return pick(ABORTED_LINES, count)
  }

  if (turn.reason !== 'answer') {
    return pick(TROUBLE_LINES, count)
  }

  const mood = moodOf(turn.answer)

  if (mood !== 'calm') {
    return pick(MOOD_LINES[mood], count)
  }

  // Late at night every other calm turn says so; otherwise one in three.
  const isTimely = dayPart(now.getHours()) === 'late' ? count % 2 === 0 : count % 3 === 0

  return isTimely ? timeLine(now, count) : pick(CALM_LINES, count)
}

/** The line above the prompt before the first turn. */
export function firstLine(now: Date): string {
  return timeLine(now, 0)
}

const GREETINGS: Record<DayPart, readonly string[]> = {
  late: ['大小姐：这么晚还来？……本小姐陪你一会儿。', '大肥鱼：夜猫子你好！我也还没睡～'],
  morning: ['大肥鱼：早上好！饭盛好啦，今天也一起写代码吧～', '大小姐：早安。今天也请多指教。'],
  noon: ['大肥鱼：中午好！吃饱了再开工！', '大小姐：午安。茶刚泡好。'],
  afternoon: ['大小姐：下午好。要来杯茶吗？', '大肥鱼：下午好！点心时间～'],
  evening: ['大肥鱼：晚上好！晚饭吃了没？', '大小姐：晚上好。别熬太晚，本小姐会担心的。'],
}

/** The toast when the skin opens, by the time of day; `index` picks among the lines. */
export function greeting(now: Date, index: number): string {
  if (isWeekend(now) && index % 3 === 2) {
    return pick(WEEKEND_LINES, index)
  }

  return pick(GREETINGS[dayPart(now.getHours())], index)
}

// What each says when clicked in the backdrop.
const POKES: Record<Who, readonly string[]> = {
  ojou: ['大小姐：……戳本小姐做什么。', '大小姐：茶要洒了！', '大小姐：哼，有事就说。'],
  feiyu: ['大肥鱼：嘿嘿，被你发现啦！', '大肥鱼：要一起吃饭吗？', '大肥鱼：别戳啦，饭要洒了～'],
}

export function pokeLine(who: Who, count: number): string {
  return pick(POKES[who], count)
}

const IDLE_WORDS: Record<DayPart, string> = {
  late: '大小姐在打盹',
  morning: '大小姐在吃早点',
  noon: '大肥鱼在吃饭',
  afternoon: '大小姐在喝下午茶',
  evening: '大小姐在喝茶',
}

/** The word after the hint under an idle, empty prompt. */
export function idleWord(now: Date): string {
  return IDLE_WORDS[dayPart(now.getHours())]
}
