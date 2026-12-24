import { useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { findSkill } from "@/lib/catalog"
import { setKey, type useMySets } from "@/lib/myset"
import { charmsOf, emptyPick, makeChoices, type PickedCharm } from "@/lib/picked-charms"
import type { NeededCharm } from "@/lib/solver/charm-search"
import type { ExtraState, SolverState } from "@/lib/solver/useSolver"
import type { Charm, Result } from "@/lib/solver/types"
import { FRAME_LIMIT, type FrameState, useFrameSearch } from "@/lib/use-frame-search"
import { cn } from "@/lib/utils"
import type { WishMarks, Wishes } from "@/lib/wishes"
import { CharmSets } from "./charm-sets"
import { FrameSearch } from "./frame-search"
import { NeededCharms } from "./needed-charms"
import { PickedBar } from "./picked-bar"
import { DEFAULT_LIMIT, PickedCharms, type PickedProps } from "./picked-charms"
import { ResultTable } from "./result-table"
import { SaveButton } from "./save-button"
import { SearchedConditions } from "./searched-conditions"
import { ArmorIcon, CharmIcon } from "./stat-icons"
import { Tab, TabBar } from "./tab-bar"

const PAGE = 50
const RUNNING_LABEL = { search: "検索中…", charms: "護石を検索中…" }

/** スキルもスロットも要らない = 護石なしで組める */
const isEmptyCharm = (c: NeededCharm) => !c.skill1 && !c.skill2 && c.slots === 0

type View = "found" | "frames" | "extra" | "sets"

interface Props {
  state: SolverState
  onSearchExtra: () => void
  /** 護石ごとに、装備を limit 件まで探す */
  onSearchSets: (charms: Charm[], limit: number) => void
  onOpenConditions: () => void
  /** 結果を出したあとに条件が変わったか */
  changed: boolean
  onReset: () => void
  /** 追加スキルの一覧で選んでいるスキル */
  picked?: string
  onPick: (name: string) => void
  mysets: ReturnType<typeof useMySets>
  wishes: Wishes
}

export function ResultPanel({ state, onSearchExtra, onSearchSets, onOpenConditions, changed, onReset, picked, onPick, mysets, wishes }: Props) {
  const [view, setView] = useState<View>("found")
  const [picks, setPicks] = useState<PickedCharm[]>(() => [emptyPick()])
  const [limit, setLimit] = useState(DEFAULT_LIMIT)
  const query = "query" in state ? state.query : null
  const [prevQuery, setPrevQuery] = useState(query)
  // 新しい検索をしたら、見つけたものの一覧に戻す
  if (prevQuery !== query) {
    setPrevQuery(query)
    setView("found")
    setPicks([emptyPick()])
  }
  const frames = useFrameSearch(query)
  const showExtra = () => {
    setView("extra")
    if ("extra" in state && (!state.extra || state.extra.status === "error")) onSearchExtra()
  }

  const savedKeys = useMemo(() => new Set(mysets.sets.map((x) => x.key)), [mysets.sets])
  const saveButton = (r: Result) => query && <SaveButton to="mysets" saved={savedKeys.has(setKey(r))} onClick={() => mysets.toggle(r, query.targets)} />

  const marks: WishMarks = {
    mark: (c) => (query ? wishes.mark(c, query) : { saved: false, shared: false }),
    toggle: (c) => query && wishes.toggle(c, query),
  }

  const setsStatus = state.status === "charms" ? state.sets?.status : undefined
  const searchSets = () => {
    onSearchSets(charmsOf(picks), limit)
    setView("sets")
    scrollPending.current = !window.matchMedia("(min-width: 64rem)").matches
  }
  // 一覧の下のほうで検索しても、結果が出たら先頭から見せる
  const scrollPending = useRef(false)
  useEffect(() => {
    if (setsStatus !== "done" || !scrollPending.current) return
    scrollPending.current = false
    document.getElementById("results")?.scrollIntoView({ block: "start" })
  }, [setsStatus])

  return (
    // スマホの幅では条件欄の下に続くので、画面の幅いっぱいの帯で区切る（検索してスクロールしたときは、帯は画面の外に出す）。
    // また、結果が短くても先頭までスクロールできるように、画面1枚分（と帯）の高さをとる
    <section
      id="results"
      className={cn(
        "flex min-w-0 flex-col gap-3 lg:h-full",
        "max-lg:-mx-3 max-lg:mt-2 max-lg:-scroll-mt-2 max-lg:border-t-8 max-lg:border-band max-lg:px-3 max-lg:pt-4 sm:max-lg:-mx-6 sm:max-lg:px-6",
        state.status !== "idle" && "max-lg:min-h-[calc(100lvh+0.5rem)]",
      )}
    >
      <div className="flex min-h-9 flex-wrap items-center gap-3 px-1">
        <Summary state={state} view={view} frames={frames.state} />
        {(query || state.status === "error") && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={onReset}>
            結果をクリア
          </Button>
        )}
      </div>
      {query && <SearchedConditions query={query} />}
      {(state.status === "done" || state.status === "charms") && (
        <TabBar>
          <Tab selected={view === "found"} onClick={() => setView("found")}>
            {state.status === "done" ? "装備" : "護石"}
          </Tab>
          {state.status === "charms" && (
            <Tab selected={view === "frames"} disabled={state.charms.length === 0 || state.charms.some(isEmptyCharm)} onClick={() => setView("frames")}>
              フレーム
            </Tab>
          )}
          {/* 1つも組めない条件には、何を足しても組めない */}
          <Tab selected={view === "extra"} disabled={(state.status === "done" ? state.results : state.charms).length === 0 || setsStatus === "running"} onClick={showExtra}>
            追加スキル
          </Tab>
          {state.status === "charms" && (
            <Tab selected={view === "sets"} disabled={!state.sets} onClick={() => setView("sets")}>
              装備
            </Tab>
          )}
        </TabBar>
      )}

      {state.status === "done" || state.status === "charms" ? (
        view === "extra" ? (
          <ExtraSkills state={state.extra} picked={picked} onPick={onPick} />
        ) : state.status === "done" ? (
          <Sets state={state} action={saveButton} />
        ) : state.charms.length === 0 ? (
          <Empty>組める護石はありませんでした</Empty>
        ) : state.charms.some(isEmptyCharm) ? (
          <Empty>護石なしで組めます</Empty>
        ) : (
          <Needed
            charms={state.charms}
            onOpenConditions={onOpenConditions}
            changed={changed}
            targets={state.query.targets}
            frames={view === "frames" ? frames : undefined}
            picked={{ wishes: marks, picks, onChange: setPicks, limit, onLimit: setLimit, running: state.extra?.status === "running" || setsStatus === "running", onSearch: searchSets }}
          >
            {view === "sets" &&
              (state.sets?.status === "done" ? (
                <CharmSets sets={state.sets.sets} targets={state.query.targets} wishes={marks} action={saveButton} />
              ) : (
                <Empty>{state.sets?.status === "error" ? state.sets.message : <Running label={RUNNING_LABEL.search} />}</Empty>
              ))}
          </Needed>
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

/** どちらの検索の結果かと、見ている一覧の件数、検索にかかった時間 */
function Summary({ state, view, frames }: { state: SolverState; view: View; frames: FrameState }) {
  if (state.status === "idle" || state.status === "error") return <span className="text-sm text-muted-foreground">検索結果</span>
  const charms = state.status === "charms" || (state.status === "running" && state.kind === "charms")
  const Icon = charms ? CharmIcon : ArmorIcon
  return (
    <>
      <h2 className="flex items-center gap-1.5 text-sm font-semibold">
        <Icon className="size-4 text-primary" />
        {charms ? "護石検索" : "装備検索"}
      </h2>
      {state.status !== "running" && <ViewCount state={state} view={view} frames={frames} />}
    </>
  )
}

function ViewCount({ state, view, frames }: { state: Extract<SolverState, { status: "done" | "charms" }>; view: View; frames: FrameState }) {
  if (view === "frames") {
    return frames && <Count n={frames.hits.length} ms={frames.status === "done" ? frames.ms : undefined} more={frames.hits.length === FRAME_LIMIT} note={`早い ${FRAME_LIMIT} 件を表示`} />
  }
  if (view === "extra") return state.extra?.status === "done" && <Count n={state.extra.names.length} ms={state.extra.ms} />
  if (state.status === "done") {
    const { totalRows, truncated, ms } = state.stats
    return <Count n={totalRows} ms={ms} more={truncated} note={`防御力の高い ${state.query.limit} 件を表示`} />
  }
  // 装備のタブは護石ごとにまとめているので、装備ではなく護石の数だと分かるようにする
  if (view === "sets") return state.sets?.status === "done" && <Count label="護石" n={state.sets.sets.length} ms={state.sets.ms} />
  return <Count n={state.charms.filter((c) => !isEmptyCharm(c)).length} ms={state.ms} />
}

/** more は、多すぎて途中までしか出していないとき。note はそのときの補足 */
function Count({ label, n, ms, more, note }: { label?: string; n: number; ms?: number; more?: boolean; note?: string }) {
  return (
    <span className="text-sm">
      {label && `${label} `}
      <span className="font-semibold tabular-nums">{n}</span> 件
      {more && (
        <>
          以上
          {note && <span className="text-xs text-muted-foreground tabular-nums max-sm:hidden">（{note}）</span>}
        </>
      )}
      {ms !== undefined && <span className="ml-2 text-xs text-muted-foreground tabular-nums max-[359px]:hidden">{(ms / 1000).toFixed(3)} 秒</span>}
    </span>
  )
}

interface NeededProps {
  charms: NeededCharm[]
  targets: Record<string, number>
  picked: Omit<PickedProps, "choices">
  onOpenConditions: () => void
  changed: boolean
  /** フレーム検索。あれば、必要な護石の一覧の代わりに出す */
  frames?: ReturnType<typeof useFrameSearch>
  /** 護石ごとの装備。あれば、必要な護石の一覧の代わりに出す */
  children: React.ReactNode
}

/**
 * 必要な護石の一覧と、装備検索する護石。装備検索する護石は、幅があれば一覧の横に並べ、なければ下の帯にまとめる。
 * 帯は、護石ごとの装備を見ているときも出し、そのまま護石を選び直せるようにする
 */
function Needed({ charms, targets, picked, onOpenConditions, changed, frames, children }: NeededProps) {
  const choices = useMemo(() => {
    const systems = charms.flatMap((c) => [c.skill1, c.skill2]).flatMap((s) => (s ? [s[0]] : []))
    return makeChoices([...new Set([...Object.keys(targets), ...systems])], charms)
  }, [charms, targets])
  return (
    <>
      {children || (
        <div className={cn("flex min-h-0 gap-3", frames && "lg:flex-1")}>
          {frames ? (
            <FrameSearch search={frames} needed={charms} choices={choices} picks={picked.picks} onPicks={picked.onChange} className="min-w-0 flex-1" />
          ) : (
            <NeededCharms charms={charms} choices={choices} picks={picked.picks} onPicks={picked.onChange} className="min-w-0 flex-1" />
          )}
          <PickedCharms {...picked} choices={choices} className="glass w-80 shrink-0 rounded-2xl border max-xl:hidden" />
        </div>
      )}
      <PickedBar {...picked} choices={choices} onOpenConditions={onOpenConditions} changed={changed} />
    </>
  )
}

/** 装備の組み合わせの一覧。並びは検索結果のまま（防御力の高い順） */
function Sets({ state, action }: { state: Extract<SolverState, { status: "done" }>; action: (r: Result) => React.ReactNode }) {
  const { results, query } = state
  const [shown, setShown] = useState(PAGE)
  if (results.length === 0) return <Empty>条件を満たす組み合わせはありませんでした</Empty>
  return (
    <ResultTable
      className="lg:min-h-0"
      items={results.slice(0, shown).map((r, i) => ({
        key: i,
        result: r,
        targets: query.targets,
        action: action(r),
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
