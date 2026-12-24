import { Monitor, Moon, Sun } from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState } from "react"

import { Bubbles, Caustics } from "@/components/ocean/decor"
import { FishShadows } from "@/components/ocean/fish"
import { LightRays } from "@/components/ocean/light-rays"
import { Logo } from "@/components/ocean/logo"
import { CharmPage, type CharmView } from "@/components/sim/charm-page"
import { ConditionPanel } from "@/components/sim/condition-panel"
import { ConditionSheet } from "@/components/sim/condition-sheet"
import { MySetPage } from "@/components/sim/myset-page"
import { PanelHandle } from "@/components/sim/panel-handle"
import { ResultPanel } from "@/components/sim/result-panel"
import { Button } from "@/components/ui/button"
import { findSkill } from "@/lib/catalog"
import { type Conditions, loadConditions, saveProfile } from "@/lib/conditions"
import { NO_CHARM, type RegisteredCharm, toCharm, useCharms } from "@/lib/charms"
import { ELEMENTS, type MultiQuery } from "@/lib/solver/types"
import { type SearchedQuery, useSolver } from "@/lib/solver/useSolver"
import { TABS, useCloseOnBack, useTab } from "@/lib/tab"
import { useMySets } from "@/lib/myset"
import { usePanelOpen } from "@/lib/panel"
import { cn } from "@/lib/utils"
import { useWishes, wishKey } from "@/lib/wishes"
import { type ThemeMode, useThemeMode } from "@/lib/theme"
import { version } from "../package.json"

const THEME_NEXT: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" }
const THEME_LABEL: Record<ThemeMode, string> = { system: "システムに合わせる", light: "ライト", dark: "ダーク" }
const THEME_ICON = { system: Monitor, light: Sun, dark: Moon }

/** 表示モードの切り替え。押すたびに システム → ライト → ダーク と切り替わる1つのボタン（アイコンは今のモード） */
function ThemeSwitch() {
  const [mode, setMode] = useThemeMode()
  const Icon = THEME_ICON[mode]
  const label = `表示モード: ${THEME_LABEL[mode]}（次は${THEME_LABEL[THEME_NEXT[mode]]}）`
  return (
    <Button variant="outline" size="icon-sm" onClick={() => setMode(THEME_NEXT[mode])} aria-label={label} title={label}>
      <Icon />
    </Button>
  )
}

const CREDIT = (
  <>
    データ: <a className="underline" href="https://mhxx.kiranico.com/" target="_blank" rel="noreferrer">Kiranico</a>
  </>
)

function toQuery(c: Conditions, charms: RegisteredCharm[]): MultiQuery {
  const targets: Record<string, number> = {}
  for (const name of Object.values(c.skills)) {
    const o = findSkill(name)
    if (o) targets[o.system] = o.points
  }
  const minResist: MultiQuery["minResist"] = {}
  for (const e of ELEMENTS) {
    // 数として読めないもの（"-" だけなど）は、指定なしとして扱う
    const v = c.minResist[e] === "" ? NaN : Number(c.minResist[e])
    if (!Number.isNaN(v)) minResist[e] = v
  }
  // 護石を登録していなければ、護石なしで検索する
  const used = charms.map(toCharm)
  return {
    job: c.job,
    gender: c.gender,
    weaponSlots: c.weaponSlots,
    charms: used.length ? used : [NO_CHARM],
    targets,
    limit: c.limit,
    minDefense: c.minDefense,
    minResist,
  }
}

/** 護石検索の条件。登録した護石と結果の上限は使わない */
function toCharmQuery(c: Conditions): SearchedQuery {
  const { job, gender, weaponSlots, targets, minDefense, minResist } = toQuery(c, [])
  return { job, gender, weaponSlots, targets, minDefense, minResist }
}

/** 同じ結果になる条件なら同じになる文字列。スキルと護石の順は区別しない */
const conditionKey = (q: SearchedQuery & Partial<MultiQuery>) =>
  JSON.stringify({ ...q, targets: Object.entries(q.targets).sort(), charms: q.charms?.map(wishKey).sort() })

