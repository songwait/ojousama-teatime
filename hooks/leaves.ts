import {
  abs, atan, buffer, clamp, cos, dot, dt, exp, floor, fract, frame, fwidth, length, max, min, mix, mod, picture,
  pointers, scene, shader, shapes, sin, size, smoothstep, sqrt, step, table, time, values, vec2, vec3, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// What falls on the backdrop: the pointer moving anywhere in the window lets one fall from it now and
// then, a click throws a handful. By the season it is a cherry petal, a green leaf, a maple leaf or a
// snowflake; in the rain a raindrop, in the snow a snowflake. A petal or a leaf tumbles, sways and
// drifts down, a flake floats down slowly, a drop streaks down; all lit by the scene beneath.

const SLOTS = 64
const BURST = 5                     // slots a frame may fill: a click's first frames throw this many each
const LIFE = 7                      // seconds one lasts
const DRAG = 1.6                    // how fast a thrown one's own speed dies away, a second

// The season and the weather, counted as SEASONS and WEATHERS in weather.ts count them.
const sky = values({ season: [0, 3], weather: [0, 5] })

const CORNERS = table([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]])
// Four colours each: spring's petals, summer's leaves, autumn's leaves, snow, rain.
const COLOURS = table([
  [0.98, 0.78, 0.84], [0.96, 0.68, 0.78], [1, 0.88, 0.91], [0.93, 0.6, 0.72],
  [0.56, 0.8, 0.4], [0.68, 0.86, 0.46], [0.46, 0.72, 0.36], [0.78, 0.9, 0.56],
  [0.91, 0.51, 0.23], [0.95, 0.64, 0.24], [0.83, 0.33, 0.18], [0.96, 0.77, 0.33],
  [0.97, 0.98, 1], [0.92, 0.95, 1], [1, 1, 1], [0.88, 0.92, 0.98],
  [0.78, 0.86, 0.96], [0.86, 0.91, 0.98], [0.72, 0.82, 0.94], [0.9, 0.94, 1],
])

// Each slot holds one: where it set off (x, y, in points), the seconds it has left, and its seed, plus 2
// for one thrown by a click. A slot with no time left is free, so a cleared buffer holds none.
const leaves: Buffer = buffer({ size: [SLOTS, 1], float: 32, filter: 'nearest' }, p => {
  const last = leaves.at(p.cell)
  const slot = p.cell.x
  const turn = mod(slot - mod(frame * BURST, SLOTS), SLOTS)
  let next = vec4(last.x, last.y, max(last.z - dt, 0), last.w)

  for (const pointer of pointers) {
    if (last.z <= 0 && pointer.gone <= 0) {
      const isClick = pointer.down > 0.5 && pointer.age < 0.1
      const moved = pointer.at - pointer.was
      const isTrail = !isClick && dot(moved, moved) > 2 && turn < 1 && mod(frame, 3) < 1

      if ((isClick && turn < BURST) || isTrail) {
        const seed = fract(sin(slot * 12.9898 + time * 78.233) * 43758.5453)

        next = vec4(pointer.at.x, pointer.at.y, LIFE, seed + (isClick ? 2 : 0))
      }
    }
  }

  return next
})

