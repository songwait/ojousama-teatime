import { expect, test } from 'claude-code/testing'

import {
  dress, nextBlock, ODDS, type Season, SEASONS, seasonOf, skyAt, type Weather, weatherAt, WEATHERS,
} from './weather.js'

// The season by the month, the weather rolled once a three-hour block from the season's odds, what the
// person fixed over both, and the weather's pieces laid into a scene.

const HOUR = 3_600_000

// Every three-hour block's start over `days` days from New Year's Day 2026, local time.
function blocks(days: number): Date[] {
  return Array.from({ length: days * 8 }, (_, index) => new Date(2026, 0, 1 + Math.floor(index / 8), (index % 8) * 3))
}

test('the season follows the month: spring from March, summer from June, autumn from September', () => {
  const months = Array.from({ length: 12 }, (_, month) => seasonOf(new Date(2026, month, 15)))

  expect(months).toEqual([
    'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
    'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
  ])
})

test("each season's weather comes as often as its odds say, and never one at 0", () => {
  const twoYears = blocks(730)

  for (const season of SEASONS) {
    const odds: Record<Weather, number> = ODDS[season]
    const counts = new Map<Weather, number>(WEATHERS.map(weather => [weather, 0]))

    for (const when of twoYears) {
      const weather = weatherAt(season, when)

      counts.set(weather, (counts.get(weather) ?? 0) + 1)
    }

    expect(WEATHERS.reduce((sum, weather) => sum + odds[weather], 0)).toBe(100)

    for (const weather of WEATHERS) {
      const count = counts.get(weather) ?? 0

      if (odds[weather] === 0) {
        expect(count).toBe(0)
      } else {
        expect(Math.abs((count / twoYears.length) * 100 - odds[weather])).toBeLessThan(3)
      }
    }
  }
})

test('the weather holds through a block and turns at the next', () => {
  const season: Season = 'autumn'
  let turns = 0

  for (const start of blocks(60)) {
    const weather = weatherAt(season, start)

    for (const later of [1, 60, 89, 179].map(minutes => new Date(start.getTime() + minutes * 60_000))) {
      expect(weatherAt(season, later)).toBe(weather)
    }

    turns += weatherAt(season, new Date(start.getTime() + 3 * HOUR)) === weather ? 0 : 1
  }

  // Autumn's odds keep the weather about 3 blocks in 10, so it turns at most.
  expect(turns).toBeGreaterThan(60 * 8 * 0.5)
  // The same moment always rolls the same.
  expect(weatherAt('spring', new Date(2026, 3, 2, 10))).toBe(weatherAt('spring', new Date(2026, 3, 2, 11, 59)))
})

test('what the person fixes wins: a fixed season rolls its own odds, a fixed weather comes in any season', () => {
  const july = new Date(2026, 6, 10, 13)

  expect(skyAt(july, { season: 'auto', weather: 'auto' })).toEqual({ season: 'summer', weather: weatherAt('summer', july) })
  expect(skyAt(july, { season: 'auto', weather: 'snow' })).toEqual({ season: 'summer', weather: 'snow' })
  expect(skyAt(july, { season: 'winter', weather: 'auto' })).toEqual({ season: 'winter', weather: weatherAt('winter', july) })
  expect(skyAt(july, { season: 'spring', weather: 'fog' })).toEqual({ season: 'spring', weather: 'fog' })

  // Winter's own odds: no rain and no wind in a year of winter blocks.
  const winter = blocks(365).map(when => skyAt(when, { season: 'winter', weather: 'auto' }).weather)

  expect(winter.includes('rain') || winter.includes('windy')).toBe(false)
  expect(winter.includes('snow')).toBe(true)
})

test('the next block starts on the hour, three hours apart; the last of a month opens the next month', () => {
  expect(nextBlock(new Date(2026, 9, 15, 16, 30))).toEqual(new Date(2026, 9, 15, 18))
  expect(nextBlock(new Date(2026, 9, 15, 18))).toEqual(new Date(2026, 9, 15, 21))
  expect(nextBlock(new Date(2026, 10, 30, 22, 59))).toEqual(new Date(2026, 11, 1, 0))
  expect(seasonOf(nextBlock(new Date(2026, 10, 30, 22, 59)))).toBe('winter')
  expect(nextBlock(new Date(2026, 11, 31, 21))).toEqual(new Date(2027, 0, 1, 0))
})

test("a weather's pieces go in at every marker, word for word, and no marker is left", () => {
  const markers = { style: '/*w*/', back: '<!--b-->', front: '<!--f-->', ojouHead: '<!--o-->', feiyuHead: '<!--y-->' }
  const scene = '<svg><style>a{}/*w*/</style><!--b--><g><!--o--></g><g><!--y--></g><!--f--><!--f--></svg>'
  const pieces = { style: 'b{}', back: '<i/>', front: '<u $&="1"/>', ojouHead: '', feiyuHead: '<s/>' }

  expect(dress(scene, pieces, markers)).toBe(
    '<svg><style>a{}b{}</style><i/><g></g><g><s/></g><u $&="1"/><u $&="1"/></svg>',
  )
})
