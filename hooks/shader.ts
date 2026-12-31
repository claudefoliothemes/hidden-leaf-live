// Hidden Leaf Live. PRIVATE: an unofficial fan theme after the mood of the Naruto series, so it is
// never part of the public themes repo. Nothing from the series is in it: no character, no face,
// no emblem, no lettering. Every shape here is drawn from scratch.
// A ninja village at sunset under a great rock cliff. Left of the chat is a training ground at
// the forest's edge: three wooden posts, a round straw target with knives in it, and tall trees
// round a low sun. Right of it the village climbs to the foot of the cliff: tiled roofs and round
// ones, water tanks, power lines, wooden scaffolding up the rock, and a ramen stall in the corner
// with its paper lantern lit and a bowl steaming on the counter. Green leaves ride the wind across
// all of it in loose spirals and gather round the pointer. A press is a throw: a star spins in
// from the left and sticks in the nearest post or the target, and where the press landed there is
// a puff of white smoke that clears to show a short log dropping to the ground. Now and then the
// village throws one of its own.
// "land" draws what holds still, once; "throws" remembers the last four throws; "cues" works out
// each frame where the stars, the smoke, the log, and the pointer are; the picture adds what moves.
import { abs, atan, buffer, clamp, cos, dt, exp, first, floor, fract, max, min, mix, mod, picture, pointers, shader, sin, size, smoothstep, sqrt, time, vec2, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// Heights are parts of the window from its foot; widths are in window heights. Things left of the
// chat are measured from the sidebar's edge, things right of it from the window's right edge.
// The sun: how far right of the sidebar's edge, how high, and how big.
const SUN_X = 0.128
const SUN_Y = 0.478
const SUN_R = 0.056
// The training ground: where each of the three posts stands, half a post's width, the ground
// they stand on, and the straw target.
const POST_A = 0.06
const POST_B = 0.112
const POST_C = 0.164
const POST_HALF = 0.0115
const POST_FOOT = 0.085
const TARGET_X = 0.222
const TARGET_Y = 0.245
const TARGET_R = 0.038
// The ramen stall, from the right edge: its lantern, and the bowl on its counter.
const LANTERN_X = 0.226
const LANTERN_Y = 0.186
const BOWL_X = 0.082
const BOWL_Y = 0.143
// A thrown star: how big it is, how long it flies, how long it stays stuck, and how long it
// takes to fade after that.
const STAR = 0.019
const FLIGHT = 0.34
const STAY = 16
const FADE = 3
// How often the village throws a star of its own, and when in that round its two throws come.
const STORY = 90
const CUE_A = 22
const CUE_B = 25.5
// Where a log comes to rest, and how hard it falls.
const REST = 0.088
const FALL = 3
// 1 to draw the leaves on the wind, 0 for the picture without them.
const LEAVES = 1

const hash = (x: number, y: number) => fract(sin(x * 12.9898 + y * 78.233) * 43758.5453)
// 1 inside a box, 0 outside, soft over `e` at the edge.
const box = (x: number, y: number, x0: number, x1: number, y0: number, y1: number, e: number) =>
  smoothstep(x0 - e, x0 + e, x) * smoothstep(x1 + e, x1 - e, x) * smoothstep(y0 - e, y0 + e, y) * smoothstep(y1 + e, y1 - e, y)
// How far a spot is from the line from a to b.
const dseg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const px = x - ax
  const py = y - ay
  const dx = bx - ax
  const dy = by - ay
  const h = clamp((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
  const qx = px - dx * h
  const qy = py - dy * h
  return sqrt(qx * qx + qy * qy)
}
const disc = (x: number, y: number, cx: number, cy: number, r: number, e: number) =>
  smoothstep(r + e, r - e, sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)))
// How far outside a box with round corners a spot is (below 0 inside it).
const pill = (x: number, y: number, halfX: number, halfY: number, round: number) => {
  const ox = abs(x) - halfX + round
  const oy = abs(y) - halfY + round
  const mx = max(ox, 0)
  const my = max(oy, 0)
  return sqrt(mx * mx + my * my) + min(max(ox, oy), 0) - round
}
// How far outside a four-point throwing star a spot is (below 0 inside it): its points reach
// `big` along the axes, and its waist is two fifths of that.
const starEdge = (x: number, y: number, big: number) => {
  const ax = abs(x)
  const ay = abs(y)
  return 0.3669 * (max(ax, ay) - big) + 0.9303 * min(ax, ay)
}
// Two lights laid over each other the way light adds up on a screen.
const lit = (under: number, light: number) => 1 - (1 - under) * (1 - clamp(light, 0, 1))

