import { useEffect, useRef, useState } from "react"

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** 1回の差し込み。何本かの光の筋が、同じ向きに傾いて並ぶ */
type Rays = {
  id: number
  /** 光の筋が始まる位置（画面の幅に対する割合） */
  left: number
  /** 傾き（度）。プラスなら右下へ */
  angle: number
  beams: { x: number; width: number; length: number; strength: number }[]
}

let nextId = 0

function makeRays(): Rays {
  const count = Math.round(rand(3, 6))
  return {
    id: nextId++,
    left: rand(0.1, 0.7),
    angle: rand(12, 28) * (Math.random() < 0.5 ? -1 : 1),
    beams: Array.from({ length: count }, () => ({
      x: rand(0, 260),
      width: rand(24, 90),
      length: rand(0.6, 1.1),
      strength: rand(0.5, 1),
    })),
  }
}

function RaysView({ r, onDone }: { r: Rays; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // ふわっと明るくなって、少し横に流れながら消える
    const anim = el.animate(
      [
        { opacity: 0, transform: "translateX(0)" },
        { opacity: 1, offset: 0.35 },
        { opacity: 1, offset: 0.6 },
        { opacity: 0, transform: "translateX(40px)" },
      ],
      { duration: rand(9000, 14000), easing: "ease-in-out" },
    )
    anim.onfinish = onDone
    return () => anim.cancel()
  }, [r, onDone])
  return (
    <div ref={ref} className="absolute top-0" style={{ left: `${r.left * 100}%`, opacity: 0 }}>
      {r.beams.map((b, i) => (
        <div
          key={i}
          className="absolute top-[-10vh] origin-top"
          style={{
            left: b.x,
            width: b.width,
            height: `${b.length * 110}vh`,
            transform: `rotate(${-r.angle}deg)`,
            opacity: b.strength,
            background: "linear-gradient(to bottom, var(--ray), transparent)",
            filter: "blur(6px)",
          }}
        />
      ))}
    </div>
  )
}

// 次に光が差し込むまでの間隔（ms）
const INTERVAL: [number, number] = [20000, 45000]

/** ときどき水面から差し込む光の筋。親要素に relative と overflow-hidden が必要 */
export function LightRays() {
  const [rays, setRays] = useState<Rays | null>(null)
  const [onDone] = useState(() => () => setRays(null))
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let timer = 0
    const schedule = () => {
      timer = window.setTimeout(() => {
        // タブが裏にあるあいだは出さない。前の光が消えきる前なら、今回は見送る
        if (!document.hidden) setRays((cur) => cur ?? makeRays())
        schedule()
      }, rand(...INTERVAL))
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {rays && <RaysView key={rays.id} r={rays} onDone={onDone} />}
    </div>
  )
}
