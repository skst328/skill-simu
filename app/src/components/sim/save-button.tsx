import { Heart } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** 保存先ごとの名前とアイコン。どこに入るかが形で分かるように変える */
const PLACES = {
  mysets: { name: "マイセット", Icon: Bookmark },
  wishes: { name: "ウィッシュリスト", Icon: Heart },
}

interface Props {
  to: keyof typeof PLACES
  saved: boolean
  /** 付け外しするのが組みたいスキルだけで、護石はウィッシュリストに残るか */
  shared?: boolean
  onClick: () => void
  disabled?: boolean
  className?: string
}

/** 押すと保存し、もう一度押すと外すボタン */
export function SaveButton({ to, saved, shared, onClick, disabled, className }: Props) {
  const { name, Icon } = PLACES[to]
  const label = shared ? `組みたいスキルを${saved ? "削除" : "追加"}` : saved ? `${name}から削除` : `${name}に保存`
  return (
    <Button
      variant="outline"
      size="icon-sm"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={saved}
      title={label}
      className={cn(saved || shared ? "text-primary" : "text-muted-foreground", className)}
    >
      <Icon fill={saved ? "currentColor" : "none"} />
    </Button>
  )
}

/** しおり。小さくても形が分かるように、下の切れ込みを深くとる */
export function Bookmark({ fill = "none", className }: { fill?: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={2} strokeLinejoin="miter" className={className}>
      <path d="M5.5 2.5h13v19L12 14.5l-6.5 7z" />
    </svg>
  )
}