// Everything that holds still. x, y, z: its color. w: below 0, open sky; above 0, a lit window,
// and the number says when in its round it comes on.
const land = buffer({ scale: 1, once: true, float: 16, filter: 'linear' }, p => {
  const wide = size.x / size.y
  const u = p.uv.x
  const v = p.uv.y
  const e = 0.7 / size.y
  // Across the whole window, from the sidebar's edge, and from the right edge.
  const xa = u * wide
  const xl = (u - 0.165) * wide
  const xr = (1 - u) * wide

  // The sky: gold where the sun goes down, then orange, rose, and a dusky violet overhead.
  const s1 = smoothstep(0.3, 0.47, v)
  const s2 = smoothstep(0.43, 0.63, v)
  const s3 = smoothstep(0.57, 0.82, v)
  const s4 = smoothstep(0.76, 1.05, v)
  let r = mix(mix(mix(mix(1, 1, s1), 0.98, s2), 0.8, s3), 0.45, s4)
  let g = mix(mix(mix(mix(0.85, 0.67, s1), 0.51, s2), 0.42, s3), 0.32, s4)
  let b = mix(mix(mix(mix(0.53, 0.38, s1), 0.43, s2), 0.54, s3), 0.58, s4)
  let own = -1
  // Paint: a new color laid over what is there, where `m` is 1.
  const put = (m: number, cr: number, cg: number, cb: number) => {
    r = mix(r, cr, m)
    g = mix(g, cg, m)
    b = mix(b, cb, m)
    own = m > 0.5 ? 0 : own
  }
  // A lit window: paint that also says when in its round the light comes on.
  const lamp = (m: number, cr: number, cg: number, cb: number, when: number) => {
    r = mix(r, cr, m)
    g = mix(g, cg, m)
    b = mix(b, cb, m)
    own = m > 0.5 ? when : own
  }

  // The sun and the glow round it.
  const sx = xl - SUN_X
  const sy = v - SUN_Y
  const fromSun = sqrt(sx * sx + sy * sy)
  const glow = exp(-(fromSun * fromSun) / 0.06)
  r = lit(r, 0.2 * glow)
  g = lit(g, 0.3 * glow)
  b = lit(b, 0.16 * glow)
  const sun = smoothstep(SUN_R + e, SUN_R - e, fromSun)
  r = mix(r, 1, sun)
  g = mix(g, 0.97 - 0.12 * clamp(-sy / SUN_R, 0, 1), sun)
  b = mix(b, 0.8 - 0.3 * clamp(-sy / SUN_R, 0, 1), sun)

  // Long streaks of cloud, lit from below.
  const band = sin(xa * 2.3 + sin(v * 7.5) * 1.4 + 0.9) * sin(v * 16 + xa * 0.9)
  const cloud = 0.62 * smoothstep(0.32, 0.95, band) * smoothstep(0.5, 0.62, v) * smoothstep(1.04, 0.84, v)
  r = mix(r, mix(1, 0.72, s3), cloud)
  g = mix(g, mix(0.68, 0.36, s3), cloud)
  b = mix(b, mix(0.5, 0.56, s3), cloud)
  const wisp = 0.42 * smoothstep(0.55, 1, sin(xa * 5.1 + v * 3) * sin(v * 57 + xa * 1.9)) * smoothstep(0.46, 0.55, v) * smoothstep(0.8, 0.64, v)
  r = mix(r, 1, wisp)
  g = mix(g, 0.8, wisp)
  b = mix(b, 0.6, wisp)

  // Two ranges of far hills, the nearer one wooded.
  const farTop = 0.44 + 0.05 * sin(xl * 2.1 + 3.6) + 0.025 * sin(xl * 5.3 + 2.2) + 0.012 * sin(xl * 11.7)
  put(smoothstep(farTop + e, farTop - e, v), mix(0.9, 0.8, smoothstep(farTop, farTop - 0.12, v)), mix(0.56, 0.47, smoothstep(farTop, farTop - 0.12, v)), 0.5)
  const midTop = 0.395 + 0.035 * sin(xl * 3.3 + 1) + 0.018 * sin(xl * 8.1 + 0.5) + 0.006 * abs(sin(xl * 55))
  put(smoothstep(midTop + e, midTop - e, v), mix(0.56, 0.4, smoothstep(midTop, midTop - 0.1, v)), mix(0.47, 0.42, smoothstep(midTop, midTop - 0.1, v)), mix(0.36, 0.33, smoothstep(midTop, midTop - 0.1, v)))

  // Shafts of light fan out from the sun over the sky and the far hills.
  if (xl < 0.5 && v > 0.25 && v < 0.82) {
    const fan = atan(sy, sx)
    const shaft = 0.13 * smoothstep(0.25, 1, sin(fan * 9 + 1.3) * sin(fan * 23 + 0.4)) * exp(-fromSun / 0.22) * smoothstep(SUN_R, SUN_R * 2.2, fromSun)
    r = lit(r, shaft)
    g = lit(g, 0.82 * shaft)
    b = lit(b, 0.5 * shaft)
  }

  // The great cliff over the village: a wall of weathered rock in tall buttresses, lit from the
  // left, with a few ledges across it and trees along its top. It is plain rock: nothing is
  // carved in it.
  if (v > 0.3) {
    // It ends in a shoulder well short of the training ground, however wide the window is.
    const shoulder = max(smoothstep(0.7, 1.14, xr), smoothstep(0.66, 0.4, xl))
    const cliffTop = 0.842 + 0.012 * sin(xr * 9.1) + 0.007 * sin(xr * 23 + 1) - 0.56 * shoulder * shoulder
    const rock = smoothstep(cliffTop + e, cliffTop - e, v)
    const fluted = 0.55 * sin(xr * 23 + 1.5 * sin(v * 5 + xr * 4)) + 0.3 * sin(xr * 61 + 2 * sin(v * 9 + 1) + 1.3)
    const tone = smoothstep(-0.6, 0.7, fluted)
    const step = fract(v * 5.3 + 0.3 * sin(xr * 5.5 + 1) + 0.08 * sin(xr * 31))
    const ledge = 1 - 0.2 * smoothstep(0.045, 0.0, step) + 0.1 * smoothstep(0.045, 0.075, step) * smoothstep(0.22, 0.075, step)
    const crack = 1 - 0.2 * smoothstep(0.985, 1, sin(xr * 150 + 3 * sin(v * 17)))
    const mist = 0.55 * smoothstep(0.58, 0.4, v)
    const dim = ledge * crack
    put(rock, mix(mix(0.7, 1, tone) * dim, 0.9, mist), mix(mix(0.42, 0.71, tone) * dim, 0.58, mist), mix(mix(0.42, 0.47, tone) * dim, 0.52, mist))
    // The trees along the top.
    const crown = cliffTop + 0.006 + 0.013 * abs(sin(xr * 47 + sin(xr * 13) * 2))
    put(smoothstep(crown + e, crown - e, v) * smoothstep(cliffTop - 0.012, cliffTop - 0.006, v) * (xr < 1.16 ? 1 : 0), mix(0.2, 0.46, smoothstep(crown - 0.012, crown, v)), mix(0.33, 0.52, smoothstep(crown - 0.012, crown, v)), 0.2)
  }

  // Scaffolding up the rock: three walkways on struts, a rail along each, and stairs between.
  if (xr < 0.27 && v > 0.5 && v < 0.78) {
    const walk = (x0: number, x1: number, y: number) => {
      const strut = abs(fract(xr / 0.034) - 0.5) > 0.43 ? 1 : 0
      put(box(xr, v, x0, x1, y - 0.045, y + 0.024, e) * strut, 0.36, 0.21, 0.18)
      put(box(xr, v, x0 - 0.004, x1 + 0.004, y - 0.0045, y + 0.0025, e), 0.36, 0.21, 0.18)
      put(box(xr, v, x0 - 0.004, x1 + 0.004, y + 0.0025, y + 0.0048, e), 1, 0.74, 0.46)
      put(box(xr, v, x0, x1, y + 0.022, y + 0.0245, e), 0.5, 0.3, 0.22)
    }
    walk(0.028, 0.25, 0.565)
    walk(0.064, 0.21, 0.655)
    walk(0.02, 0.15, 0.742)
    const stairs = min(dseg(xr, v, 0.222, 0.567, 0.176, 0.655), dseg(xr, v, 0.088, 0.657, 0.128, 0.742))
    put(smoothstep(0.0034 + e, 0.0034 - e, stairs), 0.36, 0.21, 0.18)
    const rails = min(dseg(xr, v, 0.222, 0.589, 0.176, 0.677), dseg(xr, v, 0.088, 0.679, 0.128, 0.764))
    put(smoothstep(0.0013 + e, 0.0013 - e, rails), 0.5, 0.3, 0.22)
  }

  // One row of the village: lots along the foot of the cliff, each a house under a tiled roof,
  // a round tower under a dome, a flat roof with a water tank and a pipe, or a big leafy tree.
  // `haze` is how far the row has sunk into the evening air, and `edge` is where the row
  // begins, behind the forest, with its houses growing as it goes.
  const row = (base: number, lot: number, seed: number, tall: number, haze: number, edge: number) => {
    if (v > base - 0.05 && v < base + tall + 0.075 * (lot / 0.1) && xl > edge) {
      const at = (xr + 0.012 * sin(xr * 9 + seed)) / lot + seed
      const n = floor(at)
      const cx = fract(at) - 0.5
      const kind = hash(n, seed + 1.3)
      const grown = smoothstep(edge, edge + 0.16, xl)
      const top = base + tall * (0.5 + 0.5 * hash(n, seed + 2.7)) * grown
      const pale = fract(kind * 17.3)
      const tile = fract(kind * 41.7)
      const k = (lot / 0.1) * (0.4 + 0.6 * grown)
      const ex = e / lot
      const isTree = kind < 0.2 ? 1 : 0
      const isTower = kind > 0.2 && kind < 0.46 ? 1 : 0
      const isFlat = kind > 0.8 ? 1 : 0
      const isHouse = (1 - isTree) * (1 - isTower) * (1 - isFlat)
      const half = isTower > 0.5 ? 0.26 : 0.43
      // The walls: cream, lit from the left, with the side that faces away in shade.
      const wall = (1 - isTree) * smoothstep(half + ex, half - ex, abs(cx)) * smoothstep(top + e, top - e, v) * (v > base - 0.04 ? 1 : 0)
      const shade = isTower > 0.5 ? smoothstep(0.1, -0.24, cx) : smoothstep(-0.14, -0.16, cx)
      let cr = mix(mix(1, 0.94, pale), 0.66, shade)
      let cg = mix(mix(0.87, 0.73, pale), 0.44, shade)
      let cb = mix(mix(0.66, 0.56, pale), 0.47, shade)
      let cover = wall
      const coat = (m: number, nr: number, ng: number, nb: number) => {
        cr = mix(cr, nr, m)
        cg = mix(cg, ng, m)
        cb = mix(cb, nb, m)
        cover = max(cover, m)
      }
      // Windows, some of them lit.
      const cols = isTower > 0.5 ? 2 : 4
      const wx = ((cx + half) / (2 * half)) * cols
      const wy = (v - base) / (0.034 * k)
      const pane = wall * box(fract(wx), fract(wy), 0.26, 0.74, 0.3, 0.8, 0.05) * (v < top - 0.014 * k ? 1 : 0) * (v > base ? 1 : 0)
      const room = hash(n * 7.13 + floor(wx), floor(wy) + seed * 3.1)
      const isLit = room > 0.45 ? 1 : 0
      coat(pane * (1 - isLit), 0.4, 0.29, 0.38)
      coat(pane * isLit, 1, 0.84, 0.5)
      const when = pane * isLit > 0.5 ? 0.2 + 0.6 * fract(room * 29.3) : 0
      // The roof's color: terracotta, red, ochre, or teal, brighter on the side toward the sun.
      const sunny = 0.78 + 0.3 * smoothstep(-0.3, 0.35, cx)
      const tr = (tile < 0.3 ? 0.9 : tile < 0.55 ? 0.8 : tile < 0.78 ? 0.96 : 0.3) * sunny
      const tg = (tile < 0.3 ? 0.45 : tile < 0.55 ? 0.27 : tile < 0.78 ? 0.69 : 0.53) * sunny
      const tb = (tile < 0.3 ? 0.27 : tile < 0.55 ? 0.22 : tile < 0.78 ? 0.31 : 0.5) * sunny
      // A tiled roof: wide at the eaves, narrow at the ridge, with rows of tiles.
      const t = (v - top) / (0.042 * k)
      const reach = mix(0.49, 0.2, clamp(t, 0, 1))
      const ridge = fract(t * 5) < 0.2 || t < 0.06 ? 0.72 : 1
      coat(isHouse * (t > -0.1 && t < 1 ? 1 : 0) * smoothstep(reach + ex, reach - ex, abs(cx)), tr * ridge, tg * ridge, tb * ridge)
      // A dome on a ring, with a knob on top.
      const domeX = cx / (half + 0.075)
      const domeY = (v - top) / (0.052 * k)
      const round = sqrt(domeX * domeX + domeY * domeY)
      coat(isTower * (v > top - 0.003 ? 1 : 0) * smoothstep(1 + 0.03 / k, 1 - 0.03 / k, round), tr, tg, tb)
      coat(isTower * box(cx, v, -half - 0.115, half + 0.115, top - 0.008 * k, top + 0.003 * k, ex), tr * 0.7, tg * 0.7, tb * 0.7)
      coat(isTower * disc(cx * lot, v, 0, top + 0.056 * k, 0.006 * k, e), tr * 0.7, tg * 0.7, tb * 0.7)
      // A flat roof: a low wall round it, a water tank on legs, a pipe down the front, an aerial.
      coat(isFlat * box(cx, v, -half - 0.03, half + 0.03, top - 0.004, top + 0.007 * k, ex), 0.74, 0.52, 0.47)
      const tankX = (cx - 0.08) * lot
      coat(isFlat * max(box(tankX, v, -0.0155 * k, -0.0125 * k, top, top + 0.02 * k, e), box(tankX, v, 0.0125 * k, 0.0155 * k, top, top + 0.02 * k, e)), 0.3, 0.2, 0.22)
      const tank = smoothstep(e, -e, pill(tankX, v - top - 0.036 * k, 0.021 * k, 0.018 * k, 0.007 * k))
      const tankLit = smoothstep(top + 0.026 * k, top + 0.054 * k, v)
      coat(isFlat * tank, mix(0.5, 0.95, tankLit), mix(0.36, 0.7, tankLit), mix(0.4, 0.5, tankLit))
      coat(isFlat * max(box(cx * lot, v, -0.031 * k, -0.027 * k, base + 0.02, top + 0.03 * k, e), box(cx * lot, v, -0.031 * k, 0.0, top + 0.028 * k, top + 0.032 * k, e)), 0.34, 0.24, 0.27)
      coat(isFlat * max(box(cx * lot, v, 0.0285 * k, 0.0305 * k, top, top + 0.06 * k, e), box(cx * lot, v, 0.021 * k, 0.038 * k, top + 0.046 * k, top + 0.048 * k, e)), 0.26, 0.18, 0.22)
      // A big tree: a trunk and three rounds of leaves, bright where the low sun catches them.
      const tx = cx * lot
      const high = top - base
      const big = lot * (0.3 + 0.7 * grown)
      const leafy = max(disc(tx, v, 0, base + 0.78 * high, 0.4 * big, e), max(disc(tx, v, 0.19 * big, base + 0.5 * high, 0.29 * big, e), disc(tx, v, -0.2 * big, base + 0.56 * high, 0.3 * big, e)))
      const sunlit = smoothstep(-0.1, 0.5, (tx + (v - base - 0.6 * high) * 1.3) / lot)
      const clump = 0.5 + 0.5 * sin(tx * 260 + sin(v * 170) * 2) * sin(v * 210 + tx * 60)
      coat(isTree * box(tx, v, -0.011 * k, 0.011 * k, base - 0.04, base + 0.5 * high, e), 0.3, 0.19, 0.17)
      coat(isTree * leafy, mix(0.11, 0.56, sunlit) + 0.06 * clump, mix(0.27, 0.6, sunlit) + 0.07 * clump, mix(0.17, 0.2, sunlit))
      r = mix(r, mix(cr, 0.92, haze), cover)
      g = mix(g, mix(cg, 0.6, haze), cover)
      b = mix(b, mix(cb, 0.52, haze), cover)
      own = cover > 0.5 ? when : own
    }
  }
  row(0.375, 0.074, 3.7, 0.105, 0.34, 0.5)
  put(0.3 * smoothstep(0.42, 0.33, v) * smoothstep(0.26, 0.33, v) * smoothstep(0.4, 0.6, xl), 1, 0.7, 0.52)
  row(0.275, 0.094, 11.2, 0.125, 0.16, 0.46)
  put(0.22 * smoothstep(0.32, 0.25, v) * smoothstep(0.18, 0.25, v) * smoothstep(0.4, 0.6, xl), 1, 0.72, 0.52)

  // Poles and the lines between them.
  if (v > 0.09 && v < 0.44 && xl > 0.5) {
    const span = (xr - 0.262) / 0.345
    const along = fract(span)
    const sag = 4 * along * (1 - along)
    const wires = min(abs(v - 0.418 + 0.03 * sag), abs(v - 0.398 + 0.038 * sag))
    put(0.85 * smoothstep(0.0012 + e, 0.0012 - e, wires) * (v < 0.43 ? 1 : 0), 0.22, 0.13, 0.2)
    const pole = (along > 0.5 ? along - 1 : along) * 0.345
    put(max(box(pole, v, -0.0038, 0.0038, 0.1, 0.432, e), box(pole, v, -0.02, 0.02, 0.395, 0.4, e)), 0.26, 0.16, 0.2)
    put(box(pole, v, -0.016, 0.016, 0.415, 0.42, e), 0.26, 0.16, 0.2)
  }
  row(0.16, 0.118, 23.4, 0.15, 0, 0.42)

  // The ground: grass, and a lane of packed earth across it, warm where the light lies. A
  // stream comes down from the village under a red bridge and crosses the lane under planks.
  if (v < 0.18) {
    const lane = smoothstep(0.03, 0.05, v) * smoothstep(0.102, 0.092, v + 0.004 * sin(xa * 23))
    const warm = smoothstep(0, 0.12, v)
    put(smoothstep(0.118 + e, 0.118 - e, v + 0.004 * abs(sin(xa * 67 + sin(xa * 9) * 3))), mix(0.2, 0.42, warm), mix(0.3, 0.48, warm), mix(0.15, 0.2, warm))
    put(lane, mix(0.56, 0.88, warm), mix(0.38, 0.64, warm), mix(0.28, 0.42, warm))
    put(0.25 * lane * smoothstep(0.6, 1, sin(xa * 41 + v * 130) * sin(xa * 13 - v * 60)), 0.5, 0.33, 0.25)
    const fall = 0.118 - v
    const bank = 0.72 + fall * 0.4 + 0.012 * sin(v * 70)
    const reach = 0.02 + fall * 0.28
    // In a narrow window the stream would come out under the training ground: it stops short of it.
    const clear = smoothstep(0.4, 0.46, xl)
    const water = smoothstep(reach + e, reach - e, abs(xr - bank)) * (v < 0.118 ? 1 : 0) * clear
    put(water, mix(0.62, 1, warm), mix(0.52, 0.76, warm), mix(0.6, 0.6, warm))
    put(0.45 * water * smoothstep(0.6, 1, sin(v * 420 + xr * 40 + 2 * sin(xr * 90))), 1, 0.93, 0.8)
    const plank = box(xr, v, bank - reach - 0.014, bank + reach + 0.014, 0.052, 0.088, e) * clear
    put(plank, fract(xr / 0.0105) < 0.14 ? 0.3 : mix(0.5, 0.8, warm), fract(xr / 0.0105) < 0.14 ? 0.18 : mix(0.32, 0.54, warm), fract(xr / 0.0105) < 0.14 ? 0.15 : mix(0.22, 0.34, warm))
    const bx = xr - 0.72
    const arch = 0.118 + 0.036 * (1 - (bx / 0.105) * (bx / 0.105))
    const onBridge = (abs(bx) < 0.105 ? 1 : 0) * clear
    put(onBridge * smoothstep(0.0055 + e, 0.0055 - e, abs(v - arch)), 0.84, 0.2, 0.16)
    put(onBridge * smoothstep(0.0022 + e, 0.0022 - e, abs(v - arch - 0.022)), 0.9, 0.27, 0.2)
    put(onBridge * (abs(fract(bx / 0.03) - 0.5) > 0.42 ? 1 : 0) * (v > arch && v < arch + 0.024 ? 1 : 0), 0.78, 0.18, 0.15)
    put(max(box(abs(bx), v, 0.1, 0.11, 0.1, 0.156, e), box(abs(bx), v, 0.097, 0.113, 0.156, 0.162, e)) * clear, 0.7, 0.16, 0.14)
  }

  // The forest behind the training ground: a far wall of crowns that the low sun rims with
  // gold, and a nearer, darker one. Both fall away toward the village.
  if (v < 0.58 && xl < 0.62) {
    const thins = smoothstep(0.6, 0.42, xl)
    const farWood = mix(0.1, 0.372 + 0.17 * smoothstep(0.03, -0.14, xl) + 0.028 * sin(xl * 15 + 1.2) + 0.016 * abs(sin(xl * 41 + 0.5)), thins)
    const farIn = smoothstep(farWood + e, farWood - e, v) * (v > 0.09 ? 1 : 0)
    const farLeaf = 0.5 + 0.5 * sin(xl * 63 + sin(v * 40) * 1.5) * sin(v * 52 + xl * 9)
    const farUp = smoothstep(0.1, farWood, v)
    put(farIn, mix(0.08, 0.17, farUp) + 0.07 * farLeaf, mix(0.17, 0.31, farUp) + 0.08 * farLeaf, mix(0.13, 0.17, farUp) + 0.02 * farLeaf)
    put(0.75 * farIn * smoothstep(farWood - 0.016, farWood - 0.002, v), 0.72, 0.66, 0.26)
    const nearWood = mix(0.1, 0.248 + 0.04 * sin(xl * 23 + 2) + 0.02 * abs(sin(xl * 57 + 1)) + 0.1 * smoothstep(0.0, -0.12, xl), smoothstep(0.52, 0.36, xl))
    const nearIn = smoothstep(nearWood + e, nearWood - e, v) * (v > 0.09 ? 1 : 0)
    put(nearIn, 0.06 + 0.04 * farLeaf, 0.13 + 0.06 * farLeaf, 0.1 + 0.02 * farLeaf)
    put(0.5 * nearIn * smoothstep(nearWood - 0.012, nearWood - 0.002, v), 0.4, 0.46, 0.2)
    put(nearIn * (fract(xl / 0.037 + 0.3 * sin(xl * 31)) < 0.16 ? 1 : 0) * (v < 0.19 ? 1 : 0), 0.16, 0.1, 0.11)
  }

  // The training ground: three posts and a straw target, with their long shadows on the earth.
  if (xl > 0.0 && xl < 0.3 && v < 0.3) {
    // The shadows fall away from the sun.
    const shadow = (x: number) => smoothstep(0.014, 0.008, abs(xl - x - (POST_FOOT - v) * (x - SUN_X) * 4.5)) * (v < POST_FOOT ? 1 : 0) * smoothstep(0.0, 0.04, v)
    put(0.42 * max(max(shadow(POST_A), shadow(POST_B)), max(shadow(POST_C), shadow(TARGET_X))), 0.2, 0.12, 0.16)
    // A post: a log set in the ground, dark against the light with both edges lit, a band of
    // rope near its top, and a pale end.
    const post = (x: number, top: number) => {
      const off = abs(xl - x) / POST_HALF
      const body = smoothstep(1 + e / POST_HALF, 1 - e / POST_HALF, off) * (v > POST_FOOT - 0.006 && v < top ? 1 : 0)
      const edge = smoothstep(0.45, 1, off)
      const grain = 0.06 * sin(xl * 900 + sin(v * 60) * 2)
      put(disc(xl, v, x, POST_FOOT - 0.004, 0.02, 0.012) * (v < POST_FOOT ? 0.5 : 0), 0.2, 0.12, 0.14)
      put(body, mix(0.4, 0.98, edge) + grain, mix(0.25, 0.66, edge) + grain, mix(0.19, 0.38, edge) + grain)
      const isRope = v > top - 0.082 && v < top - 0.04 ? 1 : 0
      const twist = fract((v + (xl - x) * 0.3) / 0.0068) < 0.3 ? 0.78 : 1
      put(body * isRope, mix(0.62, 1, edge) * twist, mix(0.52, 0.88, edge) * twist, mix(0.4, 0.62, edge) * twist)
      const ox = (xl - x) / POST_HALF
      const oy = (v - top) / 0.0048
      const end = sqrt(ox * ox + oy * oy)
      put(smoothstep(1.1, 0.9, end), 0.95, 0.72, 0.46)
      put(smoothstep(0.5, 0.35, end), 0.8, 0.55, 0.36)
    }
    post(POST_A, 0.262)
    post(POST_B, 0.246)
    post(POST_C, 0.268)
    // The target on its stand: rings of rust red on pale straw, with two throwing knives and
    // an old star left in it.
    const legs = min(min(dseg(xl, v, TARGET_X - 0.032, POST_FOOT - 0.004, TARGET_X - 0.006, TARGET_Y), dseg(xl, v, TARGET_X + 0.032, POST_FOOT - 0.004, TARGET_X + 0.006, TARGET_Y)), dseg(xl, v, TARGET_X - 0.022, 0.14, TARGET_X + 0.022, 0.14))
    put(smoothstep(0.0042 + e, 0.0042 - e, legs), 0.3, 0.18, 0.15)
    const ax = xl - TARGET_X
    const ay = v - TARGET_Y
    const out = sqrt(ax * ax + ay * ay) / TARGET_R
    const straw = 0.06 * sin(out * 62 + sin(ax * 300) * 0.8)
    const rim = smoothstep(0.75, 1, out)
    put(smoothstep(1 + e / TARGET_R, 1 - e / TARGET_R, out), mix(0.86, 1, rim) + straw, mix(0.68, 0.86, rim) + straw, mix(0.4, 0.52, rim) + straw)
    const rings = max(smoothstep(0.04, 0.0, abs(out - 0.74) - 0.07), max(smoothstep(0.04, 0.0, abs(out - 0.4) - 0.06), smoothstep(0.17, 0.13, out)))
    put(rings, 0.74, 0.27, 0.18)
    // A knife: a steel blade sunk in the straw, a wrapped grip, and a ring at its end.
    const knife = (x0: number, y0: number, x1: number, y1: number) => {
      const mx = mix(x0, x1, 0.42)
      const my = mix(y0, y1, 0.42)
      put(smoothstep(0.0036 + e, 0.0036 - e, dseg(ax, ay, x0, y0, mx, my)), 0.86, 0.88, 0.94)
      put(smoothstep(0.0026 + e, 0.0026 - e, dseg(ax, ay, mx, my, mix(x0, x1, 0.86), mix(y0, y1, 0.86))), 0.24, 0.17, 0.2)
      const rx = ax - x1
      const ry = ay - y1
      put(smoothstep(0.0015 + e, 0.0015 - e, abs(sqrt(rx * rx + ry * ry) - 0.0048)), 0.7, 0.72, 0.8)
    }
    knife(-0.013, 0.008, -0.042, 0.036)
    knife(0.015, -0.011, 0.047, 0.011)
    const old = starEdge((ax - 0.005) * 0.866 + (ay - 0.019) * 0.5, -(ax - 0.005) * 0.5 + (ay - 0.019) * 0.866, 0.011)
    put(smoothstep(e, -e, old), 0.66, 0.69, 0.78)
  }

  // The ramen stall in the corner: a tiled awning on two posts, a cloth curtain in five
  // panels over a lit hatch, a counter with a steaming bowl and two stools, and a paper lantern.
  if (xr < 0.26 && v < 0.33 && v > 0.04) {
    put(box(xr, v, 0.02, 0.208, 0.05, 0.236, e), 0.34, 0.19, 0.15)
    const hatch = box(xr, v, 0.03, 0.198, 0.122, 0.23, e)
    const dusky = smoothstep(0.13, 0.23, v)
    put(hatch, mix(0.98, 0.62, dusky), mix(0.72, 0.36, dusky), mix(0.4, 0.2, dusky))
    put(hatch * max(box(xr, v, 0.03, 0.198, 0.169, 0.172, e), box(fract(xr / 0.021), v, 0.2, 0.66, 0.172, 0.184 + 0.012 * hash(floor(xr / 0.021), 2.2), 0.06)), 0.3, 0.15, 0.13)
    const hem = 0.184 + 0.0035 * sin(xr * 130)
    const cloth = box(xr, v, 0.03, 0.198, hem, 0.23, e) * (fract((xr - 0.03) / 0.0336) > 0.07 ? 1 : 0)
    const fall = smoothstep(hem, 0.23, v)
    put(cloth, mix(0.9, 1, fall), mix(0.8, 0.93, fall), mix(0.62, 0.78, fall))
    put(cloth * (v > hem + 0.007 && v < hem + 0.014 ? 1 : 0), 0.82, 0.3, 0.2)
    put(box(xr, v, 0.024, 0.204, 0.228, 0.233, e), 0.24, 0.13, 0.11)
    put(max(box(xr, v, 0.016, 0.026, 0.05, 0.236, e), box(xr, v, 0.202, 0.212, 0.05, 0.236, e)), 0.45, 0.26, 0.18)
    const pitch = (v - 0.234) / 0.046
    const eave = mix(0.238, 0.214, clamp(pitch, 0, 1))
    const awning = (pitch > 0 && pitch < 1 ? 1 : 0) * smoothstep(eave + e, eave - e, xr)
    const rib = fract(xr / 0.0125) < 0.16 || fract(pitch * 4) < 0.14 ? 0.74 : 1
    put(awning, mix(0.2, 0.34, pitch) * rib, mix(0.3, 0.47, pitch) * rib, mix(0.34, 0.47, pitch) * rib)
    put(box(xr, v, -0.1, 0.217, 0.278, 0.2835, e), 0.52, 0.66, 0.6)
    put(box(xr, v, -0.1, 0.241, 0.231, 0.2365, e), 0.16, 0.2, 0.24)
    put(max(box(xr, v, 0.04, 0.05, 0.28, 0.31, e), box(xr, v, 0.036, 0.054, 0.308, 0.313, e)), 0.22, 0.17, 0.2)
    // The counter and its front of upright boards.
    const gapped = fract(xr / 0.0168) < 0.1 ? 1 : 0
    put(box(xr, v, 0.012, 0.216, 0.05, 0.114, e), mix(0.5, 0.3, gapped), mix(0.3, 0.17, gapped), mix(0.2, 0.13, gapped))
    const top = smoothstep(0.116, 0.123, v)
    put(box(xr, v, 0.008, 0.22, 0.112, 0.123, e), mix(0.7, 0.98, top), mix(0.44, 0.72, top), mix(0.28, 0.44, top))
    // The bowl: white with a red band, noodles to the brim, and a pair of chopsticks across it.
    const wx = (xr - BOWL_X) / 0.022
    const wy = v - BOWL_Y
    const bowl = (v < BOWL_Y && v > 0.123 ? 1 : 0) * smoothstep(1.06, 0.94, sqrt(wx * wx + (wy / 0.021) * (wy / 0.021)))
    const curve = smoothstep(-0.6, 0.8, wx)
    put(max(bowl, box(xr, v, BOWL_X - 0.008, BOWL_X + 0.008, 0.1215, 0.126, e)), mix(0.8, 1, curve), mix(0.72, 0.96, curve), mix(0.7, 0.9, curve))
    put(bowl * (wy > -0.0085 && wy < -0.004 ? 1 : 0), 0.82, 0.24, 0.18)
    put(smoothstep(1.1, 0.9, sqrt(wx * wx + (wy / 0.0042) * (wy / 0.0042))), 0.97, 0.84, 0.52)
    put(smoothstep(0.5, 0.36, sqrt((wx - 0.35) * (wx - 0.35) + (wy / 0.003) * (wy / 0.003))), 1, 0.97, 0.9)
    put(smoothstep(0.0014 + e, 0.0014 - e, min(dseg(xr, v, BOWL_X + 0.028, BOWL_Y + 0.002, BOWL_X - 0.02, BOWL_Y + 0.008), dseg(xr, v, BOWL_X + 0.029, BOWL_Y + 0.0055, BOWL_X - 0.017, BOWL_Y + 0.0125))), 0.3, 0.16, 0.12)
    // Two stools.
    const seat = (x: number) => max(box(xr, v, x - 0.017, x + 0.017, 0.08, 0.088, e), max(box(xr, v, x - 0.013, x - 0.009, 0.05, 0.08, e), box(xr, v, x + 0.009, x + 0.013, 0.05, 0.08, e)))
    put(max(seat(0.062), seat(0.148)), 0.62, 0.38, 0.24)
    // The lantern: red paper on ribs, dark caps, a cord from the eave, and a tassel.
    put(box(xr, v, LANTERN_X - 0.001, LANTERN_X + 0.001, LANTERN_Y - 0.05, 0.234, e), 0.2, 0.12, 0.12)
    const px = (xr - LANTERN_X) / 0.0165
    const py = (v - LANTERN_Y) / 0.0245
    const bulge = sqrt(px * px + py * py)
    const fold = fract((v - LANTERN_Y) / 0.0062) < 0.2 ? 0.8 : 1
    put(smoothstep(1.05, 0.95, bulge), mix(1, 0.9, bulge) * fold, mix(0.62, 0.26, bulge) * fold, mix(0.3, 0.14, bulge) * fold)
    put(max(box(xr, v, LANTERN_X - 0.0085, LANTERN_X + 0.0085, LANTERN_Y + 0.022, LANTERN_Y + 0.0275, e), box(xr, v, LANTERN_X - 0.0085, LANTERN_X + 0.0085, LANTERN_Y - 0.0275, LANTERN_Y - 0.022, e)), 0.16, 0.1, 0.11)
    put(box(xr, v, LANTERN_X - 0.0022, LANTERN_X + 0.0022, LANTERN_Y - 0.05, LANTERN_Y - 0.03, e), 0.86, 0.3, 0.2)
  }

  // The two tall trees that frame the training ground: one at the sidebar's edge with its roots
  // spread, one at the chat's edge, and their leaves meeting overhead. The sun lights the sides
  // of the trunks that face it and the undersides of the leaves.
  if (xl > -0.09 && xl < 0.33) {
    const flare = 0.03 * smoothstep(0.17, 0.06, v) * smoothstep(0.17, 0.06, v)
    const offA = xl + 0.014 + 0.004 * sin(v * 9)
    const trunkA = smoothstep(0.025 + flare + e, 0.025 + flare - e, abs(offA)) * (v > 0.055 ? 1 : 0)
    const rimA = smoothstep(0.008 + flare, 0.024 + flare, offA)
    const barkA = 0.03 * sin(xl * 700 + sin(v * 30) * 3)
    put(trunkA, mix(0.17, 0.92, rimA) + barkA, mix(0.11, 0.58, rimA) + barkA, mix(0.12, 0.32, rimA))
    const offB = xl - 0.292 - 0.006 * sin(v * 7 + 1)
    const trunkB = smoothstep(0.016 + e, 0.016 - e, abs(offB)) * (v > 0.07 ? 1 : 0)
    const rimB = smoothstep(-0.005, -0.015, offB)
    put(trunkB, mix(0.15, 0.8, rimB), mix(0.1, 0.48, rimB), mix(0.11, 0.28, rimB))
  }
  if (xl < 0.62 && v > 0.52) {
    // The leaves overhead: a ragged lower edge with two boughs hanging low, light green where
    // the sun comes through and dark deeper in.
    const bough = 0.05 * exp(-((xl - 0.052) * (xl - 0.052)) / 0.0009) + 0.04 * exp(-((xl - 0.195) * (xl - 0.195)) / 0.0006)
    const hang = 0.775 + 0.04 * sin(xl * 19 + 0.6) + 0.018 * sin(xl * 47 + 2) + 0.014 * abs(sin(xl * 71 + 1)) + 0.008 * abs(sin(xl * 133)) - bough - 0.13 * smoothstep(0.2, 0.33, xl) * smoothstep(0.47, 0.33, xl) + 0.3 * smoothstep(0.4, 0.56, xl)
    const depth = clamp((v - hang) / 0.12, 0, 1)
    const clump = sin(xl * 150 + 3 * sin(v * 31 + xl * 40)) * sin(v * 140 + 2 * sin(xl * 53))
    const lightA = 0.8 * smoothstep(0.2, 0.0, depth)
    const lightB = smoothstep(1, 0.25, depth)
    put(smoothstep(hang - e, hang + e, v), mix(mix(0.06, 0.2, lightB), 0.56, lightA) + 0.05 * clump * lightB, mix(mix(0.14, 0.36, lightB), 0.64, lightA) + 0.07 * clump * lightB, mix(mix(0.11, 0.17, lightB), 0.24, lightA) + 0.02 * clump)
  }

  // Grass along the foot of the window, dark against the lane.
  const blades = 0.02 + 0.016 * abs(sin(xa * 83 + sin(xa * 17) * 2)) + 0.008 * sin(xa * 7)
  put(smoothstep(blades + e, blades - e, v), 0.08, 0.15, 0.1)
  return vec4(r, g, b, own)
})

