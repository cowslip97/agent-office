import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, Register, SessionContextUsage, SessionRateLimit } from 'claude-code'

import type { AgentLog, Meter, Resident, TurnTokens } from '../types'
import { HOUSE_H, HOUSE_W, houseSvg } from './house'
import { officeView, toCards } from './office'
import { isActive, MAX_AGENTS, route } from './router'

const meter = atom({ plugin: 'agent-office', key: 'meter' } as const, null)
const warned = atom({ plugin: 'agent-office', key: 'warned' } as const, false)
const residents = atom({ plugin: 'agent-office', key: 'residents' } as const, [] as Resident[])
const agentLog = atom({ plugin: 'agent-office', key: 'agentLog' } as const, {} as AgentLog)
const tick = atom({ plugin: 'agent-office', key: 'tick' } as const, 0)
const turn = atom({ plugin: 'agent-office', key: 'turn' } as const, { before: null, delta: null } as TurnTokens)

// 0–60 vui · 60–75 hoa mắt · >75 khóc
type Mood = 'happy' | 'dizzy' | 'cry'
const moodOf = (p: number): Mood => (p > 75 ? 'cry' : p >= 60 ? 'dizzy' : 'happy')
type Paint = { fill: string; ink: string }
const COLOR: Record<Mood, Paint> = {
  happy: { fill: '#3FB950', ink: '#FFFFFF' },
  dizzy: { fill: '#E3B341', ink: '#3A2A00' },
  cry: { fill: '#F85149', ink: '#FFFFFF' },
}
// Màu áo theo chỉ số
const SHIRT: Record<string, string> = { CTX: '#3B6FD8', '5H': '#1F9E9A', '7D': '#8957E5', TOK: '#5A5F73' }
const TOKEN_SIGN: Paint = { fill: '#8957E5', ink: '#FFFFFF' }

// Đơn vị gốc: 1 con ≈ 50×68, vẽ thu MASCOT (3/4). Dải giãn hết bề ngang khung prompt.
const MASCOT = 0.75
const TOP = 3 // chừa trên đầu cho bảng giơ lên
const SLOT = 54 * MASCOT
const BAR_Y = TOP + Math.round(68 * MASCOT) + 1 // ngay dưới chân, sát mép khung chat
const BAR_H = 7
const WRITER_W = 62 // con thư ký TOK ghim góc phải
const H = BAR_Y + BAR_H // không chừa lề
const HOUSE_PANE = 'agent-office' // pane "Agent office": nhà + thống kê + danh sách sub-agent
const CELL_PX = 7.6 // desktop: 1 cột ≈ 7.7px (đo từ ảnh chụp); lấy 7.6 để thanh chạm mép vùng TOK mà không tràn
const TOK_ZONE = 130 // vùng bên phải dành cho con TOK; nó đứng giữa vùng này
const ORANGE = '#D97757'
const INK = '#1B1B1B'
const STAR = 'M0 -3.5 L1 -1 L3.5 0 L1 1 L0 3.5 L-1 1 L-3.5 0 L-1 -1 Z'
const FONT = 'font-family="system-ui,Segoe UI,sans-serif" font-weight="700" text-anchor="middle"'

const toMeter = (c: SessionContextUsage, limits: SessionRateLimit[]): Meter => ({
  tokens: c.tokens ?? null,
  window: c.window,
  percent: c.percent ?? null,
  limits: limits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed })),
})

// % context GIỐNG panel /context: chia cho cửa sổ thực dùng (rawMaxTokens — có thể nhỏ hơn cửa sổ model,
// vd 707.9K thay vì 1M), không phải context_window_size. 'summary' tính tại máy, không gửi request.
const measure = async ($: EngineInterface, c: SessionContextUsage, limits: SessionRateLimit[]): Promise<Meter> => {
  const m = toMeter(c, limits)
  const b = await $.session
    .usage({ breakdown: 'summary' })
    .then(u => u.context.breakdown)
    .catch(() => undefined)
  if (!b || !(b.rawMaxTokens > 0)) return m
  return { ...m, tokens: b.totalTokens, window: b.rawMaxTokens, percent: Math.round(b.percentage) }
}

