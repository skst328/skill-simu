import { ChevronRight } from "lucide-react"
import { useState } from "react"

import { charmLabel } from "@/lib/solver/solve"
import type { CharmSets as Sets, Result } from "@/lib/solver/types"
import { cn } from "@/lib/utils"
import type { WishMarks } from "@/lib/wishes"
import { ResultTable } from "./result-table"
import { SaveButton } from "./save-button"
import { CharmIcon } from "./stat-icons"

interface Props {
  sets: Sets[]
  targets: Record<string, number>
  wishes: WishMarks
  action: (r: Result) => React.ReactNode
}

/** 選んだ護石で組める装備。護石ごとに分け、組める防御力の高い順に並べる。見出しを選ぶと開く（いくつでも開ける） */
export function CharmSets({ sets, targets, wishes, action }: Props) {
  const list = sets.filter((s) => s.results.length > 0).sort((a, b) => b.results[0].defense - a.results[0].defense)
  const [opened, setOpened] = useState<number[]>(list.length === 1 ? [0] : [])
  return (
    <div className="scroll-thin divide-y-4 divide-card lg:min-h-0 lg:overflow-y-auto">
      {list.map(({ charm, results }, i) => {
        const open = opened.includes(i)
        return (
          <section key={charmLabel(charm)}>
            <div className="flex items-center bg-band pr-3 hover:bg-band-hover">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpened(open ? opened.filter((x) => x !== i) : [...opened, i])}
                className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 py-3 pr-3 pl-4 text-left text-sm"
              >
                <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-90")} />
                <span className={cn("flex items-center gap-1.5 sm:w-64", open && "font-semibold")}>
                  {/* 一番狭い幅では、件数が次の行に落ちる */}
                  <CharmIcon className="size-4 shrink-0 text-primary max-[359px]:hidden" />
                  {charmLabel(charm)}
                </span>
                {!open && (
                  <span className="text-xs text-muted-foreground max-sm:order-last max-sm:w-full max-sm:pl-7">
                    最大防御力 <span className="text-[13px] font-medium text-foreground tabular-nums">{results[0].defense}</span>
                  </span>
                )}
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">{results.length} 件</span>
              </button>
              <SaveButton to="wishes" {...wishes.mark(charm)} onClick={() => wishes.toggle(charm)} />
            </div>
            {open && (
              <ResultTable
                className="rounded-none border-0 bg-transparent"
                items={results.map((r, j) => ({ key: j, result: r, targets, action: action(r) }))}
              />
            )}
          </section>
        )
      })}
    </div>
  )
}
