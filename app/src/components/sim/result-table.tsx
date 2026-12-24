import { useLayoutEffect, useRef, useState } from "react"

import { activeSkills, pointTotals } from "@/lib/catalog"
import { PART_LABEL } from "@/lib/labels"
import { weaponSlotsOf } from "@/lib/weapon-slots"
import type { Charm as CharmData, Result } from "@/lib/solver/types"
import { PARTS } from "@/lib/solver/types"
import { useCloseOnBack } from "@/lib/tab"
import { cn } from "@/lib/utils"
import { ResultDetail } from "./result-detail"
import { Slots } from "./slots"
import { DefenseIcon, Resists } from "./stat-icons"

export interface ResultItem {
  key: string | number
  result: Result
  /** 検索条件の系統 → 必要ポイント（詳細のポイントの表で、条件の系統を上に並べるのに使う） */
  targets: Record<string, number>
  /** 行の右端と詳細に置くボタン（マイセットへの保存・削除） */
  action?: React.ReactNode
}

/**
 * 装備の組み合わせの表。1件を1行（頭〜脚・護石）にして、上下の行で防具を見比べられるようにする。
 * 護石は列を細くするため、第1スキルと第2スキルを上下に分け、スロットを右に置く。
 * 2行目に防御力・耐性と、条件のほかに発動するスキルを出し、行を押すと装飾品とポイントの内訳をポップアップで出す。
 * 条件の違う装備が並ぶとき（マイセット）は mixed を付ける。武器スロットと、条件の分も含めた発動スキルを、防具の下の行に出す。
 * 幅が足りないときは横にスクロールする。高さを決められたら（検索タブ）、縦もこの中でスクロールする。
 * 列の幅を全部の行でそろえるため、grid ではなく table で組む（1件ごとに tbody を分ける）
 */