const loop = (attr: string, values: string, dur: string, extra = '') =>
  `<animate attributeName="${attr}" values="${values}" dur="${dur}" repeatCount="indefinite" ${extra}/>`

// Mặt (đã dời lên 4 đơn vị để chừa chỗ cho áo)
const faces: Record<Mood, string> = {
  happy:
    `<path d="M16 37 q3 -5 6 0 M28 37 q3 -5 6 0" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>` +
    `<path d="M21 41 q4 4 8 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="14.5" cy="41" rx="2.4" ry="1.5" fill="#FF9EB0" opacity="0.85"/><ellipse cx="35.5" cy="41" rx="2.4" ry="1.5" fill="#FF9EB0" opacity="0.85"/>`,
  dizzy:
    `<g stroke="${INK}" stroke-width="1.4" fill="none">` +
    `<circle cx="19" cy="36" r="3.4"/><circle cx="19" cy="36" r="1.2"/>` +
    `<circle cx="31" cy="36" r="3.4"/><circle cx="31" cy="36" r="1.2"/></g>` +
    `<path d="M19 43 q2 -2 4 0 t4 0 t4 0" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>` +
    `<g fill="#FFD33D"><path transform="translate(5 29)" d="${STAR}">${loop('opacity', '1;0.2;1', '0.8s')}</path>` +
    `<path transform="translate(46 31) scale(0.8)" d="${STAR}">${loop('opacity', '0.2;1;0.2', '0.8s')}</path></g>`,
  // khóc: mắt nhắm >< , miệng mở gào, 2 dòng nước mắt chảy liên tục xuống áo + giọt rơi
  cry:
    `<path d="M15.5 32 l5 2.5 l-5 2.5 M34.5 32 l-5 2.5 l5 2.5" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<ellipse cx="25" cy="42.5" rx="3.4" ry="2.4" fill="${INK}">${loop('ry', '2;3.2;2', '0.5s')}</ellipse>` +
    `<g stroke="#58A6FF" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-dasharray="3 2" opacity="0.95">` +
    `<path d="M16.5 37.5 Q14.5 43 15.5 49">${loop('stroke-dashoffset', '0;-10', '0.5s')}</path>` +
    `<path d="M33.5 37.5 Q35.5 43 34.5 49">${loop('stroke-dashoffset', '0;-10', '0.5s')}</path></g>` +
    `<ellipse cx="15.5" cy="50" rx="1.5" ry="2.1" fill="#58A6FF">${loop('cy', '50;66', '0.8s')}${loop('opacity', '1;0', '0.8s')}</ellipse>` +
    `<ellipse cx="34.5" cy="50" rx="1.5" ry="2.1" fill="#58A6FF">${loop('cy', '50;66', '0.8s', 'begin="0.4s"')}${loop('opacity', '1;0', '0.8s', 'begin="0.4s"')}</ellipse>`,
}

const motion: Record<Mood, string> = {
  happy: `<animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="1.2s" repeatCount="indefinite"/>`,
  dizzy: `<animateTransform attributeName="transform" type="rotate" values="-6 25 45;6 25 45;-6 25 45" dur="0.9s" repeatCount="indefinite"/>`,
  cry: `<animateTransform attributeName="transform" type="translate" values="0 0;0.8 0;-0.8 0;0 0" dur="0.4s" repeatCount="indefinite"/>`,
}

// Bảng: khóc thì giơ lên giơ xuống liên tục
const signMotion: Partial<Record<Mood, string>> = {
  cry: `<animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur="0.6s" repeatCount="indefinite"/>`,
}

