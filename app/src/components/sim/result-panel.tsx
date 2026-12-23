import { useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { findSkill } from "@/lib/catalog"
import { setKey, type useMySets } from "@/lib/myset"
import type { NeededCharm } from "@/lib/solver/charm-search"
import type { SolverState } from "@/lib/solver/useSolver"
import { cn } from "@/lib/utils"
import { NeededCharms } from "./needed-charms"
import { ResultTable } from "./result-table"
import { SearchedConditions } from "./searched-conditions"

const PAGE = 50
const RUNNING_LABEL = { search: "検索中…", extra: "追加スキルを検索中…", charms: "護石を検索中…" }

/** スキルもスロットも要らない = 護石なしで組める */
const isEmptyCharm = (c: NeededCharm) => !c.skill1 && !c.skill2 && c.slots === 0

interface Props {
  state: SolverState
  onReset: () => void
  /** 今の条件のスキル（系統 → スキル名）。追加スキル検索の結果で、条件に入れたものを示すのに使う */
  skills: Record<string, string>
  onToggleSkill: (name: string) => void
  mysets: ReturnType<typeof useMySets>
}

export function ResultPanel({ state, onReset, skills, onToggleSkill, mysets }: Props) {
  const savedKeys = useMemo(() => new Set(mysets.sets.map((x) => x.key)), [mysets.sets])
  const [shown, setShown] = useState(PAGE)
  const [prevState, setPrevState] = useState(state)
  // 新しい検索をしたら、表示件数を戻す
  if (prevState !== state) {
    setPrevState(state)
    setShown(PAGE)
  }

  // 並びは検索結果のまま（防御力の高い順）
  const results = state.status === "done" ? state.results : []

  return (
    <section id="results" className="flex min-w-0 scroll-mt-4 flex-col gap-3 lg:h-full">
      <div className="flex min-h-9 flex-wrap items-center gap-3 px-1">
        <Summary state={state} />
        <div className="ml-auto flex items-center gap-2">
          {(state.status === "done" || state.status === "extra" || state.status === "charms" || state.status === "error") && (
            <Button variant="outline" size="sm" onClick={onReset}>
              結果をクリア
            </Button>
          )}
        </div>
      </div>
      {"query" in state && <SearchedConditions query={state.query} />}

      {state.status === "extra" ? (
        <ExtraSkills names={state.names} skills={skills} onToggle={onToggleSkill} />
      ) : state.status === "charms" ? (
        state.charms.length === 0 ? (
          <Empty>組める護石はありませんでした</Empty>
        ) : state.charms.some(isEmptyCharm) ? (
          <Empty>護石なしで組めます</Empty>
        ) : (
          <NeededCharms charms={state.charms} />
        )
      ) : state.status !== "done" ? (
        <Empty>
          {state.status === "running"
            ? <Running label={RUNNING_LABEL[state.kind]} />
            : state.status === "error"
              ? state.message
              : "スキルを選んで検索すると、ここに装備の組み合わせが出ます。"}
        </Empty>
      ) : results.length === 0 ? (
        <Empty>条件を満たす組み合わせはありませんでした</Empty>
      ) : (
        <>
          <ResultTable
            className="lg:min-h-0"
            items={results.slice(0, shown).map((r, i) => ({
              key: i,
              result: r,
              targets: state.query.targets,
              action: <SaveButton saved={savedKeys.has(setKey(r))} onClick={() => mysets.toggle(r, state.query.targets)} />,
            }))}
            footer={
              shown < results.length && (
                <div className="border-t p-3">
                  <Button variant="outline" className="w-full" onClick={() => setShown(shown + PAGE)}>
                    さらに表示（残り {results.length - shown} 件）
                  </Button>
                </div>
              )
            }
          />
        </>
      )}
    </section>
  )
}

function Summary({ state }: { state: SolverState }) {
  if (state.status === "extra") {
    return (
      <span className="text-sm">
        追加できるスキル <span className="font-semibold tabular-nums">{extraBySystem(state.names).length}</span> 件
        <span className="ml-2 text-xs text-muted-foreground tabular-nums">{(state.ms / 1000).toFixed(3)} 秒</span>
      </span>
    )
  }
  if (state.status === "charms") {
    return (
      <span className="text-sm">
        必要な護石 <span className="font-semibold tabular-nums">{state.charms.filter((c) => !isEmptyCharm(c)).length}</span> 件
        <span className="ml-2 text-xs text-muted-foreground tabular-nums">{(state.ms / 1000).toFixed(3)} 秒</span>
      </span>
    )
  }
  if (state.status !== "done") return <span className="text-sm text-muted-foreground">検索結果</span>
  return (
    <span className="text-sm">
      <span className="font-semibold tabular-nums">{state.stats.totalRows}</span> 件{state.stats.truncated && "以上"}
      {state.stats.truncated && (
        <span className="text-xs text-muted-foreground">（防御力の高い <span className="tabular-nums">{state.query.limit}</span> 件を表示）</span>
      )}
      <span className="ml-2 text-xs text-muted-foreground tabular-nums">{(state.stats.ms / 1000).toFixed(3)} 秒</span>
    </span>
  )
}

/** 系統ごとに、組める一番上のレベルだけを残す（見切り+1, +2 が組めるなら 見切り+2） */
function extraBySystem(names: string[]): string[] {
  const top = new Map<string, string>()
  for (const n of names) {
    const o = findSkill(n)
    if (o) top.set(o.system, n) // 低いレベルから並んでいるので、後のもので上書きする
  }
  return [...top.values()]
}

/**
 * 追加スキル検索の結果。今の条件に1つ足しても組めるスキルを、系統ごとに一番上のレベルで並べる。
 * 押すと条件に入る（もう一度押すと外れる）。入れたあとに検索し直す
 */
function ExtraSkills({ names, skills, onToggle }: { names: string[]; skills: Record<string, string>; onToggle: (name: string) => void }) {
  const list = extraBySystem(names)
  if (list.length === 0) return <Empty>今の条件に足せるスキルはありませんでした</Empty>
  const selected = new Set(Object.values(skills))
  return (
    <div className="scroll-thin glass space-y-3 rounded-2xl border p-4 lg:min-h-0 lg:overflow-y-auto">
      <p className="text-xs text-muted-foreground">押すと検索条件に入ります。レベルは組める一番上のものです。</p>
      <div className="flex flex-wrap gap-1.5">
        {list.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={selected.has(n)}
            onClick={() => onToggle(n)}
            title={findSkill(n)?.description}
            className={cn(
              "rounded-md border px-2.5 py-1 text-sm hover:bg-accent",
              selected.has(n) && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

/** しおり。小さくても形が分かるように、下の切れ込みを深くとる */
function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} strokeLinejoin="miter">
      <path d="M5.5 2.5h13v19L12 14.5l-6.5 7z" />
    </svg>
  )
}

/** マイセットへの保存（もう一度押すと外す） */
function SaveButton({ saved, onClick }: { saved: boolean; onClick: () => void }) {
  const label = saved ? "マイセットから外す" : "マイセットに保存"
  return (
    <Button
      variant="outline"
      size="icon-sm"
      onClick={onClick}
      aria-label={label}
      aria-pressed={saved}
      title={label}
      className={cn(saved ? "text-primary" : "text-muted-foreground")}
    >
      <BookmarkIcon filled={saved} />
    </Button>
  )
}

/** 検索中の表示。かかる時間は条件で大きく変わるので、割合は出さずに流れ続けるバーにする */
function Running({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      {label}
      <div className="h-1 w-48 overflow-hidden rounded-full bg-primary/15">
        <div className="h-full w-2/5 animate-indeterminate rounded-full bg-primary" />
      </div>
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="grid h-64 place-items-center glass rounded-2xl border border-dashed px-6 text-center text-sm text-muted-foreground">{children}</div>
}
