import {
  abs, buffer, clamp, cos, dot, dt, exp, fract, frame, fwidth, max, min, mix, mod, picture, pointers, scene, shader,
  shapes, sin, size, smoothstep, step, table, time, vec2, vec3, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// Falling leaves on the backdrop: the pointer moving anywhere in the window lets a leaf fall from it now
// and then, a click throws a handful. Each leaf tumbles, sways and drifts down, lit by the scene beneath.

const SLOTS = 64
const BURST = 5                     // slots a frame may fill: a click's first frames throw this many each
const LIFE = 7                      // seconds a leaf lasts
const DRAG = 1.6                    // how fast a thrown leaf's own speed dies away, a second

const CORNERS = table([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]])
const COLOURS = table([[0.91, 0.51, 0.23], [0.95, 0.64, 0.24], [0.83, 0.33, 0.18], [0.96, 0.77, 0.33]])

// Each slot holds a leaf: where it set off (x, y, in points), the seconds it has left, and its seed,
// plus 2 for one thrown by a click. A slot with no time left is free, so a cleared buffer holds none.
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

// The leaves drawn as quads, each shaped and coloured in `paint`, into a layer the picture shows.
const layer: Buffer = buffer({ scale: 1 })

const draw = shapes(
  { count: 6, instances: SLOTS, cover: 0.02, draw: 'triangles', into: layer, clear: true, blend: 'over' },
  (vertex, instance) => {
    const leaf = leaves.at(vec2(instance, 0))
    const age = LIFE - leaf.z
    const thrown = step(1.5, leaf.w)
    const seed = fract(leaf.w)
    const phase = seed * 6.28

    // A click throws it up and out; the pointer passing lets it slip off sideways.
    const aim = phase * 1.7
    const pop = mix(90, 190, fract(seed * 7.3))
    const start = vec2(
      thrown * cos(aim) * pop + (1 - thrown) * (fract(seed * 3.1) - 0.5) * 40,
      thrown * (sin(aim) * 0.6 + 0.8) * pop + (1 - thrown) * 10,
    )
    const spent = (1 - exp(-DRAG * age)) / DRAG
    const sway = mix(14, 32, fract(seed * 5.7))
    const swing = mix(1.6, 2.6, fract(seed * 9.1))
    const fall = mix(55, 95, fract(seed * 4.9))
    const where = vec2(
      leaf.x + start.x * spent + sway * (sin(swing * age + phase) - sin(phase)),
      leaf.y + start.y * spent - fall * (age - spent),
    )

    // It turns as it falls, rocks with its sway, and tumbles: its width swings through edge-on.
    const turnAngle = phase + (fract(seed * 4.3) - 0.5) * 2 * age + 0.6 * sin(swing * age + phase)
    const tumble = cos(mix(2, 5, fract(seed * 2.7)) * age + phase)
    const length = mix(6, 10, fract(seed * 6.1))
    const corner = CORNERS.at(vertex)
    const local = vec2(corner.x * length * 0.45 * max(abs(tumble), 0.15), corner.y * length)
    const turned = vec2(
      local.x * cos(turnAngle) - local.y * sin(turnAngle),
      local.x * sin(turnAngle) + local.y * cos(turnAngle),
    )
    const shown = min(age / 0.15, 1) * (1 - smoothstep(LIFE - 1, LIFE, age))

    return {
      at: vec2(((where + turned) / size) * 2 - 1),
      a: vec4(corner.x, corner.y, mod(seed * 17, 4), shown),
      b: vec4(abs(tumble), 0, 0, 0),
      hide: leaf.z <= 0,
    }
  },
  spot => {
    // An almond leaf along its length (y), pointed at both ends, with a darker midrib.
    const across = spot.a.x
    const along = spot.a.y
    const half = (1 - along * along) * (0.9 - 0.15 * along)
    const edge = clamp((half - abs(across)) / max(fwidth(across) * 1.5, 0.001), 0, 1)
    const rib = 1 - smoothstep(0.05, 0.12, abs(across))
    const colour = COLOURS.at(spot.a.z) * (1 - 0.3 * rib) * (0.75 + 0.25 * spot.b.x)
    // Dimmer where the scene beneath is dark, as at night.
    const under = scene.sample(spot.uv)
    const light = mix(0.45, 1, smoothstep(0.15, 0.6, dot(under.rgb, vec3(0.3, 0.59, 0.11))))
    const alpha = edge * spot.a.w * 0.95

    return vec4(colour * light * alpha, alpha)
  },
)

const show = picture(p => layer.sample(p.uv))

export default shader({ fps: 30, passes: [leaves, layer, draw, show] })
