export type Meter = {
  tokens: number | null
  window: number
  percent: number | null
  limits: { kind: string; percentUsed: number }[]
}

/** Một sub-agent trong nhà: số thứ tự trong phiên, đang làm (ở bàn) hay đã xong (đi ngủ), số token nó đã dùng */
export type Resident = { id: string; no: number; isWorking: boolean; tokens: number }

/** Sổ theo dõi từng sub-agent (đếm tool, tool cuối, lúc xong) — engine không cho sẵn */
export type AgentLog = Record<string, { tools: number; lastTool: string; endedAt?: number }>

/** Lượt chat: context lúc gửi prompt, và số token lượt vừa xong đã thêm vào context */
export type TurnTokens = { before: number | null; delta: number | null }

declare module 'claude-code' {
  interface PluginState {
    'agent-office': { meter: Meter | null; warned: boolean; residents: Resident[]; agentLog: AgentLog; tick: number; turn: TurnTokens }
  }
}
