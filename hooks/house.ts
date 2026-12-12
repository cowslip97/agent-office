// Ngôi nhà sub-agent (nhìn từ trên xuống), dạng ngang-thấp để nằm cạnh khung prompt:
// trái = phòng làm việc 6 bàn (3 hàng × 2), phải = phòng ngủ 6 giường (3 hàng × 2).
// 6 con claude số 1–6: rảnh thì ngủ ở giường của mình; sub-agent thứ i đang chạy → con số i
// rời giường sang bàn i; xong → về ngủ, bàn i để lại bảng số token nó đã dùng.
import type { Resident } from '../types'

export const HOUSE_W = 220
export const HOUSE_H = 160

const ORANGE = '#D97757'
const INK = '#1B1B1B'
const FRAME = '#2B2B2B'
const FONT = 'font-family="system-ui,Segoe UI,sans-serif" font-weight="700" text-anchor="middle"'
const BEDS = ['#E58B6B', '#F2C14E', '#6FA8DC', '#B39DDB', '#E79BB8', '#7CC6A4']

const DESK_SCALE = 0.92
const BED_SCALE = 0.95

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`)

const pill = (x: number, w: number, fill: string, text: string) =>
  `<rect x="${x}" y="4" width="${w}" height="11" rx="5.5" fill="${fill}" stroke="${FRAME}" stroke-width="0.9"/>` +
  `<text x="${x + w / 2}" y="11.8" ${FONT} font-size="6.8" fill="#FFFFFF" letter-spacing="0.5">${text}</text>`

const windowAt = (x: number) =>
  `<rect x="${x}" y="4" width="18" height="11" rx="1.2" fill="#BFE3F5" stroke="${FRAME}" stroke-width="0.9"/>` +
  `<path d="M${x + 9} 4 v11" stroke="${FRAME}" stroke-width="0.9"/>` +
  `<path d="M${x + 2.5} 7 l3 -1.5 M${x + 11.5} 7 l3 -1.5" stroke="#FFFFFF" stroke-width="0.9" opacity="0.8"/>`

const header = (working: number, resting: number) =>
  `<rect x="2" y="2" width="216" height="16" fill="#F6ECDD"/>` +
  windowAt(6) +
  windowAt(28) +
  pill(56, 46, '#4C8DFF', `WORK ${working}`) +
  pill(108, 44, '#3FB950', `REST ${resting}`) +
  // đồng hồ + tủ
  `<circle cx="166" cy="9.5" r="5" fill="#FFFFFF" stroke="${FRAME}" stroke-width="0.9"/>` +
  `<path d="M166 9.5 v-2.8 M166 9.5 h2.3" stroke="${FRAME}" stroke-width="0.8" stroke-linecap="round"/>` +
  `<rect x="178" y="6" width="34" height="10" rx="1" fill="#A0714F" stroke="${FRAME}" stroke-width="0.9"/>` +
  `<path d="M195 6 v10" stroke="${FRAME}" stroke-width="0.6"/>`

// Sàn gỗ phòng làm việc
const floor = () => {
  let s = `<rect x="2" y="18" width="126" height="140" fill="#E8B77A"/>`
  for (let y = 18, row = 0; y < 158; y += 8, row++) {
    s += `<path d="M2 ${y} h126" stroke="#D49E61" stroke-width="0.6"/>`
    for (let x = 14 + (row % 2) * 18; x < 128; x += 36) s += `<path d="M${x} ${y} v8" stroke="#D49E61" stroke-width="0.6"/>`
  }
  return s
}

const badge = (x: number, y: number, n: number, fill = '#FFFFFF', ink = INK) =>
  `<rect x="${x}" y="${y}" width="9" height="9" rx="2" fill="${fill}" stroke="${FRAME}" stroke-width="0.8"/>` +
  `<text x="${x + 4.5}" y="${y + 6.8}" ${FONT} font-size="6.5" fill="${ink}">${n}</text>`

// Một bàn làm việc (toạ độ riêng 60×30): ghế, bàn gỗ, màn hình, bàn phím, ly cà phê
const desk = (r: Resident | undefined, i: number) => {
  const on = r?.isWorking ?? false
  let s =
    `<rect x="18" y="2" width="22" height="13" rx="4" fill="#5B6378" stroke="${FRAME}" stroke-width="0.8"/>` +
    `<rect x="0" y="13" width="60" height="17" rx="1.5" fill="#B9814F" stroke="${FRAME}" stroke-width="1"/>` +
    `<rect x="0" y="26" width="60" height="4" fill="#9A6A3E"/>` +
    `<rect x="43" y="3" width="15" height="12" rx="1" fill="#2E3440" stroke="${FRAME}" stroke-width="0.8"/>` +
    `<rect x="49" y="15" width="3" height="2" fill="#2E3440"/>` +
    `<rect x="4" y="16" width="6" height="5" rx="1" fill="#FFFFFF" stroke="${FRAME}" stroke-width="0.6"/>`

  if (on) {
    s +=
      // màn hình sáng, code chạy
      `<rect x="45" y="5" width="9" height="1.3" fill="#7EE787"><animate attributeName="width" values="3;9;3" dur="1.4s" repeatCount="indefinite"/></rect>` +
      `<rect x="45" y="8" width="6" height="1.3" fill="#79C0FF"/>` +
      `<rect x="45" y="11" width="8" height="1.3" fill="#D2A8FF"><animate attributeName="width" values="8;2;8" dur="1.1s" repeatCount="indefinite"/></rect>` +
      // con claude ngồi ghế, gõ phím
      `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 0.7;0 0" dur="0.5s" begin="${(i * 0.15).toFixed(2)}s" repeatCount="indefinite"/>` +
      `<rect x="21" y="1" width="16" height="13" rx="2" fill="${ORANGE}"/>` +
      `<rect x="25" y="5" width="2" height="2.6" fill="${INK}"/><rect x="31" y="5" width="2" height="2.6" fill="${INK}"/>` +
      `<rect x="18" y="10" width="3" height="4" rx="1" fill="${ORANGE}"/><rect x="37" y="10" width="3" height="4" rx="1" fill="${ORANGE}"/></g>` +
      `<rect x="20" y="18" width="18" height="4" rx="0.8" fill="#FFFFFF" stroke="${FRAME}" stroke-width="0.6"/>` +
      // bong bóng "..."
      `<rect x="33" y="-6" width="16" height="8" rx="3" fill="#FFFFFF" stroke="${FRAME}" stroke-width="0.8"/>` +
      [0, 1, 2]
        .map(d => `<circle cx="${37 + d * 4}" cy="-2" r="0.9" fill="${INK}"><animate attributeName="opacity" values="0.2;1;0.2" dur="1.2s" begin="${(d * 0.3).toFixed(1)}s" repeatCount="indefinite"/></circle>`)
        .join('') +
      badge(7, 3, i + 1)
  } else {
    s += `<rect x="20" y="18" width="18" height="4" rx="0.8" fill="#E9E9EE" stroke="${FRAME}" stroke-width="0.6"/>`
  }
  if (r && !r.isWorking) {
    // xong việc: để lại bảng số token trên bàn
    s +=
      `<rect x="10" y="14" width="34" height="13" rx="3" fill="#8957E5" stroke="${FRAME}" stroke-width="0.8"/>` +
      `<text x="27" y="23.6" ${FONT} font-size="9" fill="#FFFFFF">${k(r.tokens)}</text>`
  }
  return s
}