// Thân claude cam mặc áo in tên chỉ số + 4 chân
const body = (shirt: string) =>
  `<rect x="10" y="28" width="30" height="32" rx="3" fill="${ORANGE}"/>` +
  `<rect x="6" y="36" width="4" height="7" rx="1" fill="${ORANGE}"/><rect x="40" y="36" width="4" height="7" rx="1" fill="${ORANGE}"/>` +
  `<path d="M10 47 h11 l4 3 l4 -3 h11 v10 a3 3 0 0 1 -3 3 h-24 a3 3 0 0 1 -3 -3 Z" fill="${SHIRT[shirt] ?? '#5A5F73'}"/>` +
  `<text x="25" y="57.5" ${FONT} font-size="7.5" fill="#FFFFFF">${shirt}</text>` +
  `<rect x="13" y="60" width="4" height="8" fill="${ORANGE}"/><rect x="19" y="60" width="4" height="8" fill="${ORANGE}"/>` +
  `<rect x="27" y="60" width="4" height="8" fill="${ORANGE}"/><rect x="33" y="60" width="4" height="8" fill="${ORANGE}"/>`

// Con claude mặc áo, giơ bảng ghi số trên đầu
const holder = (shirt: string, text: string, mood: Mood, sign: Paint, anim = motion[mood]) =>
  `<g>${anim}` +
  `<g>${signMotion[mood] ?? ''}` +
  `<path d="M11 40 L13 20 M39 40 L37 20" stroke="${ORANGE}" stroke-width="3" stroke-linecap="round"/>` +
  `<rect x="2" y="2" width="46" height="19" rx="5" fill="${sign.fill}"/>` +
  `<text x="25" y="15.5" ${FONT} font-size="11" fill="${sign.ink}">${text}</text></g>` +
  body(shirt) +
  faces[mood] +
  `</g>`

const place = (x: number, inner: string) => `<g transform="translate(${x.toFixed(1)} ${TOP}) scale(${MASCOT})">${inner}</g>`

// Con claude thư ký: đang làm thì ngồi viết, xong thì giơ bảng số token
const writer = (isWorking: boolean, tokens: string) => {
  if (!isWorking) {
    // giơ bảng lên: bảng trồi lên một lần mỗi khi vừa xong việc
    const raise = `<animateTransform attributeName="transform" type="translate" values="0 14;0 -3;0 0" dur="0.6s" fill="freeze"/>`
    return `<g transform="translate(6 0)">${holder('TOK', tokens, 'happy', TOKEN_SIGN, raise)}</g>`
  }
  return (
    // bong bóng suy nghĩ
    `<g fill="#B9B9C6"><circle cx="34" cy="24" r="2">${loop('opacity', '0.2;1;0.2', '1.2s')}</circle>` +
    `<circle cx="41" cy="19" r="2.6">${loop('opacity', '0.2;1;0.2', '1.2s', 'begin="0.3s"')}</circle>` +
    `<circle cx="49" cy="13" r="3.2">${loop('opacity', '0.2;1;0.2', '1.2s', 'begin="0.6s"')}</circle></g>` +
    // người ngồi sau bàn, đầu gật gù
    `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 1;0 0" dur="0.6s" repeatCount="indefinite"/>` +
    `<rect x="6" y="30" width="30" height="24" rx="3" fill="${ORANGE}"/>` +
    `<rect x="12" y="38" width="3" height="4" rx="1" fill="${INK}"/><rect x="24" y="38" width="3" height="4" rx="1" fill="${INK}"/>` +
    `<path d="M17 46 h5" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/></g>` +
    // bàn + giấy
    `<rect x="0" y="50" width="62" height="4" rx="1" fill="#A0714F"/>` +
    `<rect x="4" y="54" width="3" height="14" fill="#A0714F"/><rect x="55" y="54" width="3" height="14" fill="#A0714F"/>` +
    `<rect x="30" y="45" width="24" height="5" rx="1" fill="#FFFFFF" stroke="#D0D0D8" stroke-width="0.5"/>` +
    // chữ hiện dần trên giấy
    `<rect x="33" y="46.6" height="0.9" fill="#8A8A99" width="0">${loop('width', '0;18;18', '1.8s')}</rect>` +
    `<rect x="33" y="48.3" height="0.9" fill="#8A8A99" width="0">${loop('width', '0;0;14', '1.8s')}</rect>` +
    // tay cầm bút, bút chạy qua lại
    `<g><animateTransform attributeName="transform" type="translate" values="0 0;8 0.6;2 0;12 0.6;0 0" dur="1.8s" repeatCount="indefinite"/>` +
    `<path d="M34 42 L36 46" stroke="${ORANGE}" stroke-width="3.2" stroke-linecap="round"/>` +
    `<path d="M36 47 L40 40" stroke="#3B3B4F" stroke-width="1.4" stroke-linecap="round"/></g>`
  )
}

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : `${(n / 1000).toFixed(1)}k`)
const limitName = (kind: string) => (kind === 'five_hour' ? '5H' : kind === 'seven_day' ? '7D' : kind.slice(0, 3).toUpperCase())

