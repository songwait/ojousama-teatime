import { buffer, clamp, dot, exp, fresh, length, max, min, picture, pointers, shader, size, smoothstep, still, vec2, vec3, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// Ripples on the backdrop's sea: the pointer drawn across the bare backdrop stirs the water, a click
// splashes. A wave runs on a grid in a buffer; the picture lights its slopes over the sea alone, and
// leaves the Svg beneath to show through everywhere else.

// The backdrop is a 1600x900 painting laid over the window with `slice`. In it (0 to 1 from the top
// left) the sea lies below the horizon and above the stone wall, which slopes up toward the pillar.
const HORIZON = 0.6
const WALL_LEFT = 0.83
const WALL_SLOPE = 0.18
const PILLAR = 0.92

// More columns than rows, so a ring spreads wider than tall, as water seen from the shore does.
const COLUMNS = 480
const ROWS = 120
const DAMPING = 0.986

function painting(uv: vec2): vec2 {
  const scale = max(size.x / 1600, size.y / 900)
  const x = (uv.x * size.x - (size.x - 1600 * scale) / 2) / (1600 * scale)
  const y = ((1 - uv.y) * size.y - (size.y - 900 * scale) / 2) / (900 * scale)

  return vec2(x, y)
}

function sea(uv: vec2): number {
  const at = painting(uv)
  const wall = WALL_LEFT - WALL_SLOPE * at.x
  const below = smoothstep(HORIZON, HORIZON + 0.03, at.y)
  const above = 1 - smoothstep(wall - 0.02, wall + 0.005, at.y)
  const inside = 1 - smoothstep(PILLAR - 0.02, PILLAR, at.x)

  return below * above * inside
}

// Each texel holds the water's height now (x) and a step ago (y).
const wave: Buffer = buffer({ size: [COLUMNS, ROWS], float: 16, filter: 'linear', repeat: 2 }, p => {
  if (fresh) {
    return vec4(0)
  }

  const here = wave.at(p.cell)
  const around =
    wave.at(p.cell + vec2(1, 0)).x + wave.at(p.cell - vec2(1, 0)).x + wave.at(p.cell + vec2(0, 1)).x + wave.at(p.cell - vec2(0, 1)).x
  let height = (around * 0.5 - here.y) * DAMPING
  const spot = p.uv * vec2(COLUMNS, ROWS)

  for (const pointer of pointers) {
    if (pointer.over < 0.5 && pointer.gone <= 0) {
      // The way it came this frame, in texels, and how near this texel lies to it.
      const from = pointer.where.zw * vec2(COLUMNS, ROWS)
      const way = pointer.where.xy * vec2(COLUMNS, ROWS) - from
      const along = clamp(dot(spot - from, way) / max(dot(way, way), 0.0001), 0, 1)
      const near = length(spot - (from + way * along))
      const isSplash = pointer.down > 0.5 && pointer.age < 0.12 ? 1 : 0
      const speed = min(length(way), 6) / 6
      const push = isSplash * 0.9 * exp((-near * near) / 6) + (1 - isSplash) * speed * 0.22 * exp((-near * near) / 2)

      height = height + push * sea(pointer.where.xy)
    }
  }

  return vec4(clamp(height, -2, 2), here.x, 0, 1)
})

// The light, worked out at half a texel a point: the picture only looks it up.
const lit: Buffer = buffer({ scale: 0.5, filter: 'linear' }, p => {
  const shown = sea(p.uv) * (1 - still)

  if (shown <= 0) {
    return vec4(0)
  }

  const across = wave.sample(p.uv + vec2(1 / COLUMNS, 0)).x - wave.sample(p.uv - vec2(1 / COLUMNS, 0)).x
  const up = wave.sample(p.uv + vec2(0, 1 / ROWS)).x - wave.sample(p.uv - vec2(0, 1 / ROWS)).x
  // Lit from the low sun at the left: slopes that face up and left catch it.
  const slope = up * 0.8 - across * 0.35
  const glow = clamp(slope * 3, 0, 1) * shown * 0.8
  const shade = clamp(-slope * 3, 0, 1) * shown * 0.4

  return vec4(vec3(1, 0.95, 0.88) * glow, clamp(glow + shade, 0, 1))
})

const light = picture(p => lit.sample(p.uv))

export default shader({ fps: 30, passes: [wave, lit, light] })
