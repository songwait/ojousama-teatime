import { expect, test } from 'claude-code/testing'

import {
  ABORTED_LINES,
  CALM_LINES,
  dayPart,
  faceFor,
  FACES,
  firstLine,
  GREETINGS,
  greeting,
  IDLE_WEATHER_WORDS,
  IDLE_WORDS,
  idleWord,
  lineAfter,
  MOOD_LINES,
  moodOf,
  OUTFIT_LINES,
  POKES,
  pokeLine,
  REFUSED_LINES,
  SEASON_LINES,
  TIME_LINES,
  TOPIC_LINES,
  TROUBLE_LINES,
  WEATHER_LINES,
  WEEKEND_LINES,
  WORKING_LINES,
  workingLine,
} from './talk.js'
import { type Season, SEASONS, seasonOf, type Sky, type Weather, WEATHERS } from './weather.js'

// What the two of them say: moods read off words, faces by mood, lines by how a turn ended, what the
// reply is about, the weather, the season's clothes and the moment.

const at = (day: number, hour: number, month = 11) => new Date(2026, month, day, hour, 30)   // 14 Dec 2026 is a Monday
const MONDAY = 14
const SATURDAY = 19
const answer = (text: string) => ({ reason: 'answer', answer: text })
const sky = (weather: Weather, season: Season = 'winter'): Sky => ({ season, weather })

// The weathers they speak of, and how often: one calm turn or greeting in this many.
const SPOKEN = WEATHERS.filter(weather => weather !== 'clear') as readonly Exclude<Weather, 'clear'>[]
const every = (weather: Weather) => weather === 'cloudy' ? 6 : 3
const MILESTONES = [10, 30, 50, 100]

test('a message takes the mood whose word comes first', () => {
  expect(moodOf('测试失败了，报错在第 12 行。')).toBe('fret')
  expect(moodOf('修好了。原因是报错没被接住。')).toBe('proud')
  expect(moodOf('这个能不能左右拖')).toBe('curious')
  expect(moodOf('表格能拖了吗？')).toBe('curious')
  expect(moodOf('哈哈，谢谢大小姐')).toBe('happy')
  expect(moodOf('提交推送并更新')).toBe('proud')
  expect(moodOf('看一下这个文件')).toBe('calm')
  expect(moodOf('请求超时了')).toBe('fret')
  expect(moodOf('the latest build')).toBe('calm')
})

test("a face comes from its mood's set, and only once the text says enough", () => {
  expect(faceFor('ojou', '嗯', 0)).toBe('')
  expect(faceFor('ojou', '好。', 0)).not.toBe('')
  expect(FACES.ojou.fret).toContain(faceFor('ojou', '测试失败了，我去看报错在哪里。', 0))
  expect(FACES.feiyu.happy).toContain(faceFor('feiyu', '哈哈哈哈，谢谢大肥鱼！', 0))
})

test('every line names who says it, and no list says the same thing twice', () => {
  const lists = [
    ...Object.values(TIME_LINES), ...Object.values(MOOD_LINES), ...Object.values(TOPIC_LINES), ...Object.values(GREETINGS),
    CALM_LINES, WEEKEND_LINES, ABORTED_LINES, REFUSED_LINES, TROUBLE_LINES, WORKING_LINES,
    ...Object.values(WEATHER_LINES), Object.values(WEATHER_LINES).flat(),
    // A season's lines and its clothes' take turns together.
    ...SEASONS.map(season => [...SEASON_LINES[season], ...OUTFIT_LINES[season]]),
  ]

  for (const list of lists) {
    expect(new Set(list).size).toBe(list.length)
    expect(list.every(line => /^(大小姐|大肥鱼)：/.test(line))).toBe(true)
  }

  expect(POKES.ojou.every(line => line.startsWith('大小姐：'))).toBe(true)
  expect(POKES.feiyu.every(line => line.startsWith('大肥鱼：'))).toBe(true)

  // The words under the prompt say who is doing what, and none comes twice.
  const words = [...Object.values(IDLE_WORDS), ...Object.values(IDLE_WEATHER_WORDS)].flat()

  expect(new Set(words).size).toBe(words.length)
  expect(words.every(word => /^(大小姐|大肥鱼)在/.test(word))).toBe(true)
})

test('each weather but a clear sky has its lines and words, and each season its clothes', () => {
  expect(Object.keys(WEATHER_LINES).sort()).toEqual([...SPOKEN].sort())
  expect(Object.keys(IDLE_WEATHER_WORDS).sort()).toEqual([...SPOKEN].sort())

  for (const weather of SPOKEN) {
    expect(WEATHER_LINES[weather].length).toBeGreaterThanOrEqual(4)
    expect(WEATHER_LINES[weather].length).toBeLessThanOrEqual(6)
    expect(IDLE_WEATHER_WORDS[weather].length).toBeGreaterThanOrEqual(2)
    expect(IDLE_WEATHER_WORDS[weather].length).toBeLessThanOrEqual(3)
  }

  for (const season of SEASONS) {
    expect(OUTFIT_LINES[season].length).toBeGreaterThanOrEqual(2)
    expect(OUTFIT_LINES[season].length).toBeLessThanOrEqual(3)
  }
})

