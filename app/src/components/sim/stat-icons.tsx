import { ELEMENT_LABEL } from "@/lib/labels"
import type { Element, Result } from "@/lib/solver/types"
import { ELEMENTS } from "@/lib/solver/types"
import { cn } from "@/lib/utils"

/**
 * 耐性のアイコン。直線と鋭い角だけで描いた塗りの形にそろえる。
 * 炎（中に穴）、しずく、稲妻、氷の結晶3本、龍（2本の歯の U 字に柄を付けた形）
 */
const PATH: Record<Element, string> = {
  fire: "M12 1.5L16 8.5L18 6.5L20.5 14L17.5 20.5L12 22.5L6.5 20.5L3.5 14L6.5 8L9 11.5Z M12 12.5L14.8 17L13.6 20.5H10.4L9.2 17Z",
  water: "M12 1L18.6 12.6L17.4 18.8L12 22.8L6.6 18.8L5.4 12.6Z",
  thunder: "M15 1L4 14H10.6L8.4 23L20 9H13.6Z",
  ice: "M12 1.5L15 5V19L12 22.5L9 19V5Z M2.5 9.5L6.2 8.3L7.8 12.3V19.5L5.4 20.8L3.4 16.2Z M21.5 9.5L17.8 8.3L16.2 12.3V19.5L18.6 20.8L20.6 16.2Z",
  dragon: "M2.5 1.5L7.5 3.5V10L9.5 12.5H14.5L16.5 10V3.5L21.5 1.5V11.5L17.5 16.5L14 17.5V23H10V17.5L6.5 16.5L2.5 11.5Z",
}

// 色はアイコンだけに付ける。数字は普通の文字色のまま。
// 属性の色相は残しつつ彩度を落として、青を基調にした画面から浮かないようにする。雷は暗いと茶色に見えるので明るめにする
const COLOR: Record<Element, string> = {
  fire: "text-[oklch(0.62_0.1_30)] dark:text-[oklch(0.78_0.09_30)]",
  water: "text-[oklch(0.62_0.09_235)] dark:text-[oklch(0.78_0.09_235)]",
  thunder: "text-[oklch(0.72_0.12_88)] dark:text-[oklch(0.82_0.1_88)]",
  ice: "text-[oklch(0.62_0.09_200)] dark:text-[oklch(0.78_0.09_200)]",
  dragon: "text-[oklch(0.62_0.09_300)] dark:text-[oklch(0.78_0.09_300)]",
}

export function ElementIcon({ element, className }: { element: Element; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn("size-4 shrink-0", COLOR[element], className)}
      role="img"
      aria-label={`${ELEMENT_LABEL[element]}耐性`}
    >
      <path fillRule="evenodd" d={PATH[element]} />
    </svg>
  )
}

/** 5属性の耐性（アイコンと数字） */
export function Resists({ result: r }: { result: Pick<Result, "resist"> }) {
  return (
    <span className="flex gap-2.5 tabular-nums">
      {ELEMENTS.map((e) => (
        <span key={e} className="flex items-center gap-1">
          <ElementIcon element={e} className="size-3.5" />
          <span className="w-[3ch]">{r.resist[e]}</span>
        </span>
      ))}
    </span>
  )
}

/**
 * 防御力のアイコン。上が四角く下を斜めに落として底を平らにした盾に、
 * 上が半円で下が平らな青いアーチをはめた形（アーチの周りは細くくり抜いて縁取りに見せる）。
 * 盾は落ち着いた灰青、アーチは彩度を落とした青にする
 */
export function DefenseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4 shrink-0", className)} role="img" aria-label="防御力">
      <path
        fill="currentColor"
        fillRule="evenodd"
        className="text-[oklch(0.55_0.035_250)] dark:text-[oklch(0.78_0.03_250)]"
        d="M3 2H21V16L17.5 22H6.5L3 16Z M5.8 17.5V11.1A6.2 6.2 0 0 1 18.2 11.1V17.5Z"
      />
      <path fill="currentColor" className="text-[oklch(0.62_0.1_240)] dark:text-[oklch(0.78_0.09_240)]" d="M7.4 16.1V11.1A4.6 4.6 0 0 1 16.6 11.1V16.1Z" />
    </svg>
  )
}

/** 胴の鎧のアイコン。四角い肩当て、くびれた胴、裾の広い帯を線で描く。CharmIcon と並べて使う */
export function ArmorIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M2.5 2.5H8V8H2.5zM16 2.5h5.5V8H16z" />
      <path d="M8 5.5h8M4.8 8v5.4l1.7 1v2.8M19.2 8v5.4l-1.7 1v2.8" />
      <path d="M5.5 17.2h13l2 4.3h-17z" />
    </svg>
  )
}

/** 護石のアイコン。ギザギザの蓋が付いた玉に、輪にして右へ垂らした紐を付ける。ArmorIcon と並べて使う */
export function CharmIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M8.5 8V5.5a3 3 0 0 1 3-3H18A3.5 3.5 0 0 1 21.5 6v8h-4V8.5a2 2 0 0 0-2-2h-7" />
      <path d="M3.6 11.5a6 6 0 0 1 9.8 0" />
      <path
        fill="currentColor"
        strokeWidth={1}
        d="M2.7 14.3 5.2 15.8 6.9 13.3 8.5 15.8 10.1 13.3 11.8 15.8 14.3 14.3A6 6 0 1 1 2.7 14.3Z"
      />
    </svg>
  )
}
