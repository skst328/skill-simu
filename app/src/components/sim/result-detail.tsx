import { useMemo, useRef } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { activeSkills, decorations, pointTotals } from "@/lib/catalog"
import { PART_LABEL } from "@/lib/labels"
import { weaponSlotsOf } from "@/lib/weapon-slots"
import { charmLabel } from "@/lib/solver/solve"
import type { Result } from "@/lib/solver/types"
import { PARTS } from "@/lib/solver/types"
import { cn } from "@/lib/utils"
import type { ResultItem } from "./result-table"
import { Slots } from "./slots"
import { DefenseIcon, Resists } from "./stat-icons"

const decoByName = new Map(decorations.map((d) => [d.name, d]))

/**
 * 1件の詳細のポップアップ。左に防具・護石・装飾品、右に系統ごとのポイントの内訳（部位ごと・合計・発動スキル）。
 * 外側を押すか Esc で閉じる
 */
export function ResultDetail({ item, onClose }: { item: ResultItem | undefined; onClose: () => void }) {
  const popupRef = useRef<HTMLDivElement>(null)
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        ref={popupRef}
        // マウスやタッチで開いたときはポップアップ全体にフォーカスを置き、しおりのボタンに枠が付かないようにする（キーボードのときは最初のボタンへ）
        initialFocus={(type) => (type === "keyboard" ? true : popupRef.current)}
        className="max-h-[calc(100svh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-5xl">
        {item && <Body item={item} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({ item: { result: r, targets, action } }: { item: ResultItem }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-5 py-3.5 pr-12">
        <DialogTitle className="flex items-center gap-1.5">
          <DefenseIcon />
          <span className="text-lg tabular-nums">{r.defense}</span>
        </DialogTitle>
        <span className="text-xs">
          <Resists result={r} />
        </span>
        <span className="ml-auto">{action}</span>
      </div>
      <div className="grid gap-x-8 gap-y-6 p-5 text-xs md:grid-cols-[auto_1fr]">
        <Equipment result={r} />
        <Points result={r} targets={r.targets ?? targets} />
      </div>
    </>
  )
}

/** 武器のスロット、防具（部位・名前・防御力・スロット）、護石、装飾品 */
function Equipment({ result: r }: { result: Result }) {
  return (
    <div className="space-y-4">
      <table className="tabular-nums">
        <tbody>
          <tr className="border-b border-border/60">
            <td className="py-1.5 pr-3 text-muted-foreground">武器</td>
            <td colSpan={2} />
            <td className="py-1.5">
              <Slots n={weaponSlotsOf(r)} />
            </td>
          </tr>
          {r.armors.map((a, p) => (
            <tr key={p} className="border-b border-border/60">
              <td className="py-1.5 pr-3 text-muted-foreground">{PART_LABEL[PARTS[p]]}</td>
              <td className="py-1.5 pr-4 whitespace-nowrap">{a.name}</td>
              <td className="py-1.5 pr-4 text-right">{a.defense.max}</td>
              <td className="py-1.5">
                <Slots n={a.slots} />
              </td>
            </tr>
          ))}
          <tr>
            <td className="py-1.5 pr-3 text-muted-foreground">護石</td>
            <td className="py-1.5 pr-4 whitespace-nowrap">{charmLabel(r.charm)}</td>
            <td />
            <td className="py-1.5">
              <Slots n={r.charm.slots} />
            </td>
          </tr>
        </tbody>
      </table>
      <Decos result={r} />
    </div>
  )
}

/** 装飾品。倍率のかかる部位（胴・護石）にはめるものを先に並べ、はめる部位を添える。ほかはどの部位にはめても同じなので書かない */
function Decos({ result: r }: { result: Result }) {
  const free = r.totalSlots - r.usedSlots
  const decos = [...r.decos].sort((a, b) => Number(a.place === "normal") - Number(b.place === "normal"))
  return (
    <div>
      <div className="mb-1 text-muted-foreground">装飾品</div>
      <ul className="space-y-0.5">
        {decos.map((d, i) => (
          <li key={i}>
            {d.name}
            {d.count > 1 && <span className="ml-1 text-muted-foreground">×{d.count}</span>}
            {d.place !== "normal" && <span className="ml-2 rounded border border-foreground/30 px-1 text-[11px]">{d.place === "body" ? "胴" : "護石"}</span>}
          </li>
        ))}
        {free > 0 && <li className="text-muted-foreground">空きスロット {free}</li>}
      </ul>
    </div>
  )
}

/**
 * 系統ごとのポイントの内訳。列は 頭〜脚・護石・装飾品（ネセトなら加点も）・合計・発動スキル。
 * 胴系統倍加の部位には、胴のポイントをそのまま出す（ゲームの表示と同じ）。胴に入れた装飾品の倍加は装飾品の列に含める。
 * 合計は pointTotals と同じ値になる
 */
/** 合計・発動の列の左の縦線（部位ごとの値と分ける） */
const SEP = "border-l border-border"

function Points({ result: r, targets }: { result: Result; targets: Record<string, number> }) {
  const { rows, cols } = useMemo(() => breakdown(r, targets), [r, targets])
  return (
    <div className="scroll-thin overflow-x-auto md:border-l md:pl-8">
      <table className="w-full tabular-nums">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-1.5 pr-3 pl-2 text-left font-normal">系統</th>
            {cols.map((c, i) => (
              <th key={c} className={cn("w-9 py-1.5 text-right font-normal whitespace-nowrap", i === cols.length - 1 && "pr-2.5")}>
                {c}
              </th>
            ))}
            <th className={cn(SEP, "w-12 py-1.5 pr-1 text-right font-normal")}>合計</th>
            <th className={cn(SEP, "py-1.5 pl-3 text-left font-normal")}>発動</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={row.system}
              className={cn(
                "even:bg-muted/50",
                !row.target && "text-muted-foreground",
                // 条件の系統と、それ以外の系統の境目
                row.target && !rows[i + 1]?.target && "border-b border-foreground/25",
              )}>
              <td className="py-1.5 pr-3 pl-2 whitespace-nowrap">{row.system}</td>
              {row.values.map((v, i) => (
                <td key={i} className={cn("text-right", i === cols.length - 1 && "pr-2.5", v < 0 && "text-destructive")}>
                  {v || ""}
                </td>
              ))}
              <td className={cn(SEP, "pr-1 text-right", row.target && "font-medium text-foreground", row.total < 0 && "text-destructive")}>
                {row.total}
              </td>
              <td className={cn(SEP, "pl-3 whitespace-nowrap", row.skill?.negative ? "text-destructive" : row.skill && "text-foreground")}>
                {row.skill?.name}
              </td>
            </tr>
          ))}
          <tr className="border-t border-foreground/25 text-muted-foreground">
            <td className="py-1.5 pr-3 pl-2">スロット</td>
            {r.armors.map((a, i) => (
              <td key={i} className="text-right">
                {a.slots}
              </td>
            ))}
            <td className="text-right">{r.charm.slots}</td>
            <td colSpan={cols.length - PARTS.length - 1} />
            <td className={SEP} />
            <td className={SEP} />
          </tr>
        </tbody>
      </table>
    </div>
  )
}

