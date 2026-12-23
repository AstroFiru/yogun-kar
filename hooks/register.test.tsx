import { expect, test } from 'claude-code/testing'

test('draws the snow', async $ => {
  const ui = await $.ui.mount({
    plugin: 'yogun-kar',
    surface: 'desktop',
    component: 'Backdrop',
    props: { scene: 'yogun-kar', plugin: 'yogun-kar', glass: false },
  })
  expect(await ui.find({ type: 'Shader' })).toBeDefined()
  await ui.unmount()
})