// Một giường dọc (toạ độ riêng 22×38): gối + chăn màu; con claude ngủ thò đầu ra, chữ z bay
const bed = (isAsleep: boolean, i: number) => {
  const color = BEDS[i % BEDS.length]!
  let s =
    `<rect x="0" y="0" width="22" height="38" rx="5" fill="${color}" stroke="${FRAME}" stroke-width="1"/>` +
    `<rect x="3" y="3" width="16" height="9" rx="3.5" fill="#FFFFFF" opacity="0.85" stroke="${FRAME}" stroke-width="0.6"/>`
  if (isAsleep) {
    const d = (i * 0.37).toFixed(2)
    s +=
      `<rect x="5" y="3" width="12" height="10" rx="2" fill="${ORANGE}" stroke="${FRAME}" stroke-width="0.6"/>` +
      `<path d="M7 8 h2.6 M12.4 8 h2.6" stroke="${INK}" stroke-width="0.9" stroke-linecap="round"/>` +
      `<text x="20" y="2" ${FONT} font-size="6" fill="#8A93C9">z` +
      `<animate attributeName="y" values="4;-5" dur="2.2s" begin="${d}s" repeatCount="indefinite"/>` +
      `<animate attributeName="opacity" values="0;1;0" dur="2.2s" begin="${d}s" repeatCount="indefinite"/></text>`
  }
  // chăn: có người thì phồng, giường trống thì phẳng
  s += isAsleep
    ? `<rect x="0" y="12" width="22" height="26" rx="5" fill="${color}" stroke="${FRAME}" stroke-width="1"/>` +
      `<path d="M3 16 h16" stroke="#FFFFFF" stroke-width="0.8" opacity="0.5"/>` +
      badge(6.5, 22, i + 1, '#3FB950', '#FFFFFF')
    : `<rect x="1.5" y="14" width="19" height="22" rx="4" fill="#FFFFFF" opacity="0.35"/>`
  return s
}

export const house = (residents: Resident[]) => {
  const working = residents.filter(r => r.isWorking).length
  let s =
    `<rect x="1" y="1" width="218" height="158" rx="6" fill="#F6ECDD" stroke="${FRAME}" stroke-width="2"/>` +
    floor() +
    header(working, 6 - working) +
    `<rect x="128" y="18" width="3" height="140" fill="${FRAME}"/>` +
    // phòng ngủ: viền xanh, thảm hồng
    `<rect x="133" y="20" width="83" height="136" rx="5" fill="#E4F2E7" stroke="#3FB950" stroke-width="1.3"/>` +
    `<rect x="136" y="23" width="77" height="130" rx="8" fill="#F6D9C9"/>`

  for (let i = 0; i < 6; i++) {
    const r = residents[i]
    // bàn: 3 hàng × 2
    s += `<g transform="translate(${7 + (i % 2) * 62} ${28 + Math.floor(i / 2) * 44}) scale(${DESK_SCALE})">${desk(r, i)}</g>`
    // giường: 3 hàng × 2; con số i ngủ ở đây trừ khi đang làm
    s += `<g transform="translate(${148 + (i % 2) * 30} ${27 + Math.floor(i / 2) * 42}) scale(${BED_SCALE})">${bed(!r?.isWorking, i)}</g>`
  }
  return s
}

// SVG đứng riêng (cho widget): co giãn theo khung, giữ tỉ lệ
export const houseSvg = (residents: Resident[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HOUSE_W} ${HOUSE_H}" width="100%" height="100%">${house(residents)}</svg>`
