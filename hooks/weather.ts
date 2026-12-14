import type { WeatherPieces } from './backdrop.js'

// The season and the weather the backdrop shows: the season by the local month, the weather rolled
// afresh every few hours from the season's odds, unless the person fixed either (/ojou season,
// /ojou weather). Plain functions of their input, so a redraw or a test gets the same answer; `sky`
// alone is state, what the backdrop shows now.

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Weather = 'clear' | 'cloudy' | 'windy' | 'rain' | 'snow' | 'fog'

/** What the backdrop shows now. */
export type Sky = { season: Season; weather: Weather }

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']
export const WEATHERS: readonly Weather[] = ['clear', 'cloudy', 'windy', 'rain', 'snow', 'fog']

/** The person's choice: one season or weather, or `auto` to follow the date. */
export type SkyChoice = { season: Season | 'auto'; weather: Weather | 'auto' }

/** Each season's weather in percent (docs/seasons-weather.md). */
export const ODDS: Readonly<Record<Season, Readonly<Record<Weather, number>>>> = {
  spring: { clear: 45, cloudy: 20, windy: 5, rain: 25, snow: 0, fog: 5 },
  summer: { clear: 55, cloudy: 15, windy: 5, rain: 25, snow: 0, fog: 0 },
  autumn: { clear: 45, cloudy: 20, windy: 20, rain: 10, snow: 0, fog: 5 },
  winter: { clear: 35, cloudy: 20, windy: 0, rain: 0, snow: 35, fog: 10 },
}

const BLOCK_HOURS = 3

export function seasonOf(now: Date): Season {
  const month = now.getMonth() + 1

  return month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn'
}

/** What the backdrop shows now: worked out at the session's start, at each new block and on a choice. */
export const sky: Sky = { season: seasonOf(new Date()), weather: 'clear' }

// 0 to 99 for the key, spread evenly (murmur3's finalizer).
function roll(key: number): number {
  let hash = key ^ 0x5bd1e995

  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)

  return ((hash ^ (hash >>> 16)) >>> 0) % 100
}

/** The weather for `season` at `now`: one roll for each local date and three-hour block. */
export function weatherAt(season: Season, now: Date): Weather {
  const block = Math.floor(now.getHours() / BLOCK_HOURS)
  let left = roll(((now.getFullYear() * 16 + now.getMonth()) * 32 + now.getDate()) * 8 + block)

  for (const weather of WEATHERS) {
    left -= ODDS[season][weather]

    if (left < 0) {
      return weather
    }
  }

  return 'clear'
}

/** The sky at `now`: what the person fixed, the rest by the date. */
export function skyAt(now: Date, fixed: SkyChoice): Sky {
  const season = fixed.season === 'auto' ? seasonOf(now) : fixed.season

  return { season, weather: fixed.weather === 'auto' ? weatherAt(season, now) : fixed.weather }
}

/** When the next three-hour block starts; a month starts on one too. */
export function nextBlock(now: Date): Date {
  const hour = (Math.floor(now.getHours() / BLOCK_HOURS) + 1) * BLOCK_HOURS

  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour)
}

export function isSeason(value: unknown): value is Season {
  return SEASONS.includes(value as Season)
}

export function isWeather(value: unknown): value is Weather {
  return WEATHERS.includes(value as Weather)
}

/** `scene` with every marker in it replaced by the weather's piece for that place. */
export function dress(scene: string, pieces: WeatherPieces, markers: WeatherPieces): string {
  return (Object.keys(markers) as (keyof WeatherPieces)[]).reduce(
    (dressed, place) => dressed.replaceAll(markers[place], () => pieces[place]),
    scene,
  )
}