interface PointRow {
  system: string
  values: number[]
  total: number
  target: boolean
  skill?: ReturnType<typeof activeSkills>[number]
}

function breakdown(r: Result, targets: Record<string, number>) {
  const body = r.armors[PARTS.indexOf("body")]
  const charmMult = r.neset ? 2 : 1
  const cols = [...PARTS.map((p) => PART_LABEL[p]), "護石", "珠", ...(r.neset ? ["加点"] : [])]
  const table = new Map<string, number[]>()
  const add = (system: string, col: number, v: number) => {
    if (!table.has(system)) table.set(system, Array(cols.length).fill(0))
    table.get(system)![col] += v
  }
  r.armors.forEach((a, i) => {
    const sk = a.torso_up ? body.skills : a.skills
    for (const [k, v] of Object.entries(sk)) add(k, i, v)
  })
  for (const [k, v] of Object.entries(r.charm.skills)) add(k, PARTS.length, v * charmMult)
  for (const d of r.decos) {
    const deco = decoByName.get(d.name)
    if (!deco) continue
    const mult = d.place === "body" ? r.bodyMult : d.place === "charm" ? charmMult : 1
    for (const [k, v] of Object.entries(deco.skills)) add(k, PARTS.length + 1, v * d.count * mult)
  }
  if (r.neset) for (const k of table.keys()) add(k, PARTS.length + 2, 2)

  const totals = pointTotals(r)
  const skills = new Map(activeSkills(totals).map((s) => [s.system, s]))
  const rows: PointRow[] = [...table.entries()]
    .map(([system, values]) => ({ system, values, total: totals[system] ?? 0, target: system in targets, skill: skills.get(system) }))
    .filter((row) => row.total !== 0 || row.target)
    // 条件の系統を上に、それ以外は合計の高い順
    .sort((a, b) => Number(b.target) - Number(a.target) || b.total - a.total)
  return { rows, cols }
}
