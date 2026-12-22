import type { NeededCharm } from "@/lib/solver/charm-search"
import { cn } from "@/lib/utils"

const HEAD = ["スロット", "スキル1", "値", "スキル2", "値"]
const COLS = (
  <colgroup>
    {["18%", "28%", "13%", "28%", "13%"].map((width, i) => (
      <col key={i} style={{ width }} />
    ))}
  </colgroup>
)

/** 護石検索の結果。スキルの組み合わせが変わるところに濃い線を引く。見出しは縦のスクロールの外に置く */
export function NeededCharms({ charms }: { charms: NeededCharm[] }) {
  const group = (c: NeededCharm) => `${c.skill1?.[0]}/${c.skill2?.[0]}`
  return (
    <div className="flex min-h-0 flex-col overflow-hidden glass rounded-2xl border">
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
              <tr key={i} className={cn(i > 0 && "border-t", i > 0 && group(c) !== group(charms[i - 1]) && "border-foreground/30")}>
                <td className="py-1.5">{c.slots}</td>
                <Skill skill={c.skill1} />
                <Skill skill={c.skill2} />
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