export function ResultTable({
  items,
  mixed = false,
  footer,
  className,
}: {
  items: ResultItem[]
  mixed?: boolean
  footer?: React.ReactNode
  className?: string
}) {
  // 詳細を出している行。保存の状態が変わったときに新しい action を使うよう、行そのものではなく key で持つ
  const [selected, setSelected] = useState<ResultItem["key"] | null>(null)
  useCloseOnBack(() => setSelected(null))
  const current = items.find((it) => it.key === selected)
  const { bodyRef, cols } = useHeaderSync(items)

  return (
    <>
      <div className={cn("flex flex-col overflow-hidden glass rounded-2xl border", className)}>
        {/*
          見出しと本体を同じ横スクロールの中に置き、横にはブラウザがまとめて動かす（JS で後から合わせると、見出しが遅れて揺れる）。
          縦のスクロールは本体だけにして、見出しはスクロールする本体の外に置く（行が見出しの下を通らないように。背景はカードと同じく透けたままにする）。
          列の幅は本体の1行目に合わせる
        */}
        <div className="scroll-thin flex min-h-0 flex-1 flex-col overflow-x-auto overflow-y-hidden">
          <div className="flex min-h-0 w-max min-w-full flex-1 flex-col">
            <div className="shrink-0 border-b">
              <table className="table-fixed text-left text-xs text-muted-foreground" style={{ width: cols.table || undefined }}>
                <colgroup>
                  {cols.widths.map((w, i) => (
                    <col key={i} style={{ width: w }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {PARTS.map((p, i) => (
                      <th key={p} className={cn(HEAD, i === 0 && "pl-4")}>
                        {PART_LABEL[p]}
                      </th>
                    ))}
                    <th className={HEAD}>護石</th>
                    <th />
                  </tr>
                </thead>
              </table>
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
              <table ref={bodyRef} className="min-w-full text-xs">
                {items.map((it) => (
                  <Row key={it.key} result={it.result} targets={it.targets} mixed={mixed} action={it.action} onOpen={() => setSelected(it.key)} />
                ))}
              </table>
            </div>
          </div>
        </div>
        {/* 表の下に置くもの（さらに表示のボタン）は、横のスクロールの外に置き、いつも見えている幅に収める */}
        {footer}
      </div>
      <ResultDetail item={current} onClose={() => setSelected(null)} />
    </>
  )
}

const HEAD = "px-1.5 py-2 font-normal"

/** 本体の表の1行目のマスの幅を測り、見出しの列の幅にする（行が入れ替わったときと、本体の幅が変わったときに測り直す） */
function useHeaderSync(items: unknown) {
  const bodyRef = useRef<HTMLTableElement>(null)
  const [cols, setCols] = useState<{ table: number; widths: number[] }>({ table: 0, widths: [] })
  useLayoutEffect(() => {
    const table = bodyRef.current
    if (!table) return
    const measure = () => {
      const tr = table.querySelector("tbody tr")
      if (!tr) return
      const widths = [...tr.children].map((c) => c.getBoundingClientRect().width)
      const next = { table: table.getBoundingClientRect().width, widths }
      setCols((prev) => (prev.table === next.table && prev.widths.join() === widths.join() ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(table)
    return () => ro.disconnect()
  }, [items])
  return { bodyRef, cols }
}

/** 条件のほかに発動するスキル。条件にない系統と、条件より上の段階まで届いた系統 */
function extraSkills(r: Result, targets: Record<string, number>) {
  return activeSkills(pointTotals(r)).filter((s) => targets[s.system] === undefined || s.points > targets[s.system])
}

/** 発動するスキルすべて。条件の系統を先に、マイナスのスキルを最後に並べる */
function allSkills(r: Result, targets: Record<string, number>) {
  const rank = (s: ReturnType<typeof activeSkills>[number]) => (s.negative ? 2 : s.system in targets ? 0 : 1)
  return activeSkills(pointTotals(r)).sort((a, b) => rank(a) - rank(b))
}

/** 発動するスキルの名前。framed なら1つずつ薄い枠で囲む */
function SkillNames({ skills, framed = false }: { skills: ReturnType<typeof activeSkills>; framed?: boolean }) {
  return skills.map((s) => (
    <span key={s.system} className={cn(framed && "rounded-md border px-1.5 py-0.5", s.negative && "text-destructive")}>
      {s.name}
    </span>
  ))
}

interface RowProps {
  result: Result
  targets: Record<string, number>
  mixed: boolean
  action?: React.ReactNode
  onOpen: () => void
}

function Row({ result: r, targets, mixed, action, onOpen }: RowProps) {
  const weaponSlots = weaponSlotsOf(r)
  return (
    <tbody
      className="group cursor-pointer border-b outline-none last:border-b-0 focus-visible:bg-accent/30"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onOpen()
        }
      }}
    >
      <tr className="group-hover:bg-accent/30">
        {r.armors.map((a, p) => (
          <td key={p} className={cn("px-1.5 pt-3 whitespace-nowrap", p === 0 && "pl-4")}>
            {a.name}
          </td>
        ))}
        <td rowSpan={2} className="px-1.5 pt-3 pb-3 align-top">
          <Charm charm={r.charm} />
        </td>
        <td rowSpan={2} className="pr-1 pl-4 text-right align-middle" onClick={(e) => e.stopPropagation()}>
          {action}
        </td>
      </tr>
      <tr className="group-hover:bg-accent/30">
        <td colSpan={5} className="pt-1.5 pr-6 pb-3 pl-4">
          {mixed && (
            <div className="mt-1.5 mb-3 flex w-max items-center gap-4">
              <span className="text-muted-foreground">武器スロ{weaponSlots || "なし"}</span>
              <div className="flex gap-1.5">
                <SkillNames skills={allSkills(r, r.targets ?? targets)} framed />
              </div>
            </div>
          )}
          <div className="flex w-max items-center gap-4 tabular-nums">
            <span className="flex items-center gap-1">
              <DefenseIcon className="size-3.5" />
              <span className="w-[3ch] text-[13px] font-medium">{r.defense}</span>
            </span>
            <Resists result={r} />
            {!mixed && <SkillNames skills={extraSkills(r, targets)} />}
          </div>
        </td>
      </tr>
    </tbody>
  )
}

/** 護石。第1スキルと第2スキルを上下に並べ、スロットは列の右端に置く（スキル名の長さによらず、どの行でも同じ位置にそろえる） */
function Charm({ charm }: { charm: CharmData }) {
  const skills = Object.entries(charm.skills)
  if (!skills.length && !charm.slots) return <span className="text-muted-foreground">なし</span>
  return (
    <div className="flex items-center justify-between gap-2.5">
      <div className="space-y-2 whitespace-nowrap">
        {skills.map(([k, v]) => (
          <div key={k}>
            {k}
            {v > 0 ? "+" : ""}
            {v}
          </div>
        ))}
      </div>
      <Slots n={charm.slots} />
    </div>
  )
}