// The last four throws, newest first. Each: where the press landed (x and y, as parts of the
// window), when (z), and a 1 once the buffer is set (w).
const throws: Buffer = buffer({ size: [4, 1], float: 32, filter: 'nearest' }, (p): vec4 => {
  const wide = size.x / size.y
  const newest = throws.at(vec2(0, 0))
  const before = throws.at(vec2(max(p.cell.x - 1, 0), 0))
  const mine = throws.at(vec2(p.cell.x, 0))
  const isNew = first || newest.w < 0.5
  let pressed = 0
  let atX = 0.5
  let atY = 0.5
  for (const finger of pointers) {
    const isPress = finger.down > 0.5 && finger.age < 0.1
    pressed = max(pressed, isPress ? 1 : 0)
    atX = isPress ? finger.at.x / size.x : atX
    atY = isPress ? finger.at.y / size.y : atY
  }
  // The village's own throws: one that lands over the stall, then one at the posts.
  const beat = mod(time, STORY)
  const isQuiet = time - newest.z > 1
  const isA = isQuiet && beat >= CUE_A && beat - dt < CUE_A
  const isB = isQuiet && beat >= CUE_B && beat - dt < CUE_B
  const isPress = pressed > 0.5 && time - newest.z > 0.4
  const isThrow = isPress || isA || isB
  const toX = isPress ? atX : isA ? 1 - 0.125 / wide : 0.165 + 0.084 / wide
  const toY = isPress ? atY : isA ? 0.5 : 0.33
  const isHead = p.cell.x < 0.5
  // On a throw every place takes the one before it, and the first takes the new one.
  const x = isNew ? 0.5 : isThrow ? (isHead ? toX : before.x) : mine.x
  const y = isNew ? 0.5 : isThrow ? (isHead ? toY : before.y) : mine.y
  const at = isNew ? -99 : isThrow ? (isHead ? time : before.z) : mine.z
  return vec4(x, y, at, 1)
})

