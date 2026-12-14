import { expect, test } from 'claude-code/testing'

import { dayPart, faceFor, FACES, firstLine, greeting, idleWord, lineAfter, moodOf } from './talk.js'

// What the two of them say: moods read off words, faces by mood, lines by how a turn ended and by
// the time of day.

const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30)   // 14 Dec 2026 is a Monday
const MONDAY = 14
const SATURDAY = 19

test('a message takes the mood whose word comes first', () => {
  expect(moodOf('测试失败了，报错在第 12 行。')).toBe('fret')
  expect(moodOf('修好了。原因是报错没被接住。')).toBe('proud')
  expect(moodOf('这个能不能左右拖')).toBe('curious')
  expect(moodOf('表格能拖了吗？')).toBe('curious')
  expect(moodOf('哈哈，谢谢大小姐')).toBe('happy')
  expect(moodOf('提交推送并更新')).toBe('proud')
  expect(moodOf('看一下这个文件')).toBe('calm')
})

test("a face comes from its mood's set, and only once the text says enough", () => {
  expect(faceFor('ojou', '嗯', 0)).toBe('')
  expect(faceFor('ojou', '好。', 0)).not.toBe('')
  expect(FACES.ojou.fret).toContain(faceFor('ojou', '测试失败了，我去看报错在哪里。', 0))
  expect(FACES.feiyu.happy).toContain(faceFor('feiyu', '哈哈哈哈，谢谢大肥鱼！', 0))
})

test('the day is cut into five parts', () => {
  expect([0, 4, 5, 10, 11, 13, 14, 17, 18, 23].map(dayPart)).toEqual([
    'late', 'late', 'morning', 'morning', 'noon', 'noon', 'afternoon', 'afternoon', 'evening', 'evening',
  ])
})

test('the line after a turn follows how it ended and what the reply says', () => {
  const night = at(MONDAY, 1)

  expect(lineAfter({ reason: 'aborted', answer: '' }, night, 0)).toContain('打断')
  expect(lineAfter({ reason: 'error', answer: '' }, night, 0)).toContain('网')
  expect(lineAfter({ reason: 'answer', answer: '全部通过。' }, night, 2)).toBe('大小姐：做完了，喝口茶吧。')
  // Late at night every other calm turn says it is late.
  expect(lineAfter({ reason: 'answer', answer: '看一下这个文件' }, night, 2)).toContain('睡')
  expect(lineAfter({ reason: 'answer', answer: '看一下这个文件' }, at(MONDAY, 15), 1)).not.toContain('睡')
})

test('the greeting, the first line and the idle word follow the time of day', () => {
  expect(greeting(at(MONDAY, 8), 0)).toContain('早')
  expect(greeting(at(MONDAY, 2), 1)).toContain('夜')
  expect(greeting(at(SATURDAY, 15), 2)).toContain('周末')
  expect(firstLine(at(MONDAY, 1))).toContain('晚')
  expect(idleWord(at(MONDAY, 3))).toBe('大小姐在打盹')
  expect(idleWord(at(MONDAY, 16))).toBe('大小姐在喝下午茶')
})
