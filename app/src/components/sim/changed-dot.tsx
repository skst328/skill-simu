import { cn } from "@/lib/utils"

/**
 * 結果を出したあとに条件が変わったことを知らせる丸。ボタンの文字の右に置く。色は文字色。
 * centered なら、丸の幅（8px）と手前のすき間（6px）を打ち消して、丸が出ても中央の文字が動かないようにする
 */
export function ChangedDot({ centered, className }: { centered?: boolean; className?: string }) {
  return <span role="img" aria-label="条件の変更あり" title="条件の変更あり" className={cn("size-2 shrink-0 rounded-full bg-current", centered && "-mr-3.5", className)} />
}