// What the picture needs each frame, worked out once so that no spot has to. Texels 0 to 3, a
// star each: where it is (x from the sidebar's edge and y from the foot of the window, in window
// heights), how far it has turned (z), and how much of it is left (w); the texel above each
// holds the cosine and sine of that turn (x, y). Texel 4, the smoke: where
// the newest press landed (x and y, as parts of the window) and how long ago (z). Texel 5, the
// dust where the newest star struck: where (x, y, as the stars) and how long ago (z). Texel 6,
// the pointer: where it is, eased (x and y, as parts of the window), how strong it is (z), and
// a 1 once it is set (w). Texel 7, the log: how high it is (x), the cosine and sine of its lean
// (y, z), and how much of it is left (w).
const cues: Buffer = buffer({ size: [8, 2], float: 32, filter: 'nearest' }, (p): vec4 => {
  const wide = size.x / size.y
  const which = min(p.cell.x, 3)
  const mine = throws.at(vec2(which, 0))
  const newest = throws.at(vec2(0, 0))
  const was = cues.at(vec2(6, 0))
  // Where a throw's star ends up: in the post or the target nearest the press, a little off
  // its middle so that two never sit on one spot. x, y: the place. z: when it was thrown.
  const aim = (t: vec4) => {
    const tx = (t.x - 0.165) * wide
    const dA = (tx - POST_A) * (tx - POST_A) + (t.y - 0.19) * (t.y - 0.19)
    const dB = (tx - POST_B) * (tx - POST_B) + (t.y - 0.18) * (t.y - 0.18)
    const dC = (tx - POST_C) * (tx - POST_C) + (t.y - 0.19) * (t.y - 0.19)
    const dT = (tx - TARGET_X) * (tx - TARGET_X) + (t.y - TARGET_Y) * (t.y - TARGET_Y)
    const best = min(min(dA, dB), min(dC, dT))
    const isT = dT <= best
    const sx = isT ? TARGET_X : dC <= best ? POST_C : dB <= best ? POST_B : POST_A
    const sy = isT ? TARGET_Y : dC <= best ? 0.19 : dB <= best ? 0.18 : 0.19
    const jx = (hash(t.z, 1.7) - 0.5) * (isT ? 0.04 : 0.008)
    const jy = (hash(t.z, 4.2) - 0.5) * (isT ? 0.04 : 0.1)
    return vec2(sx + jx, sy + jy)
  }
  // A star: in from beyond the window's left edge on a low arc, spinning, then stuck with a
  // shiver that dies away.
  const end = aim(mine)
  const age = time - mine.z
  const s = clamp(age / FLIGHT, 0, 1)
  const fromX = -0.165 * wide - 0.05
  const starX = mix(fromX, end.x, s)
  const starY = mix(end.y + 0.13, end.y, s) + 0.14 * s * (1 - s)
  const stuck = max(age - FLIGHT, 0)
  const turn = min(age, FLIGHT) * 36 + hash(mine.z, 7.7) * 1.5 + 0.2 * sin(stuck * 46) * exp(-stuck * 9)
  const left = (age > 0 ? 1 : 0) * (1 - smoothstep(STAY, STAY + FADE, age))
  // The newest throw: its smoke, the dust where its star struck, and its log.
  const struck = aim(newest)
  const since = time - newest.z
  const fell = max(since - 0.3, 0)
  const rest = min(newest.y, REST)
  const drop = newest.y - 0.5 * FALL * fell * fell
  const landed = max(fell - sqrt((2 * max(newest.y - rest, 0)) / FALL), 0)
  const logY = max(drop, rest) + (drop < rest ? 0.014 * abs(sin(landed * 13)) * exp(-landed * 5) : 0)
  const lean = 0.5 * sin(fell * 7.5) * exp(-fell * 1.5) * (drop < rest ? exp(-landed * 8) : 1)
  const logLeft = smoothstep(0.2, 0.32, since) * (1 - smoothstep(4.6, 5.6, since))
  // The pointer: the newest one there is, followed a little behind.
  let atX = was.x
  let atY = was.y
  let power = 0
  for (const finger of pointers) {
    const here = clamp(finger.age / 0.3, 0, 1) * (1 - clamp(finger.gone / 0.8, 0, 1))
    atX = here > power ? finger.at.x / size.x : atX
    atY = here > power ? finger.at.y / size.y : atY
    power = max(power, here)
  }
  const isFresh = first || was.w < 0.5
  const ease = 1 - exp(-dt * 7)
  const hoverX = isFresh ? 0.5 : was.x + (atX - was.x) * ease
  const hoverY = isFresh ? 0.5 : was.y + (atY - was.y) * ease
  const hoverP = isFresh ? 0 : was.z + (power - was.z) * (1 - exp(-dt * 4))
  const c = p.cell.x
  const isTurn = p.cell.y > 0.5
  return vec4(
    isTurn ? cos(turn) : c < 3.5 ? starX : c < 4.5 ? newest.x : c < 5.5 ? struck.x : c < 6.5 ? hoverX : logY,
    isTurn ? sin(turn) : c < 3.5 ? starY : c < 4.5 ? newest.y : c < 5.5 ? struck.y : c < 6.5 ? hoverY : cos(lean),
    isTurn ? 0 : c < 3.5 ? turn : c < 4.5 ? since : c < 5.5 ? since - FLIGHT : c < 6.5 ? hoverP : sin(lean),
    isTurn ? 1 : c < 3.5 ? left : c < 6.5 ? 1 : logLeft,
  )
})

