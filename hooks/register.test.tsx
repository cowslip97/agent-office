import { expect, test } from 'claude-code/testing'

const PROPS = { hasSurvey: false, isCollapsed: false, maxRows: 4, bodyColumns: 100 } as const
const BAND = { plugin: 'agent-office', component: 'AbovePrompt' } as const
const props = (isWorking: boolean) => ({ ...PROPS, isWorking }) as never

const usage = (percent: number) => ({
  value: {
    startedAt: 0,
    context: { tokens: percent * 2000, window: 200_000, percent },
    rateLimits: [
      { kind: 'five_hour', percentUsed: 62 },
      { kind: 'seven_day', percentUsed: 80 },
    ],
  },
})

const source = async (ui: { findAll: (q: { type: string }) => Promise<unknown[]> }) =>
  ((await ui.findAll({ type: 'Svg' })) as { props?: { source?: string } }[]).map(s => s.props?.source ?? '').join('\n')

test('desktop: claudes wear CTX/5H/7D shirts and hold % signs in mood colors', async ($, on) => {
  on('session.usage', () => usage(45))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: props(false) })
  const svg = await source(ui)
  for (const shirt of ['>CTX<', '>5H<', '>7D<']) expect(svg).toContain(shirt)
  for (const sign of ['>45%<', '>62%<', '>80%<']) expect(svg).toContain(sign)
  expect(svg).toContain('#3FB950') // ctx vui: xanh
  expect(svg).toContain('#E3B341') // 5h hoa mắt: vàng
  expect(svg).toContain('#F85149') // 7d khóc: đỏ
  expect(svg).toContain('>—<') // TOK: chưa có lượt chat nào thì chưa có số
  await ui.unmount()
})

test('desktop: writer sits at the desk while working', async ($, on) => {
  on('session.usage', () => usage(45))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: props(true) })
  const svg = await source(ui)
  expect(svg).toContain('#A0714F') // bàn
  expect(svg).not.toContain('>90.0k<')
  await ui.unmount()
})

test('terminal falls back to one line of text', async ($, on) => {
  on('session.usage', () => usage(45))
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: props(false) })
  expect(await ui.find({ type: 'Text', text: /Context 45%, 5H 62%, 7D 80%, 90.0k tokens/ })).toBeDefined()
  await ui.unmount()
})

test('widget: house shows working agents at desks and sleepers with their tokens', async ($, on) => {
  on('session.usage', () => usage(45))
  on('agent.list', () => ({
    value: [
      { id: 'a', status: 'completed', startTime: 1, tokenCount: 12_300, kind: 'local_agent', type: 'Explore', description: 'a', taskStatus: 'completed', label: 'a', cwd: '.', tokenSamples: [] },
      { id: 'b', status: 'running', startTime: 2, tokenCount: 4_000, kind: 'local_agent', type: 'general-purpose', description: 'b', taskStatus: 'running', label: 'b', cwd: '.', tokenSamples: [] },
    ],
  }) as never)
  on('classic.SessionStart', () => ({}))
  await $.classic.SessionStart({ source: 'startup' } as never)
  const ui = await $.ui.mount({
    plugin: 'agent-office',
    component: 'Pane',
    requestId: 'agent-office',
    surface: 'desktop',
    props: { title: 'Sub-agents', isFocused: false, bodyColumns: 42, placement: 'widget', anchoredEdges: ['bottom', 'right'] } as never,
  } as never)
  const svg = await source(ui)
  expect(svg).toContain('viewBox="0 0 220 160"')
  expect(svg).toContain('WORK 1')
  expect(svg).toContain('REST 5') // rảnh thì cả nhà ngủ: 6 − 1
  expect(svg).toContain('>12.3k<') // bảng token trên bàn của con đã xong
  await ui.unmount()
})

test('band stretches across the prompt, TOK pinned right, no house in the band', async ($, on) => {
  on('session.usage', () => usage(45))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: props(false) })
  const svg = await source(ui)
  const svgs = (await ui.findAll({ type: 'Svg' })) as unknown as { props: { source: string; width: number } }[]
  expect(svgs).toHaveLength(2)
  expect(svgs[0]!.props.width).toBe(100 * 7.6 - 130) // thanh giãn theo bề ngang khung, dừng trước vùng con TOK
  expect(svgs[1]!.props.source).toContain('>TOK<') // thư ký TOK là hình bên phải
  expect(svg).not.toContain('WORK ')
  await ui.unmount()
})

test('Agent office pane: house, stats and a card per sub-agent', async ($, on) => {
  on('clock.now', () => ({ value: 10_000 }) as never)
  on('agent.list', () => ({
    value: [
      { id: 'a', status: 'completed', startTime: 1_000, tokenCount: 12_300, kind: 'local_agent', type: 'Explore', description: 'Analyze a.txt', model: 'claude-haiku-5-5', cost: { usd: 0.02 }, taskStatus: 'completed', label: 'a', cwd: '.', tokenSamples: [] },
      { id: 'b', status: 'running', startTime: 2_000, tokenCount: 4_000, kind: 'local_agent', type: 'general-purpose', description: 'Analyze b.txt', model: 'claude-sonnet-5-5', taskStatus: 'running', label: 'b', cwd: '.', tokenSamples: [] },
    ],
  }) as never)
  const ui = await $.ui.mount({
    plugin: 'agent-office',
    component: 'Pane',
    requestId: 'agent-office',
    surface: 'desktop',
    props: { title: 'Agent office', isFocused: false, bodyColumns: 42, placement: 'dock' } as never,
  } as never)
  const tree = JSON.stringify(await ui.drawn())
  expect(tree).not.toContain('Cost')
  for (const s of ['Agents', 'Tokens', 'Time', 'Working · ', 'Done · ', 'Analyze a.txt', 'Analyze b.txt', 'Haiku', 'Sonnet', 'general', '12.3k', '16.3k', ])
    expect(tree).toContain(s)
  await ui.unmount()
})

test('widget in the side column draws the full office; in the chat corner only the house', async ($, on) => {
  on('clock.now', () => ({ value: 10_000 }) as never)
  on('agent.list', () => ({ value: [] }) as never)
  const mount = (anchoredEdges: string[]) =>
    $.ui.mount({
      plugin: 'agent-office',
      component: 'Pane',
      requestId: 'agent-office',
      surface: 'desktop',
      props: { title: 'Agent office', isFocused: false, bodyColumns: 42, placement: 'widget', anchoredEdges } as never,
    } as never)
  const rail = await mount([])
  expect(JSON.stringify(await rail.drawn())).toContain('Agents')
  await rail.unmount()
  const corner = await mount(['bottom', 'right'])
  expect(JSON.stringify(await corner.drawn())).not.toContain('Agents')
  await corner.unmount()
})

test('context % matches /context: measured against the compaction window, not the model window', async ($, on) => {
  on('session.usage', (_, e) =>
    ((e as { breakdown?: string }).breakdown
      ? { value: { startedAt: 0, rateLimits: [], context: { tokens: 556_600, window: 1_000_000, percent: 56, breakdown: { totalTokens: 556_600, rawMaxTokens: 707_900, maxTokens: 707_900, percentage: 78.6 } } } }
      : { value: { startedAt: 0, rateLimits: [], context: { tokens: 556_600, window: 1_000_000, percent: 56 } } }) as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: props(false) })
  expect(await ui.find({ type: 'Text', text: /Context 79%/ })).toBeDefined()
  await ui.unmount()
})
