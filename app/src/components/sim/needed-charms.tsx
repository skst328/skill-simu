import type { NeededCharm } from "@/lib/solver/charm-search"
import { MELDS } from "@/lib/solver/types"
import { cn } from "@/lib/utils"

const HEAD = ["スロ", "スキル1", "値", "スキル2", "値", ...MELDS]
const COLS = (
  <colgroup>
    {["11%", "25%", "9%", "25%", "9%", "10%", "11%"].map((width, i) => (
      <col key={i} style={{ width }} />
    ))}
  </colgroup>
)

/** 護石検索の結果。右の2列は、その錬金で出るかどうか。見出しは縦のスクロールの外に置く */
export function NeededCharms({ charms, className }: { charms: NeededCharm[]; className?: string }) {
  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden glass rounded-2xl border", className)}>
      {/* 本体と同じだけスクロールバーの幅を空けて、列をそろえる */}
      <div className="scroll-thin shrink-0 overflow-hidden border-b [scrollbar-gutter:stable]">
        <table className="w-full table-fixed text-xs text-muted-foreground">
          {COLS}
          <thead>
            <tr>
              {HEAD.map((h, i) => (
                <th key={i} className="py-2 font-normal">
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
            {charms.map((c, i) => (
              <tr key={i} className="border-t first:border-t-0">
                <td className="py-1.5">{c.slots}</td>
                <Skill skill={c.skill1} />
                <Skill skill={c.skill2} />
                {MELDS.map((m) => (
                  <td key={m}>{c.melds.includes(m) ? "○" : <span className="text-muted-foreground/60">–</span>}</td>
                ))}
              </tr>
            ))}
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
