import { useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { findSkill } from "@/lib/catalog"
import { setKey, type useMySets } from "@/lib/myset"
import type { NeededCharm } from "@/lib/solver/charm-search"
import type { ExtraState, SolverState } from "@/lib/solver/useSolver"
import { cn } from "@/lib/utils"
import { NeededCharms } from "./needed-charms"
import { ResultTable } from "./result-table"
import { SearchedConditions } from "./searched-conditions"

const PAGE = 50
const RUNNING_LABEL = { search: "検索中…", charms: "護石を検索中…" }

/** スキルもスロットも要らない = 護石なしで組める */
const isEmptyCharm = (c: NeededCharm) => !c.skill1 && !c.skill2 && c.slots === 0

interface Props {
  state: SolverState
  onSearchExtra: () => void
  onReset: () => void
  /** 追加スキルの一覧で選んでいるスキル */
  picked?: string
  onPick: (name: string) => void
  mysets: ReturnType<typeof useMySets>
}

export function ResultPanel({ state, onSearchExtra, onReset, picked, onPick, mysets }: Props) {
  const [view, setView] = useState<"found" | "extra">("found")
  const query = "query" in state ? state.query : null
  const [prevQuery, setPrevQuery] = useState(query)
  // 新しい検索をしたら、見つけたものの一覧に戻す
  if (prevQuery !== query) {
    setPrevQuery(query)
    setView("found")
  }
  const showExtra = () => {
    setView("extra")
    if ("extra" in state && (!state.extra || state.extra.status === "error")) onSearchExtra()
  }

  return (
    <section id="results" className="flex min-w-0 scroll-mt-4 flex-col gap-3 lg:h-full">
      <div className="flex min-h-9 flex-wrap items-center gap-3 px-1">
        <Summary state={state} view={view} />
        {(query || state.status === "error") && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={onReset}>
            結果をクリア
          </Button>
        )}
      </div>
      {query && <SearchedConditions query={query} />}
      {(state.status === "done" || state.status === "charms") && (
        <div role="tablist" className="flex border-b">
          <Tab selected={view === "found"} onClick={() => setView("found")}>
            {state.status === "done" ? "装備" : "護石"}
          </Tab>
          {/* 1つも組めない条件には、何を足しても組めない */}
          <Tab selected={view === "extra"} disabled={(state.status === "done" ? state.results : state.charms).length === 0} onClick={showExtra}>
            追加スキル
          </Tab>
        </div>
      )}

      {state.status === "done" || state.status === "charms" ? (
        view === "extra" ? (
          <ExtraSkills state={state.extra} picked={picked} onPick={onPick} />
        ) : state.status === "done" ? (
          <Sets state={state} mysets={mysets} />
        ) : state.charms.length === 0 ? (
          <Empty>組める護石はありませんでした</Empty>
        ) : state.charms.some(isEmptyCharm) ? (
          <Empty>護石なしで組めます</Empty>
        ) : (
          <NeededCharms charms={state.charms} />
        )
      ) : (
        <Empty>
          {state.status === "running" ? (
            <Running label={RUNNING_LABEL[state.kind]} />
          ) : state.status === "error" ? (
            state.message
          ) : (
            "スキルを選んで検索すると、ここに結果が出ます"
          )}
        </Empty>
      )}
    </section>
  )
}

/** 見ている一覧の件数と、検索にかかった時間 */
function Summary({ state, view }: { state: SolverState; view: "found" | "extra" }) {
  if (state.status !== "done" && state.status !== "charms") return <span className="text-sm text-muted-foreground">検索結果</span>
  if (view === "extra") {
    if (state.extra?.status !== "done") return null
    return <Count label="追加できるスキル" n={state.extra.names.length} ms={state.extra.ms} />
  }
  if (state.status === "charms") return <Count label="必要な護石" n={state.charms.filter((c) => !isEmptyCharm(c)).length} ms={state.ms} />
  const { totalRows, truncated, ms } = state.stats
  return <Count n={totalRows} ms={ms} limit={truncated ? state.query.limit : undefined} />
}

/** limit は、多すぎて途中までしか出していないときの件数の上限 */
function Count({ label, n, ms, limit }: { label?: string; n: number; ms: number; limit?: number }) {
  return (
    <span className="text-sm">
      {label} <span className="font-semibold tabular-nums">{n}</span> 件
      {limit !== undefined && (
        <>
          以上
          <span className="text-xs text-muted-foreground tabular-nums max-sm:hidden">（防御力の高い {limit} 件を表示）</span>
        </>
      )}
      <span className="ml-2 text-xs text-muted-foreground tabular-nums">{(ms / 1000).toFixed(3)} 秒</span>
    </span>
  )
}

/** 一覧の切り替え。選んでいるほうの下線を、区切り線に重ねる */
function Tab({ selected, disabled, onClick, children }: { selected: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "-mb-px border-b-2 px-4 pt-1 pb-2 text-sm whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50",
        selected ? "border-primary font-semibold" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}

/** 装備の組み合わせの一覧。並びは検索結果のまま（防御力の高い順） */
function Sets({ state, mysets }: { state: Extract<SolverState, { status: "done" }>; mysets: Props["mysets"] }) {
  const { results, query } = state
  const savedKeys = useMemo(() => new Set(mysets.sets.map((x) => x.key)), [mysets.sets])
  const [shown, setShown] = useState(PAGE)
  if (results.length === 0) return <Empty>条件を満たす組み合わせはありませんでした</Empty>
  return (
    <ResultTable
      className="lg:min-h-0"
      items={results.slice(0, shown).map((r, i) => ({
        key: i,
        result: r,
        targets: query.targets,
        action: <SaveButton saved={savedKeys.has(setKey(r))} onClick={() => mysets.toggle(r, query.targets)} />,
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
  )
}

/**
 * 追加スキル検索の結果。今の条件に1つ足しても組めるスキルを、組めるレベルごとに並べる。
 * 選べるのは1つだけ。選ぶと条件に入り、別のスキルを選ぶと入れ替わり、もう一度押すと外れる
 */
function ExtraSkills({ state, picked, onPick }: { state: ExtraState; picked?: string; onPick: (name: string) => void }) {
  if (state?.status !== "done") return <Empty>{state?.status === "error" ? state.message : <Running label="追加スキルを検索中…" />}</Empty>
  if (state.names.length === 0) return <Empty>今の条件に足せるスキルはありませんでした</Empty>
  return (
    <div className="scroll-thin glass space-y-3 rounded-2xl border p-4 lg:min-h-0 lg:overflow-y-auto">
      <p className="text-xs text-muted-foreground">選択すると検索条件に入ります</p>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {state.names.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === picked}
            onClick={() => onPick(n)}
            title={findSkill(n)?.description}
            className={cn(
              "rounded-md border px-3 py-1.5 text-left text-sm hover:bg-accent",
              n === picked && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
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
