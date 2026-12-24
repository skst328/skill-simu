import { ChevronRight } from "lucide-react"
import { useState } from "react"

import { charmLabel } from "@/lib/solver/solve"
import type { CharmSets as Sets, Result } from "@/lib/solver/types"
import { cn } from "@/lib/utils"
import { ResultTable } from "./result-table"

/** 選んだ護石で組める装備。護石ごとにカードを分け、組める防御力の高い順に並べる。見出しを選ぶと開く（いくつでも開ける） */
export function CharmSets({ sets, targets, action }: { sets: Sets[]; targets: Record<string, number>; action: (r: Result) => React.ReactNode }) {
  const list = sets.filter((s) => s.results.length > 0).sort((a, b) => b.results[0].defense - a.results[0].defense)
  const [opened, setOpened] = useState<number[]>(list.length === 1 ? [0] : [])
  return (
    <div className="scroll-thin flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto">
      {list.map(({ charm, results }, i) => {
        const open = opened.includes(i)
        return (
          <section key={charmLabel(charm)} className="glass shrink-0 overflow-hidden rounded-2xl border">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpened(open ? opened.filter((x) => x !== i) : [...opened, i])}
              className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 bg-band px-4 py-3 text-left text-sm hover:bg-band-hover"
            >
              <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-90")} />
              <span className={cn("sm:w-60", open && "font-semibold")}>{charmLabel(charm)}</span>
              {!open && (
                <span className="text-xs text-muted-foreground max-sm:order-last max-sm:w-full max-sm:pl-7">
                  最大防御力 <span className="text-[13px] font-medium text-foreground tabular-nums">{results[0].defense}</span>
                </span>
              )}
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">{results.length} 件</span>
            </button>
            {open && (
              <ResultTable
                className="rounded-none border-0 border-t bg-transparent"
                items={results.map((r, j) => ({ key: j, result: r, targets, action: action(r) }))}
              />
            )}
          </section>
        )
      })}
    </div>
  )
}
