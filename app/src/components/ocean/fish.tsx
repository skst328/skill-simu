import { type CSSProperties, useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"

// 魚影の形。どれも右向きに描き、左向きに泳ぐときは左右を反転する。
// 重なった部分が濃くならないように、1つの形は1本の path にまとめる
const SHAPES = {
  fish: {
    viewBox: "0 0 40 16",
    d: "M0 1 L11 7 Q20 1 31 3 Q38 5 40 8 Q38 11 31 13 Q20 15 11 9 L0 15 L4 8 Z",
  },
  shark: {
    viewBox: "0 0 120 40",
    d: "M2 4 L22 19 Q40 11 58 11 L66 0 L72 11 Q100 12 120 20 Q104 26 82 27 L62 38 L68 27 Q40 29 22 21 L6 34 L12 20 Z",
  },
  ray: {
    // 斜め上から見た形。奥のひれ（上）を手前より小さくする
    viewBox: "0 0 107 100",
    d: "M96 43 Q101 40 106 42 Q102 45 98 46 L98 52 Q102 53 106 57 Q100 58 95 56 Q85 60 74 74 Q60 92 38 99 Q50 80 44 66 Q40 57 31 52 Q16 48 1 52 Q16 46 31 47.5 Q40 44 47 36 Q54 26 46 12 Q66 17 76 29 Q85 39 96 43 Z",
  },
} as const

type ShapeName = keyof typeof SHAPES

/** 尾を1往復振る時間（秒） */
const SWIM_SEC = 2.8
const SWIM_STEPS = 16

/**
 * サメの泳ぎの1コマ（t は 0〜1 で1往復）。頭から尾へ波を送り、尾に近いほど大きく振る。
 * 横に振った尾は奥行きの向きに倒れて短く見えるので、尾びれは前後にも縮める
 */
function swimFrame(t: number): string {
  const phase = t * 2 * Math.PI
  return SHAPES.shark.d.replace(/([\d.]+) ([\d.]+)/g, (_, px, py) => {
    const x = +px
    const back = 1 - x / 120
    const y = +py + (0.3 + 3.7 * back ** 3) * Math.sin(phase - (1 - back) * 5.2)
    const root = 24
    const short = 0.82 + 0.18 * Math.cos(phase * 2)
    return `${(x < root ? root - (root - x) * short : x).toFixed(1)} ${y.toFixed(1)}`
  })
}
const SWIM = Array.from({ length: SWIM_STEPS + 1 }, (_, i) => swimFrame(i / SWIM_STEPS)).join(";")

/** 画面を1回横切る影。school なら群れ */
type Shadow = {
  id: number
  kind: "single" | "school" | "shark" | "ray"
  shape: ShapeName
  /** 1匹の幅（px） */
  width: number
  /** 画面の上からの位置（画面の高さに対する割合） */
  top: number
  /** 横切るのにかかる時間（ms） */
  duration: number
  /** 横切るあいだに上下へずれる量（px） */
  drift: number
  toLeft: boolean
  /** ぼかし（px）。大きい影ほど深くにいるように強くぼかす */
  blur: number
  opacity: number
  /** 群れの1匹ずつの位置（群れの左上からの px）と揺れのずれ */
  members: { x: number; y: number; scale: number; delay: number }[]
}

const rand = (min: number, max: number) => min + Math.random() * (max - min)

let nextId = 0

// 群れが広がる範囲（px）
const SCHOOL_W = 160
const SCHOOL_H = 70

function makeShadow(kind: Shadow["kind"]): Shadow {
  const toLeft = Math.random() < 0.5
  const base = { id: nextId++, kind, toLeft, top: rand(0.08, 0.85), drift: rand(-50, 50) }
  if (kind === "shark" || kind === "ray") {
    return { ...base, shape: kind, width: rand(220, 340), duration: kind === "shark" ? rand(17000, 24000) : rand(26000, 36000), blur: 2, opacity: 0.8, members: [{ x: 0, y: 0, scale: 1, delay: 0 }] }
  }
  if (kind === "school") {
    const count = Math.round(rand(10, 18))
    const members = Array.from({ length: count }, () => ({ x: rand(0, SCHOOL_W), y: rand(0, SCHOOL_H), scale: rand(0.8, 1.15), delay: rand(0, 1.6) }))
    return { ...base, shape: "fish", width: rand(14, 20), duration: rand(14000, 20000), blur: 1.5, opacity: 0.9, members }
  }
  const width = rand(22, 46)
  return {
    ...base,
    shape: "fish",
    width,
    duration: rand(9000, 15000),
    // 小さい魚ほど遠くにいるように、薄く、少しぼかす
    blur: width < 30 ? 1.5 : 0.5,
    opacity: width < 30 ? 0.6 : 1,
    members: [{ x: 0, y: 0, scale: 1, delay: 0 }],
  }
}

/** ゆるく上下に曲がりながら横切る道筋。体は進む向きに傾ける */
function curve(from: number, to: number, drift: number): Keyframe[] {
  const steps = 24
  // 狭い画面でも体が傾きすぎないように、曲がる幅は横切る距離に合わせる
  const wave = Math.abs(to - from) * 0.01
  const at = (p: number) => ({ x: from + (to - from) * p, y: drift * p + wave * Math.sin(p * 3 * Math.PI) })
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = i / steps
    const { x, y } = at(p)
    const a = at(p - 0.01)
    const b = at(p + 0.01)
    const tilt = Math.atan((b.y - a.y) / (b.x - a.x))
    return { transform: `translate(${x}px, ${y}px) rotate(${tilt}rad)` }
  })
}