const crewSvg = (m: Meter, width: number) => {
  const p = m.percent ?? 0
  const crew = [
    { label: 'CTX', p },
    ...m.limits
      .filter(l => l.kind === 'five_hour' || l.kind === 'seven_day')
      .map(l => ({ label: limitName(l.kind), p: Math.round(l.percentUsed) })),
  ]
  const pc = Math.min(100, Math.max(0, p))
  const groupW = crew.length * SLOT
  const bar = COLOR[moodOf(p)].fill

  // Không viewBox: toạ độ px thật, rộng = width. Thanh chạy hết bề rộng (tới chân con TOK bên phải);
  // nhóm 3 con đi theo % (0% sát trái, 100% sát cuối thanh).
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H}">` +
    `<svg x="0" y="0" width="100%" height="${H}" overflow="visible">` +
    `<rect x="0" y="${BAR_Y}" width="100%" height="${BAR_H}" rx="${BAR_H / 2}" fill="${bar}" fill-opacity="0.18"/>` +
    `<rect x="0" y="${BAR_Y}" width="${pc.toFixed(1)}%" height="${BAR_H}" rx="${BAR_H / 2}" fill="${bar}"/>` +
    `<svg x="${pc.toFixed(1)}%" y="0" overflow="visible"><g transform="translate(${(-(groupW * pc) / 100).toFixed(1)} 0)">` +
    crew.map((c, i) => place(i * SLOT, holder(c.label, `${c.p}%`, moodOf(c.p), COLOR[moodOf(c.p)]))).join('') +
    `</g></svg></svg></svg>`
  )
}

// Con TOK: số token LƯỢT CHAT VỪA RỒI thêm vào context (không phải tổng context — cái đó đã ở bảng CTX)
const writerSvg = (delta: number | null, isWorking: boolean) => {
  const tokens = delta === null ? '—' : `+${k(delta)}`
  // con TOK đứng riêng, không đứng trên thanh
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TOK_ZONE} ${H}" width="${TOK_ZONE}" height="${H}">` +
    place((TOK_ZONE - WRITER_W * MASCOT) / 2, writer(isWorking, tokens)) +
    `</svg>`
  )
}

// 6 sub-agent gần nhất của phiên: đang chạy → ngồi bàn, xong → đi ngủ (giữ số token đã dùng)
const subagents = (list: AgentInfo[]) => list.filter(a => a.kind === 'local_agent')
const recent = (list: AgentInfo[]) => subagents(list).sort((a, b) => a.startTime - b.startTime).slice(-MAX_AGENTS)
const toResidents = (list: AgentInfo[]): Resident[] =>
  subagents(list)
    .sort((a, b) => a.startTime - b.startTime)
    .map((a, i) => ({ id: a.id, no: i + 1, isWorking: isActive(a.status), tokens: a.tokenCount }))
    .slice(-MAX_AGENTS)

