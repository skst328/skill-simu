import { Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { useMySets } from "@/lib/myset"
import { ResultTable } from "./result-table"

/** マイセットタブ。保存した装備を、新しく保存した順に並べる */
export function MySetPage({ store }: { store: ReturnType<typeof useMySets> }) {
  const { sets, remove } = store
  return (
    <section className="space-y-3">
      <div className="flex min-h-9 items-center px-1 text-sm">
        マイセット <span className="ml-1 font-semibold tabular-nums">{sets.length}</span> 件
      </div>
      {sets.length === 0 ? (
        <div className="grid h-40 place-items-center glass rounded-2xl border border-dashed px-6 text-center text-sm text-muted-foreground">
          検索結果の行の右端にあるしおりを押すと、ここに保存されます
        </div>
      ) : (
        <ResultTable
          mixed
          items={sets.map((s) => ({
            key: s.id,
            result: s.result,
            targets: s.targets,
            action: (
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => remove(s.id)}
                aria-label="マイセットから削除"
                title="マイセットから削除"
                className="text-muted-foreground"
              >
                <Trash2 />
              </Button>
            ),
          }))}
        />
      )}
    </section>
  )
}
