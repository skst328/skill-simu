import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { searchRows, type SkillRowOption } from "@/lib/catalog"
import { type Favorites, useFavorites } from "@/lib/favorites"
import { cn } from "@/lib/utils"
import { FavoriteStar, FavoriteTabs, NoFavoriteItems } from "./favorite"
import { SearchDialog } from "./search-dialog"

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
  const favorites = useFavorites()

  const count = Object.keys(value).length
  const set = (system: string, name: string | null) => {
    const next = { ...value }
    if (name) next[system] = name
    else delete next[system]
    onChange(next)
  }

  const row = (o: SkillRowOption) => (
    <SkillRow
      key={o.key}
      option={o}
      selected={value[o.system]}
      // スキルごとに分けた行（気絶確率半減 / 気絶無効）は同じ系統なので、選べるのはどれか1つ（選ぶと入れ替わる）
      onChange={(n) => set(o.system, n)}
      favorites={favorites}
    />
  )

  return (
    <SearchDialog
      open={open}
      onOpenChange={onOpenChange}
      title="スキル"
      placeholder="スキル名で絞り込み（例: 見切り）"
      header={<FavoriteTabs favorites={favorites} />}
      listKey={favorites.tab}
      footer={
        <div className="flex items-center gap-3 border-t p-3">
          <span className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{count}</span> 件選択中
          </span>
          {count > 0 && (
            <button type="button" onClick={() => onChange({})} className="text-xs text-muted-foreground hover:text-foreground">
              すべて解除
            </button>
          )}
          <Button className="ml-auto" onClick={() => onOpenChange(false)}>
            <Check />
            完了
          </Button>
        </div>
      }
    >
      {(query) => {
        // 絞り込みは、開いているタブの一覧にかける
        const found = searchRows(query)
        const list = favorites.tab === "favorites" ? found.filter((o) => favorites.list.includes(o.key)) : found
        if (!list.length) return <NoFavoriteItems favorites={favorites} />
        return <div className="divide-y">{list.map(row)}</div>
      }}
    </SearchDialog>
  )
}

/** 1行。チェックを入れると一番上のレベルを選ぶ。レベルは右のボタンで選ぶ（攻撃力UP ［小］［中］［大］） */
function SkillRow({
  option,
  selected,
  onChange,
  favorites,
}: {
  option: SkillRowOption
  selected: string | undefined
  onChange: (name: string | null) => void
  favorites: Favorites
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
      <FavoriteStar favorites={favorites} item={option.key} />
    </div>
  )
}
