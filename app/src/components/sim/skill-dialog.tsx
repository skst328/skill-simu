import { Check, Search, Star } from "lucide-react"
import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { searchRows, type SkillRowOption } from "@/lib/catalog"
import { useFavorites } from "@/lib/favorites"
import { cn } from "@/lib/utils"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 系統 → 選んだスキル名 */
  value: Record<string, string>
  onChange: (v: Record<string, string>) => void
}

/**
 * スキルを選ぶポップアップ。レベルのあるスキルは1行にまとめ、右のボタンでレベルを選ぶ（見切り ［+1］［+2］［+3］）。
 * 選んだ内容はその場で検索条件に入る
 */
export function SkillDialog({ open, onOpenChange, value, onChange }: Props) {
  const [query, setQuery] = useState("")
  const popupRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // 開き直しても、前に見ていたタブのままにする（お気に入りから選ぶ人は毎回そこから選ぶので）
  const [tab, setTab] = useState<"all" | "favorites">("all")
  const [favorites, toggleFavorite] = useFavorites()
  // 開くたびに絞り込みを空に戻す
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setQuery("")
  }

  const count = Object.keys(value).length
  const set = (system: string, name: string | null) => {
    const next = { ...value }
    if (name) next[system] = name
    else delete next[system]
    onChange(next)
  }

  // 絞り込みは、開いているタブの一覧にかける
  const found = searchRows(query)
  const list = tab === "favorites" ? found.filter((o) => favorites.includes(o.key)) : found
  const row = (o: SkillRowOption) => (
    <SkillRow
      key={o.key}
      option={o}
      selected={value[o.system]}
      // スキルごとに分けた行（気絶確率半減 / 気絶無効）は同じ系統なので、選べるのはどれか1つ（選ぶと入れ替わる）
      onChange={(n) => set(o.system, n)}
      favorite={favorites.includes(o.key)}
      onToggleFavorite={() => toggleFavorite(o.key)}
    />
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={popupRef}
        // マウスのある端末では、すぐ打てるよう入力欄にフォーカスを置く。タッチの端末では、いきなりキーボードが開かないように置かない
        initialFocus={() => (matchMedia("(pointer: fine)").matches ? inputRef.current : popupRef.current)}
        className="flex h-[min(44rem,calc(100svh-2rem))] flex-col gap-0 p-0 sm:max-w-xl"
      >
        <div className="space-y-3 border-b p-4">
          <DialogTitle>スキル</DialogTitle>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={inputRef}
              placeholder="スキル名で絞り込み（例: 見切り）"
              className="pl-8"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div role="tablist" className="flex gap-1">
            {(
              [
                ["all", "すべて"],
                ["favorites", `お気に入り ${favorites.length}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "h-8 rounded-md border px-3 text-sm tabular-nums hover:bg-accent",
                  tab === key && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                )}
              >
                {key === "favorites" && <Star className="mr-1 inline size-3.5 -translate-y-px" fill="currentColor" />}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* タブを切り替えたら一覧の先頭から見せる */}
        <div key={tab} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {list.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">
              {tab === "favorites" && favorites.length === 0 ? "☆ を押すと、お気に入りに登録できます" : "見つかりません"}
            </p>
          )}
          <div className="divide-y">{list.map(row)}</div>
        </div>

        <div className="flex items-center gap-3 border-t p-3">
          <span className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{count}</span> 件選択中
          </span>
          {count > 0 && (
            <button type="button" onClick={() => onChange({})} className="text-xs text-muted-foreground hover:text-foreground">
              すべて外す
            </button>
          )}
          <Button className="ml-auto" onClick={() => onOpenChange(false)}>
            <Check />
            完了
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** 1行。チェックを入れると一番上のレベルを選ぶ。レベルは右のボタンで選ぶ（攻撃力UP ［小］［中］［大］） */
function SkillRow({
  option,
  selected,
  onChange,
  favorite,
  onToggleFavorite,
}: {
  option: SkillRowOption
  selected: string | undefined
  onChange: (name: string | null) => void
  favorite: boolean
  onToggleFavorite: () => void
}) {
  const { levels, title, labels } = option
  const top = levels[levels.length - 1]
  const cur = levels.find((l) => l.name === selected)
  const shown = cur ?? top

  return (
    <div className={cn("flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5", cur && "bg-primary/10")}>
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <Checkbox checked={!!cur} onCheckedChange={(c) => onChange(c ? top.name : null)} />
        <span className="truncate" title={shown.description}>
          {title}
        </span>
      </label>
      {levels.length > 1 && (
        <div className="flex shrink-0 gap-1">
          {levels.map((l, i) => (
            <button
              key={l.name}
              type="button"
              title={`${l.name}（${l.system} ${l.points}）: ${l.description}`}
              onClick={() => onChange(cur?.name === l.name ? null : l.name)}
              className={cn(
                "h-7 min-w-7 rounded-md border px-1.5 text-xs whitespace-nowrap tabular-nums hover:bg-accent",
                cur?.name === l.name && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
              )}
            >
              {labels[i]}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={onToggleFavorite}
        className={cn("grid size-7 shrink-0 place-items-center rounded-md hover:bg-accent", favorite ? "text-primary" : "text-muted-foreground/60")}
        aria-label={favorite ? "お気に入りから外す" : "お気に入りに登録"}
        aria-pressed={favorite}
        title={favorite ? "お気に入りから外す" : "お気に入りに登録"}
      >
        <Star className="size-4" fill={favorite ? "currentColor" : "none"} />
      </button>
    </div>
  )
}