test('the day is cut into five parts', () => {
  expect([0, 4, 5, 10, 11, 13, 14, 17, 18, 23].map(dayPart)).toEqual([
    'late', 'late', 'morning', 'morning', 'noon', 'noon', 'afternoon', 'afternoon', 'evening', 'evening',
  ])
})

test('the line after a turn follows how it ended, what the reply says and what it is about', () => {
  const night = at(MONDAY, 1)
  const day = at(MONDAY, 15)

  expect(ABORTED_LINES).toContain(lineAfter({ reason: 'aborted', answer: '' }, night, 1))
  expect(REFUSED_LINES).toContain(lineAfter({ reason: 'refusal', answer: '' }, night, 1))
  expect(TROUBLE_LINES).toContain(lineAfter({ reason: 'error', answer: '' }, night, 1))
  expect(MOOD_LINES.fret).toContain(lineAfter(answer('测试失败了，提交前先修。'), day, 2))
  expect(MOOD_LINES.proud).toContain(lineAfter(answer('全部通过。'), day, 2))
  // A calm reply about tests, and every other one with a mood.
  expect(TOPIC_LINES.tests).toContain(lineAfter(answer('我补了两个测试。'), day, 1))
  expect(TOPIC_LINES.git).toContain(lineAfter(answer('已经推送到 main，通过了。'), day, 2))
  expect(MOOD_LINES.proud).toContain(lineAfter(answer('已经推送到 main，通过了。'), day, 3))
  // Late at night every other calm turn says it is late.
  expect(TIME_LINES.late).toContain(lineAfter(answer('看一下这个文件'), night, 2))
  expect(CALM_LINES).toContain(lineAfter(answer('看一下这个文件'), day, 1))
  // A round number of turns.
  expect(lineAfter(answer('看一下这个文件'), day, 10)).toContain('十轮')
})

test('calm turns in a row do not repeat, and their order changes from day to day', () => {
  const lines = (day: number) => [1, 2, 4, 5, 7, 8, 11].map(count => lineAfter(answer('嗯'), at(day, 15), count))

  expect(new Set(lines(MONDAY)).size).toBe(7)
  expect(lines(MONDAY)).not.toEqual(lines(MONDAY + 1))
})

test('the greeting, the first line and the idle word follow the time of day and the date', () => {
  expect(greeting(at(MONDAY, 8), 0)).toContain('早')
  expect(greeting(at(MONDAY, 2), 1)).toContain('夜')
  expect(greeting(at(SATURDAY, 15), 2)).toContain('周末')
  expect(greeting(at(25, 10), 0)).toContain('圣诞')
  expect(greeting(at(1, 10, 0), 2)).toContain('新年')
  // On a weekday one greeting in three is about the season's clothes; in the rain none speaks of the sun.
  expect(OUTFIT_LINES.winter).toContain(greeting(at(MONDAY, 8), 2))
  const rainy: Sky = { season: 'winter', weather: 'rain' }
  expect(Array.from({ length: 12 }, (_, index) => greeting(at(MONDAY, 8), index, rainy)).join('')).not.toContain('太阳')
  // On a marked date two in three greetings are its own, and the weather has the third.
  const snowy: Sky = { season: 'winter', weather: 'snow' }
  expect([0, 2].map(index => greeting(at(25, 10), index, snowy)).every(line => line.includes('圣诞'))).toBe(true)
  expect(WEATHER_LINES.snow).toContain(greeting(at(25, 10), 1, snowy))
  expect(TIME_LINES.late).toContain(firstLine(at(MONDAY, 1)))
  expect(IDLE_WORDS.late).toContain(idleWord(at(MONDAY, 3)))
  expect(IDLE_WORDS.afternoon).toContain(idleWord(at(MONDAY, 16)))
})

test('the working line and the pokes change each time, with something else for a long run of clicks', () => {
  expect(workingLine(0)).not.toBe(workingLine(1))
  expect(pokeLine('ojou', 1)).not.toBe(pokeLine('ojou', 2))
  expect(POKES.ojou).not.toContain(pokeLine('ojou', 10))
  expect(pokeLine('feiyu', 15).startsWith('大肥鱼：')).toBe(true)
})

test('without a sky, every line is the clear sky\'s in the season of the month', () => {
  for (const [month, day] of [[0, 1], [3, 14], [6, 18], [9, 24], [11, 19], [11, 25]] as const) {
    for (const hour of [1, 8, 15, 20]) {
      const now = at(day, hour, month)
      const clear = { season: seasonOf(now), weather: 'clear' } as const

      expect(firstLine(now)).toBe(firstLine(now, clear))
      expect(idleWord(now)).toBe(idleWord(now, clear))

      for (let count = 0; count < 30; count++) {
        expect(lineAfter(answer('嗯'), now, count)).toBe(lineAfter(answer('嗯'), now, count, clear))
        expect(greeting(now, count)).toBe(greeting(now, count, clear))
      }
    }
  }
})