function ShadowView({ s, onDone }: { s: Shadow; onDone: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // 影全体の幅だけ画面の外から入り、反対側の外へ抜ける
    const span = el.offsetWidth
    const left = -span
    const right = window.innerWidth
    const [from, to] = s.toLeft ? [right, left] : [left, right]
    const anim = el.animate(s.shape === "shark" ? curve(from, to, s.drift) : [{ transform: `translate(${from}px, 0)` }, { transform: `translate(${to}px, ${s.drift}px)` }], {
      duration: s.duration,
      easing: "linear",
    })
    anim.onfinish = () => onDone(s.id)
    return () => anim.cancel()
  }, [s, onDone])
  const shape = SHAPES[s.shape]
  return (
    <div
      ref={ref}
      className="absolute left-0"
      style={{ top: `${s.top * 100}%`, transform: "translate(-9999px, 0)", filter: `blur(${s.blur}px)`, opacity: s.opacity }}
    >
      <div
        className="relative"
        style={{
          transform: s.toLeft ? "scaleX(-1)" : undefined,
          // 群れは1匹ずつを重ねて置くので、群れ全体の大きさを先に決めておく
          ...(s.kind === "school" && { width: SCHOOL_W + s.width * 1.2, height: SCHOOL_H + s.width }),
        }}
      >
        {s.members.map((m, i) => (
          <svg
            key={i}
            viewBox={shape.viewBox}
            // 振った尾が枠の外に出ても切れないようにする
            className={cn("overflow-visible", s.kind === "school" ? "absolute" : "block", s.shape !== "shark" && "fish-wobble")}
            style={
              {
                width: s.width * m.scale,
                left: m.x,
                top: m.y,
                color: "var(--fish)",
                "--wobble-dur": s.kind === "ray" ? "4s" : "1.4s",
                "--wobble-delay": `-${m.delay}s`,
              } as CSSProperties
            }
          >
            <path d={shape.d} fill="currentColor" className={s.shape === "ray" ? "ray-flap" : undefined}>
              {s.shape === "shark" && <animate attributeName="d" values={SWIM} dur={`${SWIM_SEC}s`} repeatCount="indefinite" />}
            </path>
          </svg>
        ))}
      </div>
    </div>
  )
}

// 次の影を出すまでの間隔（ms）
const INTERVAL: Record<Shadow["kind"], [number, number]> = {
  single: [3000, 8000],
  school: [60000, 120000],
  shark: [60000, 120000],
  ray: [300000, 600000],
}

/** ときどき画面を横切る魚影。小魚は数秒おきに、魚群とサメはたまに、エイはまれに通る。親要素に relative と overflow-hidden が必要 */
export function FishShadows() {
  const [shadows, setShadows] = useState<Shadow[]>([])
  const [onDone] = useState(() => (id: number) => setShadows((list) => list.filter((s) => s.id !== id)))
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timers: Partial<Record<Shadow["kind"], number>> = {}
    const schedule = (kind: Shadow["kind"]) => {
      const [min, max] = INTERVAL[kind]
      timers[kind] = window.setTimeout(() => {
        // タブが裏にあるあいだは出さない
        if (!document.hidden) setShadows((list) => [...list, makeShadow(kind)])
        schedule(kind)
      }, rand(min, max))
    }
    schedule("single")
    schedule("school")
    schedule("shark")
    schedule("ray")
    return () => Object.values(timers).forEach((t) => window.clearTimeout(t))
  }, [])
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {shadows.map((s) => (
        <ShadowView key={s.id} s={s} onDone={onDone} />
      ))}
    </div>
  )
}
