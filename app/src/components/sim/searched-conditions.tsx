import { levelsOf } from "@/lib/catalog"
import type { SearchedQuery } from "@/lib/solver/useSolver"
import { ELEMENTS } from "@/lib/solver/types"
import { DefenseIcon, ElementIcon } from "./stat-icons"

/** 結果を出したときの検索条件。条件欄をあとから変えても、結果に合う条件が見えるようにする */
export function SearchedConditions({ query }: { query: SearchedQuery }) {
  return (
    <div className="glass rounded-2xl border px-4 py-3 text-xs">
      <ConditionLines query={query} />
    </div>
  )
}

/** 装備・スキル・絞り込みを1行ずつ出す。絞り込みは、指定したものだけを出す */
export function ConditionLines({ query: q }: { query: SearchedQuery }) {
  const resists = ELEMENTS.filter((e) => q.minResist?.[e] !== undefined)
  return (
    <div className="space-y-2">
      <div className="text-muted-foreground">
        {q.job === "blade" ? "剣士用" : "ガンナー用"}・{q.gender === "male" ? "男性" : "女性"}・武器スロ{q.weaponSlots || "なし"}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(q.targets).map(([system, points]) => (
          <span key={system} className="rounded-md border px-1.5 py-0.5">
            {levelsOf(system).find((l) => l.points === points)?.name}
          </span>
        ))}
      </div>
      {(!!q.minDefense || resists.length > 0) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          {!!q.minDefense && (
            <span className="flex items-center gap-1">
              <DefenseIcon className="size-3.5" />
              {q.minDefense}以上
            </span>
          )}
          {resists.map((e) => (
            <span key={e} className="flex items-center gap-1">
              <ElementIcon element={e} className="size-3.5" />
              {q.minResist?.[e]}以上
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
