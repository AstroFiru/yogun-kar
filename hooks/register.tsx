import type { Register, ThemeSetArgs } from 'claude-code'

const W = 1600
const H = 1000

// Fixed seed: the same snowfall on every load.
let seed = 20261223
const rnd = () => {
  seed = (seed * 48271) % 2147483647
  return seed / 2147483647
}

// Each flake is drawn twice, one screen apart, so the fall loops with no seam.
const dots = (count: number) => {
  let d = ''
  for (let i = 0; i < count; i++) {
    const x = Math.round(rnd() * (W + 160) - 80)
    const y = Math.round(rnd() * H)
    d += `M${x} ${y}h.1M${x} ${y - H}h.1`
  }
  return d
}

const crystals = (count: number) => {
  let d = ''
  for (let i = 0; i < count; i++) {
    const x = Math.round(rnd() * W)
    const y = Math.round(rnd() * H)
    const r = 9 + Math.round(rnd() * 7)
    const a = Math.round(r * 0.5)
    const b = Math.round(r * 0.87)
    for (const top of [y, y - H]) {
      d += `M${x} ${top - r}v${2 * r}M${x - b} ${top - a}l${2 * b} ${2 * a}M${x - b} ${top + a}l${2 * b} ${-2 * a}`
    }
  }
  return d
}

// [path, stroke width, opacity, seconds to fall, seconds to sway]
const layers: [string, number, number, number, number][] = [
  [dots(450), 2.5, 0.5, 34, 9],
  [dots(400), 3.5, 0.6, 27, 11],
  [dots(300), 5, 0.7, 21, 8],
  [dots(200), 7, 0.8, 16, 10],
  [dots(100), 10, 0.85, 12, 7],
  [crystals(45), 1.8, 0.9, 18, 9],
]

const still = (x: number, h: number) =>
  `<g transform="translate(${x} 985) scale(${h / 100})"><path fill="#54381f" d="M-3 0h6v-14h-6z"/>` +
  `<path fill="#1f6b45" d="M-33 -10H33L15 -33H26L11 -53H19L7 -73H13L0 -93L-13 -73H-7L-19 -53H-11L-26 -33H-15Z"/>` +
  `<path fill="#ffd14d" d="M0 -101l2 5h5l-4 3l2 5l-5 -3l-5 3l2 -5l-4 -3h5z"/>` +
  `<path stroke="#ee4444" stroke-width="3" stroke-linecap="round" d="M-20 -15h.1M8 -17h.1M-6 -38h.1M12 -36h.1M2 -59h.1"/>` +
  `<path stroke="#ffc740" stroke-width="3" stroke-linecap="round" d="M-6 -16h.1M21 -14h.1M4 -40h.1M-14 -37h.1M-7 -57h.1M1 -77h.1"/></g>`

const SCENE =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
  `<style>.sky{fill:#bccde2}.f{fill:none;stroke:#fff;stroke-linecap:round}` +
  `@media (prefers-color-scheme: dark){.sky{fill:#101a2c}.f{stroke:#e6eefb}}` +
  `@keyframes fall{to{transform:translateY(${H}px)}}` +
  `@keyframes sway{from{transform:translateX(-28px)}to{transform:translateX(28px)}}</style>` +
  `<rect class="sky" width="${W}" height="${H}"/>` +
  layers
    .map(
      ([d, width, opacity, fall, sway]) =>
        `<g style="animation:sway ${sway}s ease-in-out infinite alternate"><path class="f" d="${d}" stroke-width="${width}" opacity="${opacity}" style="animation:fall ${fall}s linear infinite"/></g>`,
    )
    .join('') +
  still(400, 150) +
  still(1200, 120) +
  // The shader reads the sky's color here, so no flake may cross it.
  `<rect class="sky" x="${W / 2 - 12}" y="${H / 2 - 12}" width="24" height="24"/></svg>`

const LOOK: ThemeSetArgs = { backdrop: { scene: 'yogun-kar', glass: { blur: 0, opacity: 0.25 } } }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'kar', description: 'Yoğun karı başlatır; durdurmak için: /kar kapat' })
    await $.theme.set(LOOK)
    return next(e)
  })

  on('command.run', { command: 'kar' }, async ($, e) => {
    if (e.args.trim() === 'kapat') {
      await $.theme.clear()
      return { text: 'Kar durdu.' }
    }
    const set = await $.theme.set(LOOK)
    return { text: set.isDrawn ? 'Kar yağıyor.' : set.reason }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'yogun-kar') {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)
    return (
      <Shader module="./snow.ts">
        <Svg source={SCENE} alt="Yoğun kar yağışı" isInteractive />
      </Shader>
    )
  })
}
