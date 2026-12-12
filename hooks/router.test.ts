import { expect, test } from 'claude-code/testing'

import { route } from './router'

test('router picks model/effort by agent type and task', () => {
  expect(route('Explore', 'find files', 'where is X')).toMatchObject({ model: 'haiku', effort: 'low' })
  expect(route('Plan', 'plan it', 'whatever')).toMatchObject({ model: 'opus', effort: 'high' })
  expect(route(undefined, 'Security review', 'review the diff')).toMatchObject({ model: 'opus', effort: 'high' })
  expect(route('general-purpose', 'Tìm file cấu hình', 'liệt kê các file')).toMatchObject({ model: 'haiku', effort: 'low' })
  expect(route('general-purpose', 'Write parser', 'implement the parser')).toMatchObject({ model: 'sonnet', effort: 'medium' })
})

const agent = (id: string, status: string, startTime: number, tokenCount = 0) => ({
  id, status, startTime, tokenCount, kind: 'local_agent', type: 'general-purpose', description: id,
  taskStatus: status === 'completed' ? 'completed' : 'running', label: id, cwd: '.', tokenSamples: [],
})

test('Agent calls get model/effort filled in, explicit ones are kept', async ($, on) => {
  const seen: Record<string, unknown>[] = []
  on('ui.status', () => ({ value: undefined }) as never)
  on('tool.call', { tool: 'Agent' }, (_, e) => (seen.push({ ...e }), { result: { text: 'ok' } }) as never)
  await $.tool.call({ tool: 'Agent', description: 'find config', prompt: 'grep for x', subagent_type: 'Explore' } as never)
  await $.tool.call({ tool: 'Agent', description: 'build', prompt: 'implement', model: 'opus' } as never)
  expect(seen[0]).toMatchObject({ model: 'haiku', effort: 'low' })
  expect(seen[1]).toMatchObject({ model: 'opus', effort: 'medium' })
})

test('a 7th concurrent sub-agent is refused', async ($, on) => {
  const six = Array.from({ length: 6 }, (_, i) => agent(`a${i}`, 'running', i))
  on('agent.list', () => ({ value: six }) as never)
  on('agent.spawn', () => ({ model: 'haiku', agentId: 'new' }) as never)
  const r = (await $.agent.spawn({ prompt: 'x', description: 'x', subagentType: 'general-purpose' } as never)) as { deny?: string }
  expect(r.deny).toContain('At most 6')
})
