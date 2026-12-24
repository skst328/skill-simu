import { Check, Plus } from "lucide-react"
import { useMemo } from "react"

import { type Choices, type PickedCharm, pickKey, togglePick } from "@/lib/picked-charms"
import type { NeededCharm } from "@/lib/solver/charm-search"
import { MELDS } from "@/lib/solver/types"
import { cn } from "@/lib/utils"

// U+200B は、幅が足りないときに折り返す位置
const HEAD = ["スロ", "スキル1", "値", "スキル2", "値", ...MELDS.map((m) => m.replace("マカ", "マカ\u200b")), ""]
const COLS = (
  <colgroup>
    {["9%", "23.5%", "7%", "23.5%", "7%", "13%", "9%", "8%"].map((width, i) => (
      <col key={i} style={{ width }} />
    ))}
  </colgroup>
)

interface Props {
  charms: NeededCharm[]
  choices: Choices
  picks: PickedCharm[]
  onPicks: (picks: PickedCharm[]) => void
  className?: string
}

/** 護石検索の結果。「マカフシギ」「天運」は、その錬金で出るかどうか。行を選ぶと、装備検索する護石に入る。見出しは縦のスクロールの外に置く */
export function NeededCharms({ charms, choices, picks, onPicks, className }: Props) {
  const rows = useMemo(() => charms.map(choices.pickOfNeeded), [charms, choices])
  const picked = new Set(picks.map(pickKey))
  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden glass rounded-2xl border", className)}>
      {/* 本体と同じだけスクロールバーの幅を空けて、列をそろえる */}
      <div className="scroll-thin shrink-0 overflow-hidden border-b [scrollbar-gutter:stable]">
        <table className="w-full table-fixed text-xs text-muted-foreground">
          {COLS}
          <thead>
            <tr>
              {HEAD.map((h, i) => (
                <th key={i} className="py-2 leading-tight font-normal break-keep">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        </table>
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <table className="w-full table-fixed text-center text-sm tabular-nums">
          {COLS}
          <tbody>
            {charms.map((c, i) => {
              const on = picked.has(pickKey(rows[i]))
              return (
                <tr
                  key={i}
                  onClick={() => onPicks(togglePick(picks, rows[i]))}
                  className={cn("cursor-pointer border-t first:border-t-0 hover:bg-accent/60", on && "bg-accent")}
                >
                  <td className="py-2.5 xl:py-1.5">{c.slots}</td>
                  <Skill skill={c.skill1} />
                  <Skill skill={c.skill2} />
                  {MELDS.map((m) => (
                    <td key={m}>{c.melds.includes(m) ? "○" : <span className="text-muted-foreground/60">–</span>}</td>
                  ))}
                  <td>
                    {/* 押したことは行が受け取る */}
                    <button type="button" aria-pressed={on} aria-label="装備検索する護石に追加" className="block w-full">
                      {on ? <Check className="mx-auto size-4 text-primary" /> : <Plus className="mx-auto size-4 text-muted-foreground" />}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Skill({ skill }: { skill: NeededCharm["skill1"] }) {
  if (!skill) {
    return (
      <>
        <td className="text-muted-foreground/60">–</td>
        <td className="text-muted-foreground/60">–</td>
      </>
    )
  }
  return (
    <>
      <td>{skill[0]}</td>
      <td>{skill[1]}</td>
    </>
  )
}
