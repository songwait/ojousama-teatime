import type { Season, Weather } from './weather.js'

/** Where a weather's pieces go in a scene: each marker comes once in every scene. */
export declare const MARKERS: {
  /** In the `<style>`: the weather's CSS. */
  readonly style: string
  /** Behind the pair, over the sea and sky. */
  readonly back: string
  /** Over the pair, under the vignette. */
  readonly front: string
  /** Last in 大小姐's head group, so it moves with her head. */
  readonly ojouHead: string
  /** Last in 大肥鱼's head group. */
  readonly feiyuHead: string
}

/** What a weather adds at each marker; an empty string adds nothing. */
export type WeatherPieces = { readonly [K in keyof typeof MARKERS]: string }

/** Each season's backdrop SVG document, the pair in that season's clothes, with every marker in it. */
export declare const SCENES: Readonly<Record<Season, string>>

/** Each weather's pieces. */
export declare const WEATHER: Readonly<Record<Weather, WeatherPieces>>
