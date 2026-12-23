import {
  abs, atan, buffer, clamp, composer, dot, dt, exp, floor, fract, length, max, min, mix, mod,
  picture, pointers, scene, shader, sin, size, smoothstep, step, time, vec2, vec3, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// How far the pointer has pushed the snow: xy the push in points, zw its speed.
// A damped spring brings each flake back to its own path.
const wind: Buffer = buffer({ scale: 0.1, float: 16 }, p => {
  const s = wind.sample(p.uv)
  const h = min(dt, 0.04)
  let push = vec2(s.xy)
  let speed = vec2(s.zw)
  for (const m of pointers) {
    const away = vec2(p.point - m.at)
    const d = length(away)
    const here = 1 - step(0.001, m.gone)
    const out = vec2(away / max(d, 1))
    // A sweep drags snow along and parts it around the pointer.
    const moved = vec2(m.at - m.was)
    const near = exp((-d * d) / 9000) * here * step(0.001, m.age)
    speed = vec2(speed + moved * near * 3 + out * min(length(moved), 40) * near * 2)
    // A press blows it outward once.
    const press = m.down * (1 - step(0.001, m.age))
    speed = vec2(speed + out * press * exp((-d * d) / 40000) * 800)
  }
  speed = vec2(speed + (push * -4 - speed * 4) * h)
  push = vec2(push + speed * h)
  return vec4(clamp(push, -180, 180), clamp(speed, -1500, 1500))
})

// The most that lies on the message box, in points. The ground's fills the window.
const BOX = 46

// Lying snow across the window, each 0 to 1 of its most: x on the message box,
// y on the ground. It builds up, slumps smooth, and the pointer digs it out.
const pile: Buffer = buffer({ size: [256, 1], float: 32 }, p => {
  const s = vec2(pile.sample(p.uv).xy)
  const l = vec2(pile.at(vec2(p.cell.x - 1, 0)).xy)
  const r = vec2(pile.at(vec2(p.cell.x + 1, 0)).xy)
  const h = min(dt, 0.04)
  let deep = vec2(s + ((l + r) * 0.5 - s) * h * 3)
  // The ground takes about five minutes to fill the window.
  deep = vec2(deep + h * vec2((1 - deep.x) / 35, 1 / 300))
  const top = composer.w * size.y
  for (const m of pointers) {
    const here = 1 - step(0.001, m.gone)
    const reach = 34 + 40 * m.down
    const dig = (1 - smoothstep(reach * 0.4, reach, abs(p.uv.x * size.x - m.at.x))) * here
    // Dig down to just under the pointer, and only where it touches the snow.
    const box = clamp((m.at.y - 14 - top) / BOX, 0, 1)
    const ground = clamp((m.at.y - 20) / (size.y + 40), 0, 1)
    const onBox = step(top - 14, m.at.y)
    deep = vec2(mix(deep.x, min(deep.x, box), dig * onBox), mix(deep.y, min(deep.y, ground), dig))
  }
  return vec4(clamp(deep, 0, 1), 0, 1)
})

const hash = (x: number, y: number, k: number) =>
  fract(sin(dot(vec2(x, y), vec2(127.1, 311.7)) + k * 74.7) * 43758.5453)

const flakes = (at: vec2, cell: number, r: number, fall: number, k: number, star: boolean) => {
  const x = at.x + sin(time * 0.35 + k * 2) * 24 + k * 37
  const y = at.y + mod(time * fall, cell * 512)
  const cx = floor(x / cell)
  const cy = floor(y / cell)
  const row = mod(cy, 512)
  const a = hash(cx, row, k)
  const b = hash(cx, row, k + 1)
  const c = hash(cx, row, k + 2)
  const room = cell - 2 * r - 4
  const q = vec2(x - cx * cell - r - 2 - a * room, y - cy * cell - r - 2 - b * room)
  const d = length(q)
  const there = step(c, 0.85)
  if (star) {
    const turned = atan(q.y, q.x) + time * (a - 0.5) * 0.8
    const arm = abs(sin(turned * 3)) * d * 0.34
    const tip = 1 - smoothstep(r - 1.5, r, d)
    return (1 - smoothstep(0.5, 1.4, arm)) * tip * there
  }
  const own = r * (0.65 + 0.35 * c)
  return (1 - smoothstep(own * 0.45, own + 0.6, d)) * there
}

// A plain little tree standing at `foot`, `tall` points high: rgb, and how much it covers.
const tree = (at: vec2, foot: vec2, tall: number, day: number) => {
  const x = (at.x - foot.x) / tall
  const y = (at.y - foot.y) / tall
  const e = 0.7 / tall
  const trunk = (1 - smoothstep(0.03 - e, 0.03 + e, abs(x))) * step(0, y) * step(y, 0.16)
  const t = clamp((y - 0.14) / 0.78, 0, 0.999) * 3
  const tier = floor(t)
  const f = fract(t)
  const wide = 0.27 * (1 - tier * 0.24)
  const side = wide * (1 - f * (0.6 + 0.2 * tier))
  const boughs = smoothstep(-e, e, side - abs(x)) * step(0.14, y) * step(y, 0.92)
  const green = vec3(mix(vec3(0.16, 0.4, 0.32), vec3(0.2, 0.47, 0.36), day) * (0.88 + 0.12 * f))
  const sy = y - 0.945
  const ray = abs(fract((atan(x, sy) / 6.28318) * 5 + 0.5) - 0.5) * 2
  const edge = mix(0.062, 0.027, ray)
  const star = 1 - smoothstep(edge - e, edge + e, length(vec2(x, sy)))
  // A gold garland across each tier, with colored balls that glow slowly under it.
  const rope = f - 0.42 - x * x * 5
  const gold = (1 - smoothstep(0.02, 0.05, abs(rope))) * boughs
  const slot = floor(x / 0.085 + 0.5)
  const d = length(vec2(x - slot * 0.085, (f - 0.2) * 0.26 - slot * slot * 0.004))
  const fits = step(abs(slot) * 0.085 + 0.03, wide * 0.92) * boughs
  const pick = fract(slot * 0.37 + tier * 0.29 + 0.1)
  let ball = vec3(0.93, 0.25, 0.27)
  if (pick > 0.33) ball = vec3(1, 0.8, 0.32)
  if (pick > 0.66) ball = vec3(0.42, 0.72, 1)
  const glow = 0.82 + 0.18 * sin(time * 1.2 + pick * 30)
  const lit = max(1 - smoothstep(0.02 - e, 0.02 + e, d), exp((-d * d) / 0.0008) * 0.35)
  let color = vec3(mix(vec3(0.42, 0.3, 0.22), green, boughs))
  color = vec3(mix(color, vec3(0.93, 0.76, 0.38), gold * 0.8))
  color = vec3(mix(color, ball * glow, lit * fits))
  color = vec3(mix(color, vec3(1, 0.8, 0.35), star))
  return vec4(color, max(max(trunk, boughs), star))
}

const disc = (x: number, y: number, r: number) => 1 - smoothstep(r - 0.7, r + 0.7, length(vec2(x, y)))
const slab = (x: number, y: number, w: number, h: number) =>
  (1 - smoothstep(w - 0.6, w + 0.6, abs(x))) * (1 - smoothstep(h - 0.6, h + 0.6, abs(y)))

// A snowman about 84 points high, in points from his foot.
const snowman = (at: vec2, foot: vec2, day: number) => {
  const x = at.x - foot.x
  const y = at.y - foot.y
  const ink = vec3(0.16, 0.19, 0.26)
  const body = max(disc(x, y - 21, 23), disc(x, y - 54, 15))
  const round = smoothstep(-26, 22, x + (y - 36) * 0.3)
  const white = vec3(mix(vec3(0.7, 0.77, 0.88), vec3(0.97, 0.98, 1), round) * mix(0.88, 1, day))
  let color = vec3(white)
  const dots = max(max(disc(x + 5, y - 57, 1.7), disc(x - 5, y - 57, 1.7)), max(disc(x, y - 28, 1.9), disc(x, y - 19, 1.9)))
  color = vec3(mix(color, ink, dots))
  const nose = smoothstep(-0.6, 0.6, 2.6 - x * 0.2 - abs(y - 52)) * step(0, x) * step(x, 12)
  color = vec3(mix(color, vec3(0.95, 0.52, 0.2), nose))
  const scarf = max(slab(x, y - 41, 13, 2.8), slab(x - 8, y - 34, 2.8, 8))
  color = vec3(mix(color, vec3(0.82, 0.25, 0.27), scarf))
  const hat = max(slab(x, y - 67, 14, 1.6), slab(x, y - 75, 9, 8))
  color = vec3(mix(color, mix(vec3(0.4, 0.46, 0.58), ink, day), hat))
  return vec4(color, max(max(body, scarf), hat))
}

// How high the ground snow stands at `x` points across: rolling, up to over the window's top.
const heapAt = (x: number) => {
  const deep = pile.sample(vec2(x / size.x, 0.5)).y
  const roll = 10 * sin(x * 0.011) + 6 * sin(x * 0.031 + 1)
  return deep * (size.y + 40) + roll * min(deep * 12, 1)
}

const snow = picture(p => {
  // The Svg keeps its middle clear, so this is the sky of the mode showing.
  const sky = vec3(scene.sample(vec2(0.5, 0.5)).rgb)
  const day = step(0.4, sky.g)
  const push = vec2(wind.sample(p.uv).xy)

  let light = 0
  light = max(light, flakes(vec2(p.point - push * 0.35), 36, 1.3, 28, 1, false) * 0.55)
  light = max(light, flakes(vec2(p.point - push * 0.5), 46, 1.9, 40, 5, false) * 0.65)
  light = max(light, flakes(vec2(p.point - push * 0.7), 62, 2.7, 56, 9, false) * 0.75)
  light = max(light, flakes(vec2(p.point - push * 0.85), 88, 3.8, 76, 13, false) * 0.85)
  light = max(light, flakes(vec2(p.point - push), 130, 5.5, 100, 17, false) * 0.9)
  light = max(light, flakes(vec2(p.point - push), 150, 11, 62, 21, true))

  const left = composer.x * size.x
  const right = composer.z * size.x
  const top = composer.w * size.y
  const deep = vec2(pile.sample(vec2(p.uv.x, 0.5)).xy)
  const wave = 0.8 + 0.12 * sin(p.point.x * 0.013) + 0.08 * sin(p.point.x * 0.037 + 1)
  const ends = smoothstep(left, left + 40, p.point.x) * (1 - smoothstep(right - 40, right, p.point.x))
  const boxTop = deep.x * BOX * wave * ends
  const groundTop = heapAt(p.point.x)
  const up = p.point.y - top
  const onBox = (1 - smoothstep(boxTop - 1.5, boxTop + 0.5, up)) * step(-12, up) * step(0.5, boxTop)
  const onGround = (1 - smoothstep(groundTop - 1.5, groundTop + 0.5, p.point.y)) * step(0.5, groundTop)
  const lying = max(onBox, onGround)
  // Bright along the crest, a little bluer below; darker at night, under white words.
  const under = max(groundTop - p.point.y, (boxTop - up) * onBox)
  const crest = exp(-max(under, 0) / 9)
  const heap = mix(
    vec3(mix(vec3(0.2, 0.26, 0.38), vec3(0.62, 0.7, 0.84), crest)),
    vec3(mix(vec3(0.9, 0.94, 0.985), vec3(1, 1, 1), crest)),
    day,
  )

  // A tree on each side of the conversation and a snowman by the right one, all
  // riding on the ground snow, so they rise with it and sink where it is dug.
  const wideBox = step(1, composer.z * size.x)
  const leftFoot = clamp(composer.x * size.x - 60, 45, size.x)
  const rightFoot = mix(size.x - 115, min(composer.z * size.x + 50, size.x - 115), wideBox)
  const manFoot = rightFoot + 68
  const roof = size.y - 170
  const one = tree(p.point, vec2(leftFoot, min(heapAt(leftFoot), roof) - 6), 140, day)
  const two = tree(p.point, vec2(rightFoot, min(heapAt(rightFoot), roof) - 6), 110, day)
  const man = snowman(p.point, vec2(manFoot, min(heapAt(manFoot), roof) - 6), day)
  let back = vec3(mix(sky, one.rgb, one.a))
  back = vec3(mix(back, two.rgb, two.a))
  back = vec3(mix(back, man.rgb, man.a))
  // Dimmer at night, so white words still read over it.
  const air = vec3(mix(back, vec3(0.97, 0.985, 1), light * mix(0.6, 1, day)))
  return vec4(mix(air, heap, lying), 1)
})

export default shader({ fps: 60, passes: [wind, pile, snow] })
