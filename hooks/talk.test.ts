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
  IDLE_WORDS,
  idleWord,
  lineAfter,
  MOOD_LINES,
  moodOf,
  POKES,
  pokeLine,
  REFUSED_LINES,
  TIME_LINES,
  TOPIC_LINES,
  TROUBLE_LINES,
  WEEKEND_LINES,
  WORKING_LINES,
  workingLine,
} from './talk.js'

// What the two of them say: moods read off words, faces by mood, lines by how a turn ended, what the
// reply is about and the moment.

const at = (day: number, hour: number, month = 11) => new Date(2026, month, day, hour, 30)   // 14 Dec 2026 is a Monday
const MONDAY = 14
const SATURDAY = 19
const answer = (text: string) => ({ reason: 'answer', answer: text })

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
  ]

  for (const list of lists) {
    expect(new Set(list).size).toBe(list.length)
    expect(list.every(line => /^(大小姐|大肥鱼)：/.test(line))).toBe(true)
  }

  expect(POKES.ojou.every(line => line.startsWith('大小姐：'))).toBe(true)
  expect(POKES.feiyu.every(line => line.startsWith('大肥鱼：'))).toBe(true)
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
  expect(greeting(at(1, 10, 0), 1)).toContain('新年')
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
