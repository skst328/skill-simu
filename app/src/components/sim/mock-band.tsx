import { TriangleAlert } from "lucide-react"

/** 中身が仮のものだと知らせる帯 */
export function MockBand() {
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm font-bold text-destructive">
      <TriangleAlert className="size-4 shrink-0" />
      モック（結果はダミー）
    </div>
  )
}