export default function App() {
  const [conditions, setConditions] = useState<Conditions>(loadConditions)
  const { job, gender } = conditions
  useEffect(() => saveProfile({ job, gender }), [job, gender])
  const { state, run, runExtra, runCharms, runCharmSets, reset } = useSolver()
  // 追加スキルの一覧から条件に入れたスキル。1つだけなので、別のスキルを選んだら before（入れる前の同じ系統のスキル）に戻してから入れる。
  // 検索し直したら、条件の一部になったものとして扱う
  const [pick, setPick] = useState<{ query: SearchedQuery; system: string; name: string; before?: string } | null>(null)
  const searched = "query" in state ? state.query : null
  const picked = pick && pick.query === searched && conditions.skills[pick.system] === pick.name ? pick : null
  const pickExtra = (name: string) => {
    const o = findSkill(name)
    if (!o || !searched) return
    const skills = { ...conditions.skills }
    if (picked) {
      if (picked.before) skills[picked.system] = picked.before
      else delete skills[picked.system]
    }
    if (picked?.name === name) setPick(null)
    else {
      setPick({ query: searched, system: o.system, name, before: skills[o.system] })
      skills[o.system] = name
    }
    setConditions({ ...conditions, skills })
  }
  const charms = useCharms()
  const mysets = useMySets()
  const wishes = useWishes()
  const [charmView, setCharmView] = useState<CharmView>("owned")
  const [tab, setTab] = useTab()
  // タブごとに、スクロールの位置を覚えておく
  const scrolls = useRef<Partial<Record<typeof tab, number>>>({})
  const changeTab = (next: typeof tab) => {
    scrolls.current[tab] = window.scrollY
    setTab(next)
  }
  useLayoutEffect(() => {
    window.scrollTo(0, scrolls.current[tab] ?? 0)
  }, [tab])
  const [panelOpen, setPanelOpen] = usePanelOpen()
  const [sheetOpen, setSheetOpen] = useState(false)
  useCloseOnBack(() => setSheetOpen(false))
  const panelRef = useRef<HTMLDivElement>(null)
  // スマホの幅では結果が条件欄の下にあるので、検索したら結果の先頭までスクロールする（横に並べる幅があるときは動かさない）。
  // 初めて検索するときは、結果の欄がまだ低くて途中で止まるので、結果が出てからスクロールする
  const scrollPending = useRef(false)
  const showResults = () => {
    scrollPending.current = !window.matchMedia("(min-width: 64rem)").matches
  }
  useEffect(() => {
    if (state.status === "running" || !scrollPending.current) return
    scrollPending.current = false
    document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [state])
  /** 今の条件の結果ではなくなった結果の種類 */
  const changed =
    (state.status === "done" && conditionKey(state.query) !== conditionKey(toQuery(conditions, charms.charms))) ||
    (state.status === "charms" && conditionKey(state.query) !== conditionKey(toCharmQuery(conditions)))
      ? state.status
      : undefined
  const panelProps = {
    changed,
    value: conditions,
    onChange: setConditions,
    charms,
    running: state.status === "running" || ("extra" in state && state.extra?.status === "running") || ("sets" in state && state.sets?.status === "running"),
    onSearch: () => {
      run(toQuery(conditions, charms.charms))
      showResults()
    },
    onSearchCharms: () => {
      runCharms(toCharmQuery(conditions))
      showResults()
    },
  }
  return (
    // 検索タブ（横に並べる幅があるとき）は、ページ全体を画面の高さに収め、条件欄と結果欄をそれぞれの中でスクロールさせる。
    // こうすると、条件欄の下の検索ボタンと、結果の表の見出しがいつも見えたままになる
    <div className={cn("relative min-h-svh", tab === "search" && "lg:flex lg:h-svh lg:flex-col")}>
      {/* 背景は画面に固定する。ページ全体に付けると、検索結果でページが伸びたときに一緒に引き伸ばされる */}
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-linear-to-b from-depth-top via-background to-depth-bottom">
        <Caustics />
        <FishShadows />
        <LightRays />
        <Bubbles />
      </div>

      {/*
        ヘッダーは1行にまとめる（ロゴ・タブ・出典・バージョン・表示モード）。縦の場所を結果の表に回すため。
        下に区切り線を引き、選んでいるタブだけ青い下線を線に重ねる
      */}
      <header className="relative z-10 mx-auto w-full max-w-7xl px-3 pt-2 sm:px-6">
        <div className="flex items-end gap-3 border-b border-border sm:gap-6">
          <div className="flex shrink-0 items-center gap-2 pb-2">
            <Logo className="size-7 rounded-[8px]" />
            <h1 className="hidden text-base font-bold tracking-tight sm:block">skill-simu</h1>
          </div>
          <nav className="flex min-w-0 gap-1" aria-label="画面">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? "page" : undefined}
                onClick={() => changeTab(key)}
                className={cn(
                  "-mb-px border-b-2 px-3 pt-0.5 pb-2 text-base whitespace-nowrap transition-colors max-[389px]:px-2 sm:px-4",
                  tab === key
                    ? "border-primary font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-3 pb-1.5">
            <span className="hidden text-xs text-muted-foreground md:inline">{CREDIT}</span>
            {/* 幅が 360px より狭いと、タブに重なる */}
            <span className="text-xs text-muted-foreground tabular-nums max-[359px]:hidden">v{version}</span>
            <ThemeSwitch />
          </div>
        </div>
      </header>

      <main className={cn("relative z-10 mx-auto w-full max-w-7xl px-3 pt-3 pb-8 sm:px-6 sm:pt-4", tab === "search" && "lg:min-h-0 lg:flex-1 lg:pb-4")}>
        {/* ほかのタブを見ているあいだも、開いている一覧や選んだ護石を残すため、隠すだけにする */}
        <div
          hidden={tab !== "search"}
          className={cn(
            "grid items-start gap-4 sm:gap-6 lg:h-full lg:grid-rows-[minmax(0,1fr)] lg:gap-x-2",
            panelOpen ? "lg:grid-cols-[22.25rem_1fr]" : "lg:grid-cols-[1.25rem_1fr]",
          )}
        >
          {/* 条件欄と開閉の帯は、1枚のカードにつなげる（条件欄の右の角は丸めず、帯の右の角だけ丸める） */}
          <div ref={panelRef} className="lg:flex lg:h-full lg:min-h-0">
            <ConditionPanel className={cn("lg:min-w-0 lg:flex-1 lg:rounded-r-none lg:border-r-0", !panelOpen && "lg:hidden")} {...panelProps} />
            <PanelHandle open={panelOpen} changed={!!changed} onToggle={() => setPanelOpen(!panelOpen)} />
          </div>
          <ResultPanel
            state={state}
            onSearchExtra={runExtra}
            onSearchSets={runCharmSets}
            onOpenConditions={() => setSheetOpen(true)}
            changed={!!changed}
            onReset={reset}
            picked={picked?.name}
            onPick={pickExtra}
            mysets={mysets}
            wishes={wishes}
          />
        </div>
        {tab === "search" && <ConditionSheet panelRef={panelRef} open={sheetOpen} onOpenChange={setSheetOpen} {...panelProps} />}
        {tab === "charms" && <CharmPage view={charmView} onView={setCharmView} store={charms} wishes={wishes} />}
        {tab === "myset" && <MySetPage store={mysets} />}
      </main>
      {/* 出典は、幅があるときはヘッダーに出す。狭いときはここに出す */}
      <footer className="relative z-10 mx-auto w-full max-w-7xl px-3 pb-4 text-center text-xs text-muted-foreground sm:px-6 md:hidden">{CREDIT}</footer>
    </div>
  )
}