// Each drawn as a quad, shaped and coloured in `paint`, straight onto the picture.
const draw = shapes(
  { count: 6, instances: SLOTS, cover: 0.02, draw: 'triangles', into: scene, blend: 'over' },
  (vertex, instance) => {
    const leaf = leaves.at(vec2(instance, 0))
    const age = LIFE - leaf.z
    const thrown = step(1.5, leaf.w)
    const seed = fract(leaf.w)
    const phase = seed * 6.28

    // What it is, each 1 or 0; the values ease between whole numbers, so each is rounded first.
    const season = floor(sky.season + 0.5)
    const weather = floor(sky.weather + 0.5)
    const rain = step(2.5, weather) * step(weather, 3.5)
    const snow = (1 - rain) * max(step(3.5, weather) * step(weather, 4.5), step(2.5, season))
    const blade = 1 - rain - snow                  // a petal or a leaf
    const petal = blade * step(season, 0.5)
    const wind = step(1.5, weather) * step(weather, 2.5)

    // A click throws it up and out; the pointer passing lets it slip off sideways.
    const aim = phase * 1.7
    const pop = mix(90, 190, fract(seed * 7.3)) * (1 - 0.4 * snow - 0.5 * rain)
    const start = vec2(
      thrown * cos(aim) * pop + (1 - thrown) * (fract(seed * 3.1) - 0.5) * 40,
      thrown * (sin(aim) * 0.6 + 0.8) * pop + (1 - thrown) * 10,
    )
    const settled = 1 - exp(-DRAG * age)           // how far its own speed has died away
    const spent = settled / DRAG
    const sway = mix(14, 32, fract(seed * 5.7)) * (blade + 0.5 * snow)
    const swing = mix(1.6, 2.6, fract(seed * 9.1)) * (1 - 0.5 * snow)
    const pace = fract(seed * 4.9)
    const fall = mix(55, 95, pace) * blade + mix(22, 40, pace) * snow + mix(520, 680, pace) * rain
    // The wind blows it left, as the backdrop's own fall; rain slants a little that way in any weather.
    const drift = -wind * mix(60, 110, fract(seed * 8.3)) - rain * 0.15 * fall
    const where = vec2(
      leaf.x + start.x * spent + sway * (sin(swing * age + phase) - sin(phase)) + drift * (age - spent),
      leaf.y + start.y * spent - fall * (age - spent),
    )

    // A petal or a leaf turns as it falls, rocks with its sway, and tumbles: its width swings through
    // edge-on. A flake keeps still; a drop points the way it goes.
    const heading = atan(start.x * (1 - settled) + drift * settled, fall * settled - start.y * (1 - settled))
    const turnAngle =
      blade * (phase + (fract(seed * 4.3) - 0.5) * 2 * age + 0.6 * sin(swing * age + phase)) + rain * heading
    const tumble = mix(1, cos(mix(2, 5, fract(seed * 2.7)) * age + phase), blade)
    const scale = fract(seed * 6.1)
    const long = mix(6, 10, scale) * (blade - 0.2 * petal) + mix(2.2, 4.5, scale) * snow + mix(9, 15, scale) * rain
    const wide = (0.45 + 0.35 * petal) * max(abs(tumble), 0.15) * blade + snow + 0.08 * rain
    const corner = CORNERS.at(vertex)
    const local = vec2(corner.x * long * wide, corner.y * long)
    const turned = vec2(
      local.x * cos(turnAngle) - local.y * sin(turnAngle),
      local.x * sin(turnAngle) + local.y * cos(turnAngle),
    )
    const shown = min(age / 0.15, 1) * (1 - smoothstep(LIFE - 1, LIFE, age))
    const palette = rain * 4 + snow * 3 + blade * season

    return {
      at: vec2(((where + turned) / size) * 2 - 1),
      a: vec4(corner.x, corner.y, palette * 4 + floor(mod(seed * 17, 4)) + 0.5, shown),
      b: vec4(abs(tumble), petal, snow, rain),
      hide: leaf.z <= 0,
    }
  },
  spot => {
    const across = spot.a.x
    const along = spot.a.y
    const petal = spot.b.y
    const snow = spot.b.z
    const rain = spot.b.w
    const almond = 1 - petal - snow - rain

    // How far inside the shape, across its width: an almond leaf along its length (y), pointed at both
    // ends; a petal, round and widest near its tip, a notch cut in the tip; a round flake; a thin streak.
    const leafIn = (1 - along * along) * (0.9 - 0.15 * along) - abs(across)
    const petalIn = min(
      sqrt(max(1 - along * along, 0)) * (0.8 + 0.2 * along) - abs(across),
      (0.75 + 1.4 * abs(across) - along) * 0.5,
    )
    const flakeIn = 1 - length(vec2(across, along))
    const inside = leafIn * almond + petalIn * petal + flakeIn * snow + (1 - abs(across)) * rain
    const edge = clamp(inside / max(fwidth(across) * 1.5, 0.001), 0, 1)
    // A flake is soft all over; a drop is brightest at its head, its low end.
    const head = mix(1, mix(0.15, 1, smoothstep(1, -0.7, along)), rain)
    const solid = mix(edge, smoothstep(0, 0.6, flakeIn), snow) * head
    // A leaf has a darker midrib.
    const rib = (1 - smoothstep(0.05, 0.12, abs(across))) * almond
    const colour = COLOURS.at(floor(spot.a.z)) * (1 - 0.3 * rib) * (0.75 + 0.25 * spot.b.x)
    // Dimmer where the scene beneath is dark, as at night.
    const under = scene.sample(spot.uv)
    const light = mix(0.45, 1, smoothstep(0.15, 0.6, dot(under.rgb, vec3(0.3, 0.59, 0.11))))
    const alpha = solid * spot.a.w * (0.95 - 0.25 * rain)

    return vec4(colour * light * alpha, alpha)
  },
)

// Nothing of its own: they are drawn straight onto it.
const show = picture(() => vec4(0, 0, 0, 0))

export default shader({ fps: 30, passes: [leaves, show, draw] })
