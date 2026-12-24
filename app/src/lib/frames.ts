/** ゲームの乱数は1秒に30フレーム進む */
export const FPS = 30

const UNITS: [name: string, frames: number][] = [
  ["d", 86400 * FPS],
  ["h", 3600 * FPS],
  ["m", 60 * FPS],
  ["s", FPS],
  ["f", 1],
]

/** ゲームを始めてからの時間（20m 00s 08f）。0 の上の単位は省き、先頭より後ろは2桁にそろえる */
export function frameTime(frame: number): string {
  const first = UNITS.findIndex(([, size]) => frame >= size)
  const parts = UNITS.map(([name, size], i) => [Math.floor((i === 0 ? frame : frame % UNITS[i - 1][1]) / size), name] as const)
  return parts
    .slice(first < 0 ? -1 : first)
    .map(([n, name], i) => `${i === 0 ? n : String(n).padStart(2, "0")}${name}`)
    .join(" ")
}

/** フレーム数の目安にする、おおまかな長さ（約4日分）。「28分分」にならないように、分だけは「間」を付ける */
export function roughSpan(frames: number): string {
  const time = roughTime(frames)
  return time + (time.endsWith("分") ? "間" : "分")
}

/** 範囲の目安にする、おおまかな時間 */
export function roughTime(frame: number): string {
  const s = frame / FPS
  if (s < 1) return "0秒"
  if (s < 60) return `約${Math.round(s)}秒`
  if (s < 3600) return `約${Math.round(s / 60)}分`
  if (s < 86400) return `約${Math.round(s / 3600)}時間`
  return `約${Math.round(s / 86400)}日`
}
