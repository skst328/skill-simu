import { Monitor, Moon, Sun } from "lucide-react"
import { useEffect, useState } from "react"

import { Bubbles, Caustics } from "@/components/ocean/decor"
import { FishShadows } from "@/components/ocean/fish"
import { LightRays } from "@/components/ocean/light-rays"
import { Logo } from "@/components/ocean/logo"
import { BottomNav } from "@/components/sim/bottom-nav"
import { CharmPage } from "@/components/sim/charm-page"
import { ConditionPanel } from "@/components/sim/condition-panel"
import { HomePage } from "@/components/sim/home-page"
import { MySetPage } from "@/components/sim/myset-page"
import { PanelHandle } from "@/components/sim/panel-handle"
import { ResultPanel } from "@/components/sim/result-panel"
import { SubTabs } from "@/components/sim/sub-tabs"
import { Button } from "@/components/ui/button"
import { findSkill } from "@/lib/catalog"
import { type Conditions, loadConditions, saveProfile } from "@/lib/conditions"
import { NO_CHARM, type RegisteredCharm, toCharm, useCharms } from "@/lib/charms"
import { ELEMENTS, type MultiQuery } from "@/lib/solver/types"
import { type SearchedQuery, useSolver } from "@/lib/solver/useSolver"
import { isWide, TABS, useView } from "@/lib/tab"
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

const Version = ({ className }: { className?: string }) => <span className={cn("text-sm text-muted-foreground tabular-nums", className)}>v{version}</span>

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
  const { tab, view, go, goTab } = useView()
  const home = view === "home"
  const [panelOpen, setPanelOpen] = usePanelOpen()
  /** 条件と結果を並べる幅がないときは、検索したら結果に切り替える */
  const showResults = () => {
    if (!isWide()) go("result", { fromTop: true })
  }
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
        下に区切り線を引き、選んでいるタブだけ青い下線を線に重ねる。狭い幅では、タブは画面の下に出す（bottom-nav.tsx）
      */}
      <header hidden={home} className="relative motion-safe:animate-appear z-10 mx-auto w-full max-w-7xl px-3 pt-2 sm:px-6">
        <div className="flex items-end gap-3 border-border sm:gap-6 lg:border-b">
          <div className="flex shrink-0 items-center gap-2 pb-2">
            <button type="button" onClick={() => go("home")} title="ホーム" className="flex items-center gap-2">
              <Logo className="size-7 rounded-[8px]" />
              <h1 className="text-base font-bold tracking-tight whitespace-nowrap">試作シミュレータ</h1>
            </button>
            <Version className="lg:hidden" />
          </div>
          <nav className="flex min-w-0 gap-1 max-lg:hidden" aria-label="画面">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? "page" : undefined}
                onClick={() => goTab(key)}
                className={cn(
                  "-mb-px border-b-2 px-4 pt-0.5 pb-2 text-base whitespace-nowrap transition-colors",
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
            <span className="hidden text-sm text-muted-foreground lg:inline">{CREDIT}</span>
            <Version className="max-lg:hidden" />
            <ThemeSwitch />
          </div>
        </div>
      </header>

      {/* ホームから進んだときは、隠していたヘッダーと中身がふわっと現れる */}
      {home && <HomePage version={version} credit={CREDIT} onStart={() => go("conditions")} />}

      <main hidden={home} className={cn("relative motion-safe:animate-appear z-10 mx-auto w-full max-w-7xl px-3 pt-2 pb-8 sm:px-6 lg:pt-4", tab === "search" && "lg:min-h-0 lg:flex-1 lg:pb-4")}>
        {tab === "search" && (
          <div className="mb-3 lg:hidden">
            <SubTabs
              value={view === "result" ? "result" : "conditions"}
              options={[
                ["conditions", "条件"],
                ["result", "結果"],
              ]}
              onChange={go}
              // 条件を見ているときは、検索ボタンに出る
              changed={changed && view === "result" ? "conditions" : undefined}
            />
          </div>
        )}
        {/* ほかのタブを見ているあいだも、開いている一覧や選んだ護石を残すため、隠すだけにする */}
        <div
          hidden={tab !== "search"}
          className={cn(
            "grid items-start gap-4 sm:gap-6 lg:h-full lg:grid-rows-[minmax(0,1fr)] lg:gap-x-2",
            panelOpen ? "lg:grid-cols-[22.25rem_1fr]" : "lg:grid-cols-[1.25rem_1fr]",
          )}
        >
          {/* 条件欄と開閉の帯は、1枚のカードにつなげる（条件欄の右の角は丸めず、帯の右の角だけ丸める） */}
          <div className={cn("lg:flex lg:h-full lg:min-h-0", view === "result" && "max-lg:hidden")}>
            <ConditionPanel className={cn("lg:min-w-0 lg:flex-1 lg:rounded-r-none lg:border-r-0", !panelOpen && "lg:hidden")} {...panelProps} />
            <PanelHandle open={panelOpen} changed={!!changed} onToggle={() => setPanelOpen(!panelOpen)} />
          </div>
          <ResultPanel
            state={state}
            onSearchExtra={runExtra}
            onSearchSets={runCharmSets}
            onReset={() => {
              reset()
              if (!isWide()) go("conditions")
            }}
            picked={picked?.name}
            onPick={pickExtra}
            mysets={mysets}
            wishes={wishes}
            className={cn(view !== "result" && "max-lg:hidden")}
          />
        </div>
        {tab === "charms" && <CharmPage view={view === "wishes" ? "wishes" : "charms"} onView={go} store={charms} wishes={wishes} />}
        {tab === "myset" && <MySetPage store={mysets} />}
      </main>
      {/* 出典は、幅があるときはヘッダーに出す。狭いときはここに出す */}
      <footer
        hidden={home}
        className={cn(
          "relative z-10 mx-auto w-full max-w-7xl px-3 text-center text-xs text-muted-foreground sm:px-6 lg:hidden",
          // 下に固定したものに隠れないようにする。結果では、タブの上に護石の帯（picked-bar.tsx）も出る
          view === "result" ? "pb-[calc(var(--bottom-nav)+5rem)]" : "pb-[calc(var(--bottom-nav)+1rem)]",
        )}
      >
        {CREDIT}
      </footer>
      {/* 条件を見ているときは、検索ボタンに出る */}
      {tab !== "home" && <BottomNav tab={tab} onTab={goTab} changed={!!changed && view !== "conditions"} />}
    </div>
  )
}
