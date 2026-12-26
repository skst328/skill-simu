import { useEffect, useState } from "react"

import { Wordmark } from "@/components/ocean/wordmark"
import { cn } from "@/lib/utils"

/** 押してから検索に切り替えるまでの時間（ms）。この間にホームを薄くして消す */
const LEAVE = 400

/** ホーム画面。どこを押しても検索に進む */
export function HomePage({ version, credit, onStart }: { version: string; credit: React.ReactNode; onStart: () => void }) {
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onStart, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : LEAVE)
    return () => clearTimeout(timer)
    // onStart は描くたびに変わるので、待ち時間を数え直さないように外す
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving])
  return (
    <main className={cn("relative z-10 grid min-h-svh place-items-center transition-opacity ease-in motion-reduce:transition-none", leaving && "opacity-0")} style={{ transitionDuration: `${LEAVE}ms` }}>
      <button
        type="button"
        aria-label="検索を開始"
        disabled={leaving}
        onClick={() => setLeaving(true)}
        className="absolute inset-0 cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      />
      {/* 押したことは、後ろのボタンが受け取る */}
      <div className="pointer-events-none flex animate-in flex-col items-center px-6 text-center duration-700 fade-in motion-reduce:animate-none">
        <h1>
          <Wordmark className="w-[min(18rem,80vw)] sm:w-md" />
        </h1>
        <p className="mt-5 text-lg font-semibold">MHXX スキルシミュレータ</p>
        <p className="mt-1 text-base text-muted-foreground">海のシミュレータではありません</p>
        <p className="mt-6 text-xl text-muted-foreground tabular-nums">v{version}</p>
        <p className="mt-16 text-base text-primary motion-safe:animate-pulse">
          <span className="pointer-fine:hidden">タップで開始</span>
          <span className="hidden pointer-fine:inline">クリックで開始</span>
        </p>
      </div>
      <p className="absolute bottom-6 text-sm text-muted-foreground">{credit}</p>
    </main>
  )
}
