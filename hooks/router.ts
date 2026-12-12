// Sub-agent router: chọn model + effort theo loại agent và nội dung task (chỉ điền khi lệnh gọi bỏ trống)

export type Model = 'haiku' | 'sonnet' | 'opus'
export type Effort = 'low' | 'medium' | 'high'
export type Route = { model: Model; effort: Effort; why: string }

export const MAX_AGENTS = 6

// Việc tra cứu / đọc / tìm: rẻ và nhanh
const LIGHT_TYPES = new Set(['Explore', 'web-fetch', 'claude-code-guide', 'statusline-setup'])
const LIGHT = /\b(find|search|grep|locate|list|lookup|look up|fetch|read|summari[sz]e|count|check if)\b|tìm|liệt kê|đọc|tóm tắt|tra cứu|kiểm tra xem/i

// Việc cần suy nghĩ sâu: thiết kế, review, debug khó
const HEAVY_TYPES = new Set(['Plan'])
const HEAVY = /\b(review|audit|security|architect\w*|design|debug|root cause|refactor|migrat\w*|prove|verify)\b|thiết kế|kiến trúc|review|bảo mật|nguyên nhân|tái cấu trúc|chứng minh|xác minh/i

export const route = (subagentType: string | undefined, description: string, prompt: string): Route => {
  const type = subagentType ?? 'general-purpose'
  const text = `${description}\n${prompt}`
  if (HEAVY_TYPES.has(type)) return { model: 'opus', effort: 'high', why: `${type} agent` }
  if (LIGHT_TYPES.has(type)) return { model: 'haiku', effort: 'low', why: `${type} agent` }
  if (HEAVY.test(text)) return { model: 'opus', effort: 'high', why: 'deep-thinking task' }
  if (LIGHT.test(text)) return { model: 'haiku', effort: 'low', why: 'lookup task' }
  return { model: 'sonnet', effort: 'medium', why: 'default' }
}

const ACTIVE = new Set(['pending', 'running', 'waiting'])
export const isActive = (status: string) => ACTIVE.has(status)
