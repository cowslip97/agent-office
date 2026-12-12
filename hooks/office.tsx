// Pane "Agent office": nhà sub-agent + 2 ô thống kê (Tokens, Time) + danh sách từng agent (Working / Done)
import type { AgentInfo } from 'claude-code'

import type { AgentLog } from '../types'

export type Card = {
  id: string
  slot: number // 1..6: con claude số mấy trong nhà
  title: string
  type: string
  model: string
  isWorking: boolean
  tools: number
  lastTool: string
  tokens: number
  usd: number | null
  ms: number
}

const SHIRTS = ['#E58B6B', '#F2C14E', '#6FA8DC', '#B39DDB', '#E79BB8', '#7CC6A4']

export const modelName = (id: string | undefined) => {
  const m = (id ?? '').toLowerCase()
  if (m.includes('haiku')) return 'Haiku'
  if (m.includes('sonnet')) return 'Sonnet'
  if (m.includes('opus')) return 'Opus'
  if (m.includes('fable')) return 'Fable'
  return id ?? '—'
}

export const toCards = (agents: AgentInfo[], log: AgentLog, now: number, isActive: (s: string) => boolean): Card[] =>
  agents.map((a, i) => {
    const l = log[a.id]
    const isWorking = isActive(a.status)
    return {
      id: a.id,
      slot: (i % 6) + 1,
      title: a.description || a.label,
      type: a.type === 'general-purpose' ? 'general' : a.type,
      model: modelName(a.model),
      isWorking,
      tools: l?.tools ?? 0,
      lastTool: l?.lastTool ?? '',
      tokens: a.tokenCount,
      usd: a.cost?.usd ?? null,
      ms: Math.max(0, (isWorking ? now : (l?.endedAt ?? now)) - a.startTime),
    }
  })

export const kTok = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`)
export const usd = (n: number | null) => (n === null ? '—' : `≈$${n < 0.01 && n > 0 ? '<0.01' : n.toFixed(2)}`)
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

// Mặt claude nhỏ làm avatar, áo theo màu số của nó
const avatar = (slot: number, isWorking: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">` +
  `<rect x="2" y="2" width="20" height="20" rx="5" fill="${SHIRTS[(slot - 1) % 6]}" opacity="0.35"/>` +
  `<rect x="5" y="5" width="14" height="11" rx="2" fill="#D97757"/>` +
  (isWorking
    ? `<rect x="8" y="8" width="2" height="2.6" fill="#1B1B1B"/><rect x="14" y="8" width="2" height="2.6" fill="#1B1B1B"/>`
    : `<path d="M7.5 10 h3 M13.5 10 h3" stroke="#1B1B1B" stroke-width="1.1" stroke-linecap="round"/>`) +
  `<rect x="5" y="16" width="14" height="5" rx="1.5" fill="${SHIRTS[(slot - 1) % 6]}"/>` +
  `<text x="12" y="20.2" font-family="system-ui,sans-serif" font-size="4.5" font-weight="700" text-anchor="middle" fill="#FFFFFF">${slot}</text>` +
  `</svg>`

// Bảng phần tử desktop của Pane (Box, Text, Svg, Progress) lấy từ $.ui.resolve(e)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type UI = { Box: any; Text: any; Svg: any; Progress: any }

export const officeView = (ui: UI, houseSource: string, houseW: number, houseH: number, cards: Card[], totalMs: number) => {
  const { Box, Text, Svg, Progress } = ui
  const working = cards.filter(c => c.isWorking)
  const done = cards.filter(c => !c.isWorking)
  const tokens = cards.reduce((n, c) => n + c.tokens, 0)

  const stat = (label: string, value: string) => (
    <Box key={label} flexDirection="column" flexGrow={1} borderStyle="round" borderDimColor paddingX={1}>
      <Text size="caption" dimColor>
        {label}
      </Text>
      <Text weight="semibold" tabular>
        {value}
      </Text>
    </Box>
  )

  const card = (c: Card) => (
    <Box key={c.id} flexDirection="row" gap={1} borderStyle="round" borderDimColor paddingX={1} marginBottom={1}>
      <Svg source={avatar(c.slot, c.isWorking)} alt={`Agent ${c.slot}`} width={24} height={24} />
      <Box flexDirection="column" flexGrow={1}>
        <Box flexDirection="row" justifyContent="space-between">
          <Text weight="semibold" maxLines={1}>
            {c.title}
          </Text>
          <Text color={c.isWorking ? 'suggestion' : 'success'}>{c.isWorking ? '●' : '✓'}</Text>
        </Box>
        <Text size="footnote">
          <Text color="suggestion">{c.type}</Text> <Text dimColor>{c.model}</Text>
        </Text>
        <Box flexDirection="row" justifyContent="space-between">
          <Text size="footnote" dimColor>
            {c.lastTool ? `${c.lastTool} · ` : ''}
            {c.tools} tool{c.tools === 1 ? '' : 's'}
          </Text>
          <Text size="footnote" dimColor tabular>
            {kTok(c.tokens)} tok · {clock(c.ms)}
          </Text>
        </Box>
        {c.isWorking ? <Progress label={`${c.title} running`} color="suggestion" /> : <Progress label={`${c.title} done`} value={1} valueText="done" color="success" />}
      </Box>
    </Box>
  )

  return (
    <Box flexDirection="column" gap={1}>
      <Svg source={houseSource} alt={`Agent office: ${working.length} working, ${6 - working.length} resting`} width={houseW} height={houseH} />
      <Text weight="bold" size="heading">
        Agents
      </Text>
      <Box flexDirection="row" gap={1}>
        {stat('Tokens', kTok(tokens))}
        {stat('Time', clock(totalMs))}
      </Box>
      <Text dimColor>▾ Working · {working.length}</Text>
      {working.length === 0 ? <Text dimColor size="footnote">  Không có sub-agent nào đang chạy.</Text> : working.map(card)}
      {done.length > 0 && <Text dimColor>▾ Done · {done.length}</Text>}
      {done.map(card)}
    </Box>
  )
}
