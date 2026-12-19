import type { CSSProperties } from "react"

// 泡の位置・大きさ・速さ。毎回同じ見た目になるように固定値で持つ
// popY がある泡は、その高さで弾ける。周期がばらばらなので、ときどきどこかで弾けて見える
type Bubble = { left: string; size: number; dur: number; delay: number; sway: number; popY?: string }
const BUBBLES: Bubble[] = [
  { left: "6%", size: 10, dur: 16, delay: 0, sway: 10 },
  { left: "14%", size: 18, dur: 22, delay: 6, sway: -14, popY: "-55vh" },
  { left: "27%", size: 8, dur: 13, delay: 3, sway: 8 },
  { left: "41%", size: 14, dur: 19, delay: 10, sway: 16, popY: "-72vh" },
  { left: "58%", size: 6, dur: 12, delay: 1, sway: -8 },
  { left: "66%", size: 22, dur: 26, delay: 8, sway: 12, popY: "-45vh" },
  { left: "78%", size: 9, dur: 15, delay: 4, sway: -10 },
  { left: "88%", size: 16, dur: 21, delay: 12, sway: 14 },
  { left: "94%", size: 7, dur: 14, delay: 7, sway: -6 },
]

// 弾けたときに飛ぶしぶきの向き（泡の大きさに対する倍率）
const DROPS = [
  [-1.1, -0.9],
  [1.2, -0.7],
  [-0.8, 0.9],
  [1, 1],
] as const

/** 下から昇る泡。親要素に relative と overflow-hidden が必要 */
export function Bubbles() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {BUBBLES.map((b, i) => {
        // 横の揺れは外側の列ごと動かし、中の泡は昇るだけにする
        const sway = {
          left: b.left,
          "--sway": `${b.sway}px`,
          "--sway-dur": `${b.dur / 5}s`,
          "--delay": `-${b.delay}s`,
        } as CSSProperties
        const style = {
          width: b.size,
          height: b.size,
          "--dur": `${b.dur}s`,
          "--delay": `-${b.delay}s`,
          "--pop-y": b.popY,
        } as CSSProperties
        return (
          <span key={i} className="bubble-sway" style={sway}>
            {b.popY ? (
              <span className="bubble-pop" style={style}>
                <span className="bubble-pop-body" />
                <span className="bubble-pop-ring" />
                {DROPS.map(([x, y], j) => (
                  <span
                    key={j}
                    className="bubble-pop-drop"
                    style={{ "--dx": `${x * b.size}px`, "--dy": `${y * b.size}px` } as CSSProperties}
                  />
                ))}
              </span>
            ) : (
              <span className="bubble" style={style} />
            )}
          </span>
        )
      })}
    </div>
  )
}

/** 水面から差し込む揺らめく光 */
export function Caustics() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] overflow-hidden">
      <div className="caustics absolute -inset-16 opacity-80" />
    </div>
  )
}

/** セクションの区切りの波線 */
export function WaveDivider({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 40"
      preserveAspectRatio="none"
      className={`h-6 w-full text-primary ${className}`}
    >
      <path
        d="M0 20 C 100 0, 200 40, 300 20 S 500 0, 600 20 S 800 40, 900 20 S 1100 0, 1200 20"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <path
        d="M0 28 C 120 12, 240 44, 360 28 S 600 12, 720 28 S 960 44, 1080 28 S 1180 20, 1200 24"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.15"
        strokeWidth="1"
      />
    </svg>
  )
}
