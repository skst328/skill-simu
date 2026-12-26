import { cn } from "@/lib/utils"

/**
 * 結果を出したあとに条件が変わったことを知らせる丸。アイコンがあれば右上に重ね（MarkedIcon）、なければ文字の右に置く。
 * centered なら、丸の幅（8px）と手前のすき間（6px）を打ち消して、丸が出ても中央の文字が動かないようにする
 */
export function ChangedDot({ centered, className }: { centered?: boolean; className?: string }) {
  return <span role="img" aria-label="条件の変更あり" title="条件の変更あり" className={cn("size-2 shrink-0 rounded-full bg-notice", centered && "-mr-3.5", className)} />
}

/** アイコン。changed なら右上に印を重ねる。dotClassName には、アイコンの線と離して見せる縁取り（背景と同じ色の ring）を渡す */
export function MarkedIcon({ changed, dotClassName, children }: { changed: boolean; dotClassName: string; children: React.ReactNode }) {
  return (
    <span className="relative grid shrink-0">
      {children}
      {changed && <ChangedDot className={cn("absolute -top-1.5 -right-1 ring-1", dotClassName)} />}
    </span>
  )
}