const dusk = picture(p => {
  const wide = size.x / size.y
  const u = p.point.x / size.x
  const v = p.point.y / size.y
  const e = 0.45 / size.y
  const xa = u * wide
  const xl = (u - 0.165) * wide
  const xr = (1 - u) * wide
  const here = land.sample(vec2(u, v))
  const sky = clamp(-here.w, 0, 1)
  const pane = clamp(here.w, 0, 1)
  let r = here.x
  let g = here.y
  let b = here.z
  // Paint: a new color over what is there, where `m` is 1. Shine: light added to it.
  const paint = (m: number, cr: number, cg: number, cb: number) => {
    r = mix(r, cr, m)
    g = mix(g, cg, m)
    b = mix(b, cb, m)
  }
  const shine = (m: number, cr: number, cg: number, cb: number) => {
    r = lit(r, cr * m)
    g = lit(g, cg * m)
    b = lit(b, cb * m)
  }

  // The windows come on one by one as the evening goes, and now and then one goes dark again.
  if (v > 0.15 && v < 0.54) {
    paint((pane > 0.05 ? 1 : 0) * smoothstep(0.2, -0.2, sin(time * 0.09 + pane * 41)), 0.42, 0.3, 0.38)
  }
  // Thin cloud drifts across the sky.
  if (v > 0.5) {
    const drift = smoothstep(0.5, 1, sin((xa - time * 0.007) * 4.3 + v * 3.1) * sin(v * 43 + xa * 1.1 + 2))
    paint(0.3 * sky * drift * smoothstep(0.52, 0.62, v) * smoothstep(0.98, 0.84, v), 1, 0.74, 0.62)
  }

  // The stall: the lantern's light breathes, and steam curls up from the bowl.
  if (xr < 0.32 && v < 0.4) {
    const flick = 0.84 + 0.16 * sin(time * 1.9 + sin(time * 0.7) * 2)
    const fx = xr - LANTERN_X
    const fy = v - LANTERN_Y
    const far = fx * fx + fy * fy
    shine((0.5 * exp(-far / 0.0026) + 0.2 * exp(-far / 0.022)) * flick, 1, 0.55, 0.22)
    const rise = (v - BOWL_Y - 0.004) / 0.09
    const curl = 0.009 * sin(v * 88 - time * 2.3) * rise + 0.005 * sin(v * 39 - time * 1.4 + 2)
    const thin = 0.00003 + 0.0005 * rise * rise
    const steam = (rise > 0 && rise < 1 ? 1 : 0) * smoothstep(0, 0.12, rise) * (1 - rise) * (exp(-((xr - BOWL_X - curl) * (xr - BOWL_X - curl)) / thin) + 0.7 * exp(-((xr - BOWL_X + 0.009 + curl) * (xr - BOWL_X + 0.009 + curl)) / thin))
    shine(0.42 * steam, 1, 0.97, 0.93)
  }

  // The stars. Up to four at a time, in flight or stuck in the wood, and a kick of dust where
  // the newest one struck. They only ever cross the left of the window.
  if (xl < 0.27 && v > 0.08 && v < 0.5) {
    for (let i = 0; i < 4; i++) {
      const star = cues.at(vec2(i, 0))
      const turn = cues.at(vec2(i, 1))
      const dx = xl - star.x
      const dy = v - star.y
      const tx = dx * turn.x + dy * turn.y
      const ty = -dx * turn.y + dy * turn.x
      const edge = starEdge(tx, ty, STAR)
      const steel = smoothstep(e, -e, edge) * smoothstep(STAR * 0.13, STAR * 0.13 + 2 * e, sqrt(dx * dx + dy * dy)) * star.w
      const bevel = smoothstep(-0.0036, -0.0008, edge)
      const glint = 0.45 * smoothstep(0.004, 0.0, min(abs(tx), abs(ty))) * (1 - bevel)
      paint(steel, mix(0.9, 0.3, bevel) + glint, mix(0.91, 0.3, bevel) + 0.6 * glint, mix(0.97, 0.4, bevel))
    }
    const dust = cues.at(vec2(5, 0))
    const ux = xl - dust.x
    const uy = v - dust.y
    const off = sqrt(ux * ux + uy * uy)
    const kick = (dust.z > 0 && dust.z < 0.5 ? 1 : 0) * (1 - dust.z / 0.5)
    paint(kick * (0.75 * exp(-((off - dust.z * 0.1) * (off - dust.z * 0.1)) / 0.00012) + 0.8 * exp(-(off * off) / (0.0002 + dust.z * 0.003)) * (1 - dust.z / 0.5)), 0.95, 0.82, 0.62)
  }

  // The leaves on the wind. The pointer turns the air round itself, so the leaves that pass it
  // bend round it, and a ring of them circles it for as long as it stays.
  const hover = cues.at(vec2(6, 0))
  const hx = (u - hover.x) * wide
  const hy = v - hover.y
  const gap = sqrt(hx * hx + hy * hy) + 0.0001
  const near = hover.z * exp(-(gap * gap) / 0.011)
  const qx = xa + ((hy / gap) * 0.04 + (hx / gap) * 0.012) * near
  const qy = v + ((-hx / gap) * 0.04 + (hy / gap) * 0.012) * near
  // One leaf, drawn where `along` and `across` (each -1 to 1 over the leaf) say: pointed at
  // both ends, with a rib down the middle, in a green that `tint` picks.
  const leaf = (along: number, across: number, tint: number, soft: number, much: number) => {
    const half = 1 - along * along
    const blade = smoothstep(half + soft, half - soft, abs(across)) * (abs(along) < 1 ? 1 : 0) * much
    const rib = 1 - 0.3 * smoothstep(0.16, 0.06, abs(across))
    paint(blade, (0.3 + 0.5 * tint) * rib, (0.55 + 0.25 * tint) * rib, (0.18 + 0.1 * tint) * rib)
  }
  // A sheet of leaves at one distance: how big a leaf's square is, how long a leaf is, how fast
  // the wind carries the sheet, how fast it sinks, and how many of the squares hold a leaf. Each
  // leaf goes round a small loop in its square, turning twice as it goes, so its path is a
  // loose spiral down the wind.
  const sheet = (cell: number, long: number, wind: number, sink: number, some: number, seed: number) => {
    const gx = (qx - time * wind) / cell + seed * 3.7
    const col = floor(gx)
    const gy = (qy + time * sink) / cell + fract(col * 0.618 + seed * 0.37) * 7
    const own = hash(col + seed * 17, floor(gy))
    const loop = time * (0.5 + 0.5 * own) + own * 40
    const c = cos(loop)
    const s = sin(loop)
    const dx = (fract(gx) - 0.5) * cell - 0.23 * cell * c
    const dy = (fract(gy) - 0.5) * cell - 0.19 * cell * s
    const c2 = c * c - s * s
    const s2 = 2 * c * s
    leaf((dx * c2 + dy * s2) / long, (-dx * s2 + dy * c2) / (long * 0.44 * (0.3 + 0.7 * abs(c))), fract(own * 13.7), (2.2 * e) / long, own < some ? LEAVES : 0)
  }
  sheet(0.118, 0.0118, 0.058, 0.014, 0.33, 1)
  sheet(0.205, 0.0205, 0.108, 0.028, 0.42, 2)
  // The leaves that circle the pointer: three rings of them, each ring turning at its own pace.
  const ring = floor(gap / 0.024)
  const count = 2 + ring
  const slot = (atan(hy, hx) / 6.2832 + 0.5) * count - time * (0.55 - 0.08 * ring) + ring * 0.37
  const who = mod(floor(slot), count) + ring * 7
  const arc = ((fract(slot) - 0.5) * 6.2832 * gap) / count
  const stray = gap - (ring + 0.5 + 0.3 * (fract(who * 0.77) - 0.5)) * 0.024
  leaf(arc / 0.0125, stray / (0.0026 + 0.0034 * fract(who * 0.29)), fract(who * 0.37), 0.2, ring > 0.5 && ring < 3.5 && fract(who * 0.618) < 0.7 ? hover.z * LEAVES : 0)

  // The newest press: a puff of white smoke that spreads, thins, and clears, and the log it
  // leaves behind, which drops, bounces once, and lies there a while.
  const puff = cues.at(vec2(4, 0))
  const sx = (u - puff.x) * wide
  const sy = v - puff.y
  const wood = cues.at(vec2(7, 0))
  const lx = sx * wood.y + (v - wood.x) * wood.z
  const ly = -sx * wood.z + (v - wood.x) * wood.y
  const bark = smoothstep(e, -e, pill(lx, ly - 0.029, 0.0175, 0.029, 0.005))
  const streak = fract(lx / 0.0058) < 0.24 ? 0.74 : 1
  const round = smoothstep(0.012, -0.016, lx) * streak
  const endX = lx / 0.0175
  const endY = (ly - 0.058) / 0.0062
  const sawn = sqrt(endX * endX + endY * endY)
  const face = smoothstep(1.08, 0.92, sawn)
  const grain = 1 - 0.22 * smoothstep(0.1, 0.0, abs(sawn - 0.55))
  paint(max(bark, face) * wood.w, mix(mix(0.36, 0.72, round), 0.95 * grain, face), mix(mix(0.23, 0.47, round), 0.78 * grain, face), mix(mix(0.17, 0.3, round), 0.52 * grain, face))
  // The smoke: three billows that spread out from the place and one in the middle, rising a little.
  const spread = 0.02 + 0.075 * (1 - exp(-puff.z * 3.2))
  const lift = sy - 0.02 - 0.035 * puff.z
  const billow = (ox: number, oy: number) => exp(-((sx - spread * ox) * (sx - spread * ox) + (lift - spread * oy) * (lift - spread * oy)) / (0.0007 + 0.0022 * puff.z))
  const smoke = billow(0.95, 0.35) + billow(-0.9, 0.1) + billow(0.05, 0.9)
  const core = exp(-(sx * sx + lift * lift) / (0.0012 + 0.003 * puff.z))
  const thick = clamp((smoke + core) * 0.9, 0, 1) * smoothstep(0, 0.05, puff.z) * (1 - smoothstep(0.45, 1.4, puff.z))
  const white = clamp(smoke * 0.6, 0, 1)
  paint(thick, mix(0.82, 1, white), mix(0.8, 0.98, white), mix(0.86, 0.97, white))

  // Calm behind the chat and under the sidebar, and a little dark in the corners.
  const quiet = smoothstep(0.26, 0.41, u) * smoothstep(0.875, 0.8, u)
  const calm = 1 - (1 - (1 - 0.8 * quiet) * (1 - 0.5 * smoothstep(0.2, 0.14, u)))
  const ex = u - 0.5
  const ey = v - 0.5
  const frame = calm * (1 - 0.3 * (ex * ex + ey * ey))
  return vec4(clamp(r * frame, 0, 1), clamp(g * frame, 0, 1), clamp((b + 0.03 * quiet) * frame, 0, 1), 1)
})

export default shader({ fps: 30, passes: [land, throws, cues, dusk] })