test('under rain, snow, wind or fog one calm turn in three speaks of the weather, under clouds one in six', () => {
  const now = at(MONDAY, 15)
  const allWeather = new Set(Object.values(WEATHER_LINES).flat())

  for (const weather of SPOKEN) {
    for (let count = 1; count <= 60; count++) {
      if (!MILESTONES.includes(count)) {
        expect(WEATHER_LINES[weather].includes(lineAfter(answer('嗯'), now, count, sky(weather)))).toBe(count % every(weather) === 1)
      }
    }

    // The first line speaks of it too, and the weather's turns after it do not repeat it.
    const runs = [0, 1, 2].map(k => lineAfter(answer('嗯'), now, 1 + k * every(weather), sky(weather)))

    expect(new Set([firstLine(now, sky(weather)), ...runs]).size).toBe(4)
  }

  // A clear sky leaves the turns to the moment and the calm lines.
  for (let count = 0; count <= 60; count++) {
    expect(allWeather.has(lineAfter(answer('嗯'), now, count, sky('clear')))).toBe(false)
  }

  // What the reply says still comes first.
  expect(MOOD_LINES.fret).toContain(lineAfter(answer('测试失败了，提交前先修。'), now, 1, sky('rain')))
  expect(TOPIC_LINES.tests).toContain(lineAfter(answer('我补了两个测试。'), now, 1, sky('snow')))

  // Nine calm turns in the rain: three of the weather, three of the moment, three calm, none twice.
  expect(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9].map(count => lineAfter(answer('嗯'), now, count, sky('rain')))).size).toBe(9)
})

test('the season\'s clothes and lines come up in the day, by the season shown and not the month', () => {
  for (const season of SEASONS) {
    const said = new Set(Array.from({ length: 200 }, (_, count) => lineAfter(answer('嗯'), at(MONDAY, 15), count + 1, sky('clear', season))))

    for (const line of [...OUTFIT_LINES[season], ...SEASON_LINES[season]]) {
      expect(said).toContain(line)
    }

    for (const other of SEASONS.filter(other => other !== season)) {
      expect([...OUTFIT_LINES[other], ...SEASON_LINES[other]].some(line => said.has(line))).toBe(false)
    }
  }
})

test('one greeting in three speaks of rain, snow, wind or fog, one in six of clouds', () => {
  for (const weather of SPOKEN) {
    const said = Array.from({ length: 60 }, (_, index) => greeting(at(MONDAY, 10), index, sky(weather)))

    said.forEach((line, index) => expect(WEATHER_LINES[weather].includes(line)).toBe(index % every(weather) === 1))
    expect(new Set(said.filter(line => WEATHER_LINES[weather].includes(line))).size).toBe(WEATHER_LINES[weather].length)
  }

  // A marked date keeps its words in the other greetings, and the first line.
  expect(greeting(at(25, 10), 0, sky('snow'))).toContain('圣诞')
  expect(WEATHER_LINES.snow).toContain(greeting(at(25, 10), 1, sky('snow')))
  expect(firstLine(at(25, 10), sky('snow'))).toContain('圣诞')
  expect(WEATHER_LINES.rain).toContain(firstLine(at(MONDAY, 15), sky('rain')))
  expect(TIME_LINES.afternoon).toContain(firstLine(at(MONDAY, 15), sky('clear')))
})

test('the word under the prompt follows the weather every other twenty minutes', () => {
  const slots = Array.from({ length: 72 }, (_, slot) => new Date(2026, 11, MONDAY, Math.floor(slot / 3), (slot % 3) * 20 + 5))

  for (const weather of SPOKEN) {
    const words = slots.map(now => idleWord(now, sky(weather)))

    words.forEach((word, slot) => expect(IDLE_WEATHER_WORDS[weather].includes(word)).toBe(slot % 2 === 0))
    expect(new Set(words.filter(word => IDLE_WEATHER_WORDS[weather].includes(word))).size).toBe(IDLE_WEATHER_WORDS[weather].length)
  }

  expect(slots.map(now => idleWord(now, sky('clear'))).every(word => !Object.values(IDLE_WEATHER_WORDS).flat().includes(word))).toBe(true)
})

test('rain, snow and fog hide the moon and the stars from the night\'s lines and words', () => {
  const night = (weather: Weather) => [
    ...Array.from({ length: 60 }, (_, count) => lineAfter(answer('嗯'), at(MONDAY, 1), count, sky(weather))),
    ...[0, 1, 2, 3, 4].flatMap(hour => [5, 25, 45].map(minute => idleWord(new Date(2026, 11, MONDAY, hour, minute), sky(weather)))),
  ]

  expect(night('clear').some(line => /星星|月亮/.test(line))).toBe(true)

  for (const weather of ['rain', 'snow', 'fog'] as const) {
    expect(night(weather).some(line => /星星|月亮|太阳/.test(line))).toBe(false)
  }
})
