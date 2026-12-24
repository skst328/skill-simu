import { ChevronsLeft, ChevronsRight } from "lucide-react"

import { cn } from "@/lib/utils"
import { ChangedDot } from "./changed-dot"

/**
 * 条件欄の開閉の帯。条件欄の右端につなげて縦に細く置き（背景と枠線を条件欄とそろえ、境目は細い線だけにする）、
 * 閉じたあとは帯だけを画面の左端に残して、そこから開けるようにする。
 * 矢印は二重の山形。
 * マウスを乗せたときは帯の背景を濃くし、矢印を開閉する向きへ少し動かす（押せることと、押すとどちらへ動くかを示す）。
 * 横に並べる幅（lg）がないときは出さない
 */
export function PanelHandle({ open, changed, onToggle }: { open: boolean; changed: boolean; onToggle: () => void }) {
  const label = open ? "条件の折りたたみ" : "条件の表示"
  const Icon = open ? ChevronsLeft : ChevronsRight
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={open}
      title={label}
      className={cn(
        "group relative hidden h-full w-5 shrink-0 place-items-center glass border text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground lg:grid",
        open ? "rounded-r-2xl border-l-border/50" : "rounded-2xl",
      )}
    >
      {/* 矢印は帯より十分小さくする */}
      <Icon className="size-3.5 group-hover:animate-nudge" strokeWidth={2.25} style={{ "--nudge": open ? "-2px" : "2px" } as React.CSSProperties} />
      {/* 開いているときは、条件欄の検索ボタンに出る */}
      {changed && !open && <ChangedDot className="absolute top-[calc(50%+1rem)] text-primary" />}
    </button>
  )
}
