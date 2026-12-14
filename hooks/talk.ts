// What the two of them say and how they look: a mood read off a message's words, a kaomoji for each
// character and mood, the line above the prompt after a turn and while one runs, greetings, what each
// says when clicked, and words that follow the time of day, the weekday, the season and a few dates.
// All plain functions of their input, so a redraw or a test gets the same answer.

export type Mood = 'fret' | 'proud' | 'curious' | 'happy' | 'calm'

// Words that set a mood. A message takes the mood whose word comes first in it.
const MOOD_WORDS: ReadonlyArray<readonly [Exclude<Mood, 'calm'>, RegExp]> = [
  ['fret', /报错|错误|失败|出错|异常|崩溃|崩了|挂了|卡住|卡死|超时|冲突|找不到|不行|没法|不全|不对|问题|bug|error|fail|exception|crash|broken|timeout|conflict|not found/i],
  ['proud', /通过|成功|修好|搞定|完成|推送|提交了|已更新|上线了|发布了|好了|全绿|done|passed|success|fixed|merged|lgtm|✓|✔|🎉/i],
  ['curious', /[吗呢][？?。]?\s*$|怎么|为什么|如何|能不能|可不可以|要不要|是不是|[？?]\s*$/],
  ['happy', /哈哈|嘿嘿|谢谢|感谢|好耶|太好了|好棒|厉害|可爱|喜欢|开心|有趣|好玩|ciallo|\bnice\b|\bcool\b|[☆★♪😊😂]/i],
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
    calm: ['(￣ー￣)', '( ˘ω˘ )', '(￣▽￣)ノ☕', '( ´ ▽ ` )ﾉ', '(´-ω-`)☕', '( ˘▽˘)', '(￣～￣)', '( ˙▿˙ )'],
    proud: ['(￣︶￣)↗', '( •̀ ω •́ )✧', '(｀・ω・´)ゞ', '(￣^￣)ゞ', '(￣▽￣)ｂ', '(＾ｰ^)ノ', '( ˘▽˘)っ☕', '(｀∀´)ｂ'],
    fret: ['(；′⌒`)', '(・_・;)', '(￣ヘ￣;)', '( ˘•ω•˘ )', '(；￣ェ￣)', '(￣□￣;)', '(＠_＠;)', '(；一_一)'],
    curious: ['(・ω・)?', '( ˙-˙ )?', '(｡･ω･｡)?', '(￢_￢)?', '( ・ˍ・)?', '(￣ω￣;)?', '(・ε・)?', '( ºΔº )?'],
    happy: ['(〃▽〃)', '(・ω<)☆', '(≧◡≦)', '(*´▽`*)', '(〃∀〃)', '(๑´ㅂ`๑)', '(´▽`ʃ♡ƪ)', '(*/ω＼*)'],
  },
  feiyu: {
    calm: ['(*^▽^*)', '٩(ˊᗜˋ*)و', "(〃'▽'〃)", 'o(*≧▽≦)ツ🍚', '(｡・ω・｡)', '( ´ ▽ ` )🍚', '(＾▽＾)', '(๑˃ᴗ˂)ﻭ'],
    proud: ['(๑•̀ㅂ•́)و✧', '＼(^o^)／', 'ヾ(≧▽≦*)o', '(ง •̀_•́)ง', '٩(◕‿◕｡)۶', '(ﾉ´ヮ`)ﾉ*: ･ﾟ', 'o(￣▽￣)ｄ', '＼(≧▽≦)／'],
    fret: ['(；´д｀)ゞ', '(⊙_⊙;)', '(>_<)', 'ヽ(°〇°)ﾉ', '(°ー°〃)', '(T_T)', '(＞﹏＜)', '(ﾟДﾟ;)'],
    curious: ['(・∀・)?', '(｡ŏ_ŏ)?', '(๑•̀ω•́)?', '(・o・)?', '(￣o￣)?', '( ・∀・)?', '(•ө•)?', '(o・ω・o)?'],
    happy: ['(≧▽≦)', '(ノ>ω<)ノ', '(*≧ω≦)', '(⁄ ⁄•⁄ω⁄•⁄ ⁄)', '(๑>◡<๑)', '♪(´▽｀)', '(≧∇≦)ﾉ', 'ヽ(✿ﾟ▽ﾟ)ノ'],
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

/** The `count`th line of `list` in an order shuffled by `seed`, so each day runs through them anew. */
function inTurn(list: readonly string[], count: number, seed: string): string {
  return pick([...list].sort((a, b) => hashOf(seed + a) - hashOf(seed + b)), count)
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

type Season = 'spring' | 'summer' | 'autumn' | 'winter'

function seasonOf(now: Date): Season {
  const month = now.getMonth() + 1

  return month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn'
}

function dayOf(now: Date): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
}

export const TIME_LINES: Record<DayPart, readonly string[]> = {
  late: [
    '大小姐：都这么晚了，早点睡。',
    '大肥鱼：夜宵时间！……不对，该睡觉啦。',
    '大小姐：本小姐的茶都换成热牛奶了，快去睡。',
    '大小姐：熬夜写的代码，明早要再看一遍。',
    '大肥鱼：星星都出来了，我们也收工吧～',
    '大肥鱼：哈——欠——我、我还能陪你！',
  ],
  morning: [
    '大肥鱼：早饭吃了吗？我吃了三碗！',
    '大小姐：早。先把今天要做的理一理。',
    '大小姐：早上的红茶最提神。',
    '大肥鱼：早上好呀！今天也是元气满满的一天！',
    '大小姐：清早脑子最清楚，先做最难的那件。',
  ],
  noon: [
    '大肥鱼：午饭时间到！白米饭冲呀！',
    '大小姐：吃完饭再写，不差这一会儿。',
    '大肥鱼：吃饱了才有力气抓 bug！',
    '大小姐：饭后别马上坐着，走两步。',
    '大肥鱼：大小姐要不要尝尝我的饭团？',
  ],
  afternoon: [
    '大小姐：下午茶的时间。',
    '大肥鱼：大小姐，点心我偷吃了一块～',
    '大小姐：司康要配果酱，这是规矩。',
    '大肥鱼：下午有点困……喝口大小姐的茶就好啦！',
    '大小姐：犯困的话，先做点轻松的活。',
  ],
  evening: [
    '大肥鱼：晚饭吃什么？我投白米饭一票！',
    '大小姐：今天辛苦了。',
    '大小姐：天黑了，海边的风有点凉。',
    '大肥鱼：晚上的海好安静，适合写代码～',
    '大小姐：做不完的留给明天，本小姐准了。',
  ],
}

export const WEEKEND_LINES = [
  '大肥鱼：周末还在写代码，好厉害！',
  '大小姐：周末也别太累了。',
  '大肥鱼：周末就该睡到自然醒，再吃一大碗饭！',
  '大小姐：周末写点自己喜欢的东西吧。',
  '大小姐：……周末陪你，本小姐也没有别的安排。',
]

const WEEKDAY_LINES: Record<number, readonly string[]> = {
  1: ['大肥鱼：周一啦！多吃一碗饭给自己打气！', '大小姐：周一，慢慢进入状态就好。'],
  5: ['大肥鱼：周五啦！周末想吃什么？', '大小姐：周五了，收尾的活别留到下周。'],
}

const SEASON_LINES: Record<Season, readonly string[]> = {
  winter: [
    '大小姐：天冷，手暖了再敲键盘。',
    '大肥鱼：冬天的热米饭最幸福了！',
    '大小姐：茶要趁热喝，冬天尤其是。',
    '大肥鱼：外面好冷，我们在屋里一起加油～',
  ],
  spring: [
    '大小姐：春天了，窗外的花开了没有？',
    '大肥鱼：春天适合种下新功能！',
    '大小姐：春困也不是偷懒的理由。',
    '大肥鱼：大小姐，我们去看樱花吧！',
  ],
  summer: [
    '大肥鱼：好热！想吃冰镇西瓜！',
    '大小姐：天热，冰红茶给你。',
    '大肥鱼：夏天的海边最好玩啦！',
    '大小姐：电脑也怕热，别让它太辛苦。',
  ],
  autumn: [
    '大小姐：秋天的枫叶，和本小姐的裙子很配吧。',
    '大肥鱼：秋天新米上市！',
    '大小姐：秋高气爽，正好把旧代码收拾干净。',
    '大肥鱼：落叶好多，我来扫！',
  ],
}

// A few dates, by month and day.
const DATE_LINES: Record<string, readonly string[]> = {
  '1-1': ['大肥鱼：新年快乐！今年也要一起吃很多饭！', '大小姐：新年快乐。今年也请多指教。'],
  '5-1': ['大肥鱼：劳动节还在劳动，给你点赞！', '大小姐：节日就该休息，这是命令。'],
  '10-1': ['大肥鱼：国庆快乐！放假啦！', '大小姐：假期也写代码？……随你，别太累。'],
  '10-24': ['大肥鱼：今天是 1024 程序员节！加鸡腿！', '大小姐：1024，节日快乐。今天少写点 bug。'],
  '12-24': ['大小姐：平安夜，本小姐给你泡了一杯热可可。', '大肥鱼：平安夜要吃苹果！吃米饭也行吧？'],
  '12-25': ['大肥鱼：圣诞快乐！鲸鱼也想要礼物！', '大小姐：圣诞快乐。礼物？……测试全过就是礼物。'],
  '12-31': ['大小姐：一年的最后一天了，辛苦了。', '大肥鱼：跨年要一起倒数哦！'],
}

function dateLines(now: Date): readonly string[] | undefined {
  return DATE_LINES[`${now.getMonth() + 1}-${now.getDate()}`]
}

// Lines that take turns when nothing else has something to say.
export const CALM_LINES = [
  '大肥鱼：大小姐，饭盛好啦！',
  '大小姐：……再改完这一处就去吃。',
  '大肥鱼：这个 bug 交给我！',
  '大小姐：测试跑过了，才算做完。',
  '大肥鱼：今天也要吃饱饱再写代码～',
  '大小姐：别忘了提交。',
  '大肥鱼：大小姐，你的茶要凉啦。',
  '大小姐：想清楚再动手，不急。',
  '大小姐：嗯，继续。本小姐在听。',
  '大肥鱼：我把键盘擦干净了！……上面有饭粒。',
  '大小姐：一次只改一件事，回头才找得到。',
  '大肥鱼：写完这段，奖励自己一碗饭！',
  '大小姐：名字起好一点，三个月后你会感谢自己。',
  '大肥鱼：鲸鱼游得慢，可是从来不停哦～',
  '大小姐：茶续上了。你也喝点水。',
  '大肥鱼：大小姐说“还行”，意思就是“很好”！',
  '大小姐：慢一点没关系，做对比较要紧。',
  '大肥鱼：我在旁边加油！加油加油！',
  '大小姐：坐直，肩膀放松。',
  '大肥鱼：今天的米饭特别香，一定是好兆头！',
  '大小姐：先读懂，再动手。',
  '大肥鱼：卡住的时候，起来走两步，灵感就来啦～',
  '大小姐：本小姐的茶，可不是谁都能喝的。……你例外。',
  '大肥鱼：大小姐偷偷看你的代码好久了～',
  '大肥鱼：咕噜咕噜——是我肚子在叫，不是你的电脑！',
  '大小姐：累了就说，本小姐不会笑你。',
  '大肥鱼：我会一直在这儿陪你！',
  '大小姐：报错不会骗人，读完它。',
  '大肥鱼：再来一碗！……我是说，再来一个功能！',
]

export const MOOD_LINES: Record<Exclude<Mood, 'calm'>, readonly string[]> = {
  fret: [
    '大肥鱼：别急别急，我陪你一起查！',
    '大小姐：先看报错，再动手。',
    '大肥鱼：bug 跑不远的，包围它！',
    '大小姐：先复现，再修。猜是修不好的。',
    '大肥鱼：没事没事，吃口饭再战！',
    '大小姐：深呼吸。再难的问题，也是一行一行解开的。',
    '大肥鱼：我去翻日志！大小姐去泡茶！',
    '大小姐：……本小姐在呢，慌什么。',
  ],
  proud: [
    '大小姐：哼，本小姐早说过没问题。',
    '大肥鱼：好耶！今晚加一碗饭！',
    '大小姐：做完了，喝口茶吧。',
    '大肥鱼：成功啦！鲸鱼喷水庆祝～',
    '大小姐：干得不错。……本小姐只是陈述事实。',
    '大肥鱼：全绿了！像刚插好的秧苗一样！',
    '大小姐：做得漂亮。',
    '大肥鱼：大小姐刚才偷偷笑了！我看见了！',
  ],
  curious: [
    '大小姐：还有想问的，尽管问。',
    '大肥鱼：我也想知道！',
    '大小姐：好问题。慢慢说，本小姐听着。',
    '大肥鱼：问得好！我举手旁听～',
    '大小姐：不懂就问，这不丢人。',
    '大肥鱼：问号越多，饭量越大！……好像没有关系。',
  ],
  happy: [
    '大肥鱼：嘿嘿，大小姐笑了～',
    '大小姐：……也、也不是很开心啦。',
    '大肥鱼：开心！转圈圈！',
    '大小姐：你高兴就好。……本小姐也还行。',
    '大肥鱼：谢谢你！我请你吃饭！',
    '大小姐：不用谢。……下次也可以来找本小姐。',
  ],
}

// What a reply is about, by its words, and what they say to it.
type Topic = 'tests' | 'git' | 'tidy' | 'docs' | 'removal' | 'speed' | 'release' | 'looks'

const TOPIC_WORDS: ReadonlyArray<readonly [Topic, RegExp]> = [
  ['removal', /删除|删掉|移除|清空|\brm -|\bdelet|\bremov/i],
  ['release', /发布|上线|部署|版本号|\breleas|\bdeploy/i],
  ['git', /提交|推送|合并|分支|\bcommit|\bpush|\bmerg|\bbranch|\brebase/i],
  ['tests', /测试|单测|用例|\btests?\b/i],
  ['speed', /性能|优化|加速|缓存|耗时|毫秒|\bperformance|\boptimi[sz]|\bcach|\blatency/i],
  ['tidy', /重构|整理|清理|简化|\brefactor|\bclean ?up|\bsimplif/i],
  ['docs', /文档|注释|README|\bdocs?\b/i],
  ['looks', /界面|样式|颜色|动画|图标|布局|\bcss\b|\blayout|\banimat/i],
]

export const TOPIC_LINES: Record<Topic, readonly string[]> = {
  tests: ['大小姐：测试是代码说实话的地方。', '大肥鱼：测试一个个变绿，好治愈～', '大小姐：有测试兜着，改起来才安心。'],
  git: ['大肥鱼：提交啦！代码出发～', '大小姐：提交说明写清楚了吗？', '大肥鱼：推上去啦，鲸鱼游到云上去咯！'],
  tidy: ['大小姐：收拾干净，看着就舒服。', '大肥鱼：大扫除！把灰都扫走！', '大小姐：少一行，就少一个藏 bug 的地方。'],
  docs: ['大小姐：文档写好，以后的人会感激你。', '大肥鱼：我最喜欢写得清清楚楚的说明了！'],
  removal: ['大小姐：删之前，确认过了吧？', '大肥鱼：删得好干净……有备份吧？'],
  speed: ['大肥鱼：变快啦！比我吃饭还快！', '大小姐：快不快，要量过才算。'],
  release: ['大小姐：发布之前，再看一眼。', '大肥鱼：新版本出炉！热乎的！'],
  looks: ['大小姐：好看的东西，本小姐喜欢。', '大肥鱼：哇，变漂亮了！'],
}

function topicOf(text: string): Topic | undefined {
  let topic: Topic | undefined
  let first = Infinity

  for (const [name, words] of TOPIC_WORDS) {
    const at = text.search(words)

    if (at >= 0 && at < first) {
      topic = name
      first = at
    }
  }

  return topic
}

// A reply this long gets a line about its length now and then.
const LONG_REPLY = 1500
const LONG_LINES = ['大肥鱼：好长！我先盛碗饭慢慢看～', '大小姐：内容不少，挑要紧的先看。']

// Lines for a few round numbers of turns.
const MILESTONES: Record<number, string> = {
  10: '大小姐：已经十轮了。喝口茶，歇一歇。',
  30: '大肥鱼：三十轮了！你比我吃饭还认真！',
  50: '大小姐：五十轮……本小姐的茶都续了好几回了。',
  100: '大肥鱼：一百轮！！今天值得一大碗饭！',
}

export const ABORTED_LINES = [
  '大小姐：打断也没关系，你说。',
  '大肥鱼：停！收到～',
  '大小姐：想到更好的主意了？说来听听。',
  '大肥鱼：刹车！鲸鱼掉头～',
  '大小姐：嗯，换个方向也好。',
]

export const REFUSED_LINES = [
  '大小姐：这件事，本小姐不能帮忙。换个法子吧。',
  '大肥鱼：这个不行……我们做点别的吧？',
  '大小姐：有些事不能做，本小姐有分寸。',
]

export const TROUBLE_LINES = [
  '大肥鱼：网好像打了个嗝，再试一次？',
  '大小姐：连接断了，不是你的错。',
  '大肥鱼：信号被海浪冲走了……再来一次！',
  '大小姐：出了点状况，稍等再试就好。',
  '大肥鱼：卡住了？我去戳戳服务器！',
]

export const WORKING_LINES = [
  '大肥鱼：在跑了在跑了……',
  '大小姐：别催，好茶要慢慢泡。',
  '大肥鱼：我去搬工具箱！',
  '大小姐：本小姐在想，安静一下。',
  '大肥鱼：嘿咻嘿咻，干活中！',
  '大小姐：稍等，马上就好。',
  '大肥鱼：鲸鱼全速前进！',
  '大小姐：……嗯，有头绪了。',
]

/** The line above the prompt while a turn runs; `count` is the turns before it. */
export function workingLine(count: number): string {
  return pick(WORKING_LINES, count)
}

function isWeekend(now: Date): boolean {
  return now.getDay() === 0 || now.getDay() === 6
}

// A line for the moment: on a marked date every other one is the date's; one in three is about the
// weekday, the weekend or the season; the rest about the time of day.
function timeLine(now: Date, index: number): string {
  const day = dayOf(now)
  const onDate = dateLines(now)

  if (onDate !== undefined && index % 2 === 0) {
    return pick(onDate, index / 2)
  }

  if (index % 3 === 1) {
    const week = isWeekend(now) ? WEEKEND_LINES : WEEKDAY_LINES[now.getDay()] ?? []

    return inTurn([...week, ...SEASON_LINES[seasonOf(now)]], index, day)
  }

  return inTurn(TIME_LINES[dayPart(now.getHours())], index, day)
}

/** The line above the prompt once a turn has ended: by how it ended, what the reply says and what it
 * is about, and otherwise by the moment. `count` is the turns so far. */
export function lineAfter(turn: { reason: string; answer: string }, now: Date, count: number): string {
  const day = dayOf(now)

  if (turn.reason === 'aborted') {
    return inTurn(ABORTED_LINES, count, day)
  }

  if (turn.reason === 'refusal') {
    return inTurn(REFUSED_LINES, count, day)
  }

  if (turn.reason !== 'answer') {
    return inTurn(TROUBLE_LINES, count, day)
  }

  const milestone = MILESTONES[count]

  if (milestone !== undefined) {
    return milestone
  }

  const mood = moodOf(turn.answer)

  if (mood === 'fret') {
    return inTurn(MOOD_LINES.fret, count, day)
  }

  // What the reply is about speaks for a calm reply, and for every other one with a mood.
  const topic = topicOf(turn.answer)

  if (topic !== undefined && (mood === 'calm' || count % 2 === 0)) {
    return inTurn(TOPIC_LINES[topic], count, day)
  }

  if (mood !== 'calm') {
    return inTurn(MOOD_LINES[mood], count, day)
  }

  if (turn.answer.length > LONG_REPLY && count % 2 === 1) {
    return inTurn(LONG_LINES, count, day)
  }

  // Late at night every other calm turn says so; otherwise one in three speaks to the moment.
  const isTimely = dayPart(now.getHours()) === 'late' ? count % 2 === 0 : count % 3 === 0

  return isTimely ? timeLine(now, count) : inTurn(CALM_LINES, count, day)
}

/** The line above the prompt before the first turn. */
export function firstLine(now: Date): string {
  return timeLine(now, 0)
}

export const GREETINGS: Record<DayPart, readonly string[]> = {
  late: [
    '大小姐：这么晚还来？……本小姐陪你一会儿。',
    '大肥鱼：夜猫子你好！我也还没睡～',
    '大小姐：深夜了，只做要紧的，好吗？',
    '大肥鱼：嘘——大家都睡了，我们小声写代码～',
  ],
  morning: [
    '大肥鱼：早上好！饭盛好啦，今天也一起写代码吧～',
    '大小姐：早安。今天也请多指教。',
    '大小姐：早。红茶刚泡好，趁热。',
    '大肥鱼：早安早安！太阳和我都起床啦！',
  ],
  noon: [
    '大肥鱼：中午好！吃饱了再开工！',
    '大小姐：午安。茶刚泡好。',
    '大肥鱼：中午好！要不要分你半碗饭？',
    '大小姐：午安。吃过饭了吗？',
  ],
  afternoon: [
    '大小姐：下午好。要来杯茶吗？',
    '大肥鱼：下午好！点心时间～',
    '大小姐：下午好。今天的司康烤得刚好。',
    '大肥鱼：下午好呀，大小姐等你好久了！',
  ],
  evening: [
    '大肥鱼：晚上好！晚饭吃了没？',
    '大小姐：晚上好。别熬太晚，本小姐会担心的。',
    '大小姐：晚上好。海边起风了，坐近一点。',
    '大肥鱼：晚上好！今天也辛苦啦～',
  ],
}

/** The toast when the skin opens: on a marked date most often its own words, at the weekend now and
 * then the weekend's, otherwise by the time of day. `index` picks among the lines. */
export function greeting(now: Date, index: number): string {
  const onDate = dateLines(now)

  if (onDate !== undefined && index % 3 !== 2) {
    return pick(onDate, index)
  }

  if (isWeekend(now) && index % 3 === 2) {
    return pick(WEEKEND_LINES, index)
  }

  return pick(GREETINGS[dayPart(now.getHours())], index)
}

// What each says when clicked in the backdrop; clicked on and on, something else at every fifth click.
export const POKES: Record<Who, readonly string[]> = {
  ojou: [
    '大小姐：……戳本小姐做什么。',
    '大小姐：茶要洒了！',
    '大小姐：哼，有事就说。',
    '大小姐：本小姐的裙子很贵的。',
    '大小姐：……想喝茶，自己倒。',
    '大小姐：不、不许摸头！',
    '大小姐：你很闲吗？',
    '大小姐：再戳，本小姐就不理你了。',
  ],
  feiyu: [
    '大肥鱼：嘿嘿，被你发现啦！',
    '大肥鱼：要一起吃饭吗？',
    '大肥鱼：别戳啦，饭要洒了～',
    '大肥鱼：鲸鱼帽子很软吧！',
    '大肥鱼：痒痒的！哈哈哈！',
    '大肥鱼：想喝大小姐的茶吗？我帮你偷！',
    '大肥鱼：咕噜——我饿了，你饿吗？',
    '大肥鱼：再戳一下，我就跳给你看！',
  ],
}

const POKED_ON: Record<Who, readonly string[]> = {
  ojou: ['大小姐：你到底要戳几次！', '大小姐：……好吧，就陪你玩一会儿。'],
  feiyu: ['大肥鱼：你戳了我好多下！要请我吃饭才行！', '大肥鱼：好啦好啦，我们是最好的朋友～'],
}

/** What the one clicked says; `count` is the clicks so far. */
export function pokeLine(who: Who, count: number): string {
  if (count >= 10 && count % 5 === 0) {
    return pick(POKED_ON[who], count / 5)
  }

  return pick(POKES[who], count)
}

export const IDLE_WORDS: Record<DayPart, readonly string[]> = {
  late: ['大小姐在打盹', '大肥鱼在数星星', '大小姐在看月亮'],
  morning: ['大小姐在吃早点', '大肥鱼在盛饭', '大小姐在泡红茶'],
  noon: ['大肥鱼在吃饭', '大小姐在午休', '大肥鱼在添饭'],
  afternoon: ['大小姐在喝下午茶', '大肥鱼在偷点心', '大小姐在看海'],
  evening: ['大小姐在喝茶', '大肥鱼在吃晚饭', '大小姐在吹海风'],
}

/** The word after the hint under an idle, empty prompt: a new one every twenty minutes. */
export function idleWord(now: Date): string {
  return pick(IDLE_WORDS[dayPart(now.getHours())], now.getHours() * 3 + Math.floor(now.getMinutes() / 20))
}