const syncResidents = async ($: EngineInterface) => {
  const list = await $.agent.list()
  const next = toResidents(list)
  const now = await read($, residents)
  if (JSON.stringify(now) !== JSON.stringify(next)) await update($, residents, () => next)
  // ghi lúc xong của agent vừa dừng (engine không cho sẵn) → đồng hồ từng thẻ đứng lại
  const t = await $.clock.now()
  const stopped = subagents(list).filter(a => !isActive(a.status))
  const log = await read($, agentLog)
  if (stopped.some(a => log[a.id]?.endedAt === undefined)) {
    await update($, agentLog, l => {
      const out = { ...(l ?? {}) }
      for (const a of stopped) if (out[a.id]?.endedAt === undefined) out[a.id] = { tools: 0, lastTool: '', ...out[a.id], endedAt: t }
      return out
    })
  }
  // có con đang chạy thì nhịp đồng hồ cho pane vẽ lại thời gian
  if (next.some(r => r.isWorking)) await update($, tick, n => (n ?? 0) + 1)
}

export const register: Register = on => {
  // Đếm tool + tool cuối của từng sub-agent (cho thẻ trong Agent office)
  on('tool.call', async ($, e, next) => {
    const id = (e as { agentId?: string }).agentId
    if (id) {
      await update($, agentLog, l => {
        const cur = (l ?? {})[id] ?? { tools: 0, lastTool: '' }
        return { ...(l ?? {}), [id]: { ...cur, tools: cur.tools + 1, lastTool: e.tool } }
      })
    }
    return next(e)
  })

  // ROUTER: điền model + effort cho sub-agent khi lệnh gọi bỏ trống
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    if (e.subagent_type === 'fork') return next(e)
    const r = route(e.subagent_type, e.description, e.prompt)
    const model = e.model ?? r.model
    const effort = e.effort ?? r.effort
    $.ui.status(`router: ${e.subagent_type ?? 'general-purpose'} → ${model}/${effort} (${r.why})`)
    return next({ ...e, model, effort })
  })

  // Tối đa 6 sub-agent chạy cùng lúc (cả Agent tool lẫn workflow)
  on('agent.spawn', async ($, e, next) => {
    if (!e.resume) {
      const running = subagents(await $.agent.list()).filter(a => isActive(a.status)).length
      if (running >= MAX_AGENTS) {
        return { deny: `At most ${MAX_AGENTS} sub-agents may run at once (${running} running). Wait for one to finish, then retry.` }
      }
    }
    const result = await next(e)
    await syncResidents($)
    return result
  }).catch(($, e, next) => next(e))

  on('agent.report', async ($, e, next) => {
    const result = await next(e)
    await syncResidents($)
    return result
  })

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    // Agent office mở dạng widget (không thanh tab); kéo vào cột bên phải là hiện đầy đủ. Lỡ đóng: /agent-office
    await $.command.register({ name: 'agent-office', description: 'Open the Agent office pane (sub-agents, tokens, cost)' }).catch(() => undefined)
    void $.ui.open({ id: HOUSE_PANE, title: 'Agent office', placement: 'widget' }).catch(() => undefined)
    const u = await $.session.usage()
    const first = await measure($, u.context, u.rateLimits)
    await update($, meter, () => first)
    await syncResidents($)
    // trạng thái sub-agent (token, xong/chưa) đổi liên tục: dò lại mỗi 2 giây
    $.clock.every(2000, () => {
      void syncResidents($)
    })
    return result
  })

  // Ghi context lúc gửi prompt để cuối lượt tính được lượt này tốn bao nhiêu
  on('prompt.submit', async ($, e, next) => {
    let before = (await read($, meter))?.tokens ?? null
    if (before === null) {
      // vừa mở / vừa reload chưa có lần đo nào: đọc thẳng
      const u = await $.session.usage().catch(() => undefined)
      if (u) before = (await measure($, u.context, u.rateLimits)).tokens
    }
    await update($, turn, t => ({ delta: t?.delta ?? null, before }))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const m = await measure($, e.context, e.rateLimits)
    const t = await read($, turn)
    if (t?.before !== null && t?.before !== undefined && m.tokens !== null) {
      // measure còn bắn GIỮA lượt (5H/7D nhích 1 điểm) → giữ mốc tới prompt sau, lần đo cuối lượt mới là số đủ.
      // compact làm context giảm → không tính âm
      const delta = Math.max(0, m.tokens - t.before)
      await update($, turn, t0 => ({ before: t0?.before ?? null, delta }))
    }
    await update($, meter, () => m)

    const p = m.percent ?? 0
    if (p > 75 && !(await read($, warned))) {
      await update($, warned, () => true)
      $.ui.toast(`😭 Context ${p}% rồi — /compact hoặc ghi checkpoint nha`)
    } else if (p <= 75) {
      await update($, warned, () => false)
    }
    return next(e)
  })

  on('command.run', { command: 'agent-office' }, async $ => {
    void $.ui.open({ id: HOUSE_PANE, title: 'Agent office', placement: 'widget' })
    return { text: 'Agent office opened.' }
  })

  // Nhà sub-agent trong widget/pane: vẽ to hết bề ngang khung
  on('ui.render', { component: 'Pane', requestId: HOUSE_PANE }, async ($, e, next) => {
    // đăng ký vẽ lại khi sub-agent đổi trạng thái / có tool mới / đồng hồ nhích
    await read($, residents)
    await read($, tick)
    const log = await read($, agentLog)
    const list = await $.agent.list().catch(() => [] as AgentInfo[])
    const crowd = toResidents(list)
    const working = crowd.filter(r => r.isWorking).length
    const alt = `Sub-agents: ${working} working, ${6 - working} resting`
    const ui = $.ui.resolve(e)
    if (e.surface === 'terminal' || !('Svg' in ui) || !('Progress' in ui)) {
      const { Text } = ui
      return <Text>{alt}</Text>
    }
    const width = Math.max(200, Math.round(e.props.bodyColumns * CELL_PX))
    const height = Math.round((width * HOUSE_H) / HOUSE_W)
    // widget nằm ở góc khung chat (có anchoredEdges) → chỉ vẽ nhà cho gọn, khỏi che chat;
    // widget trong cột bên phải (anchoredEdges rỗng) hoặc pane thường → vẽ đầy đủ
    if (e.props.placement === 'widget' && (e.props.anchoredEdges?.length ?? 0) > 0) {
      const { Svg } = ui
      return <Svg source={houseSvg(crowd)} alt={alt} width={width} height={height} />
    }
    const now = await $.clock.now()
    const agents = recent(list)
    const cards = toCards(agents, log ?? {}, now, isActive)
    const start = Math.min(...agents.map(a => a.startTime), now)
    const end = cards.some(c => c.isWorking) ? now : Math.max(start, ...agents.map(a => log?.[a.id]?.endedAt ?? start))
    return officeView(ui, houseSvg(crowd), width, height, cards, agents.length ? end - start : 0) as never
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    let m = await read($, meter)
    if (m === null) {
      // chưa có session.measure (vừa mở / vừa reload): đọc thẳng
      const u = await $.session.usage()
      m = await measure($, u.context, u.rateLimits)
    }

    const ui = $.ui.resolve(e)
    const p = m.percent ?? 0
    const alt =
      `Context ${p}%` +
      m.limits.map(l => `, ${limitName(l.kind)} ${l.percentUsed}%`).join('') +
      (m.tokens === null ? '' : `, ${k(m.tokens)} tokens`)

    if (e.surface !== 'terminal' && 'Svg' in ui) {
      // trái: 3 con + thanh (giãn theo bề ngang khung) · phải: thư ký TOK sát góc
      const { Box, Svg } = ui
      const crewW = Math.max(240, Math.round(e.props.bodyColumns * CELL_PX) - TOK_ZONE)
      return (
        <Box flexDirection="row" justifyContent="space-between" alignItems="flex-end" width="100%">
          <Svg source={crewSvg(m, crewW)} alt={alt} width={crewW} height={H} />
          <Svg source={writerSvg((await read($, turn))?.delta ?? null, e.props.isWorking)} alt="Tokens added by the last turn" width={TOK_ZONE} height={H} />
        </Box>
      )
    }

    // terminal không có Svg: một dòng chữ
    const { Text } = ui
    const tone = ({ happy: 'success', dizzy: 'warning', cry: 'error' } as const)[moodOf(p)]
    return <Text color={tone}>{alt}</Text>
  })
}
