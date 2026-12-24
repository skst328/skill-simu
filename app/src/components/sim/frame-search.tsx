import { Check, Plus, Search, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { FrameHit } from "@/lib/frame-search"
import { frameTime, roughTime } from "@/lib/frames"
import { type Choices, type PickedCharm, pickKey, togglePick } from "@/lib/picked-charms"
import type { NeededCharm } from "@/lib/solver/charm-search"
import { type Charm, type Meld, MELDS } from "@/lib/solver/types"
import { FRAME_RANGE, type useFrameSearch } from "@/lib/use-frame-search"
import { cn } from "@/lib/utils"
import { MockBand } from "./mock-band"
import { NumberInput } from "./number-input"
import { Segmented } from "./segmented"

interface Props {
  search: ReturnType<typeof useFrameSearch>
  needed: NeededCharm[]
  choices: Choices
  picks: PickedCharm[]
  onPicks: (picks: PickedCharm[]) => void
  className?: string
}

/** 錬金して出る護石のうち、条件を組めるものをフレームの早い順に並べる。行を選ぶと、装備検索する護石に入る。
 * 条件に関係するスキルとスロットが同じ護石は、組める装備も同じなので、一番早いものだけを出す */
export function FrameSearch({ search, needed, choices, picks, onPicks, className }: Props) {
  const { query, setQuery, state, run, stop, clear } = search
  const melds = MELDS.filter((m) => needed.some((c) => c.melds.includes(m)))
  const meld = melds.includes(query.meld) ? query.meld : (melds[0] ?? query.meld)
  const valid = query.from < query.to
  return (
    <div className={cn("@container glass flex min-h-0 flex-col overflow-hidden rounded-2xl border", className)}>
      <MockBand />
      <div className="shrink-0 space-y-2.5 px-4 py-3">
        <Segmented
          value={meld}
          options={MELDS.map((m) => [m, m])}
          disabled={MELDS.filter((m) => !melds.includes(m))}
          onChange={(v) => {
            setQuery({ ...query, meld: v as Meld })
            // 前の錬金の結果が、選び直した錬金の結果に見えないようにする
            clear()
          }}
        />
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2.5">
          <div className="space-y-1">
            <div className="text-sm">フレーム</div>
            <div className="flex items-center gap-1.5 text-sm">
              <NumberInput label="開始フレーム" value={query.from} initial={FRAME_RANGE.from} onChange={(from) => setQuery({ ...query, from })} className="w-28" />
              〜
              <NumberInput label="終了フレーム" value={query.to} initial={FRAME_RANGE.to} onChange={(to) => setQuery({ ...query, to })} className="w-28" />
            </div>
          </div>
          <span className={cn("pb-1.5 text-sm", valid ? "text-foreground/80" : "text-destructive")}>
            {valid ? `${roughTime(query.from)} 〜 ${roughTime(query.to)}` : "終了は開始より後"}
          </span>
          {state?.status === "running" ? (
            <Button variant="outline" className="ml-auto" onClick={stop}>
              <X />
              中止
            </Button>
          ) : (
            <Button className="ml-auto" disabled={!valid || melds.length === 0} onClick={() => run({ ...query, meld }, keyIn(choices))}>
              <Search />
              検索
            </Button>
          )}
        </div>
      </div>
      {/* 進み具合は、結果との区切り線の位置に出す */}
      <div className="h-0.5 shrink-0 bg-border">
        {state?.status === "running" && <div className="h-full bg-primary transition-[width]" style={{ width: `${state.rate * 100}%` }} />}
      </div>
      {!state ? (
        <Note>検索すると、ここに護石が出ます</Note>
      ) : state.hits.length > 0 ? (
        <Hits hits={state.hits} choices={choices} picks={picks} onPicks={onPicks} />
      ) : (
        <Note>{state.status === "running" ? "検索中…" : "この範囲に組める護石はありませんでした"}</Note>
      )}
    </div>
  )
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <div className="grid min-h-40 flex-1 place-items-center px-6 text-center text-sm text-muted-foreground tabular-nums">{children}</div>
)

/** 条件にとって同じ働きの護石なら同じになる文字列。組めない護石なら null */
const keyIn = (choices: Choices) => (c: Charm) => {
  const p = choices.pickOf(c)
  return p && pickKey(p)
}

/** 行をまたいで右端がそろう列。幅は、見えない longest で決める */
function Column({ text, longest }: { text: string; longest: string }) {
  return (
    <span className="grid justify-items-end *:[grid-area:1/1]">
      <span aria-hidden className="invisible">
        {longest}
      </span>
      <span>{text}</span>
    </span>
  )
}

function Hits({ hits, choices, picks, onPicks }: Pick<Props, "choices" | "picks" | "onPicks"> & { hits: FrameHit[] }) {
  const picked = new Set(picks.map(pickKey))
  // 早い順に並ぶので、最後の行がいちばん長い
  const longest = hits.at(-1)?.frame ?? 0

  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
      <ul className="divide-y text-sm">
        {hits.map(({ frame, index, charm }) => {
          const pick = choices.pickOf(charm)!
          const on = picked.has(pickKey(pick))
          return (
            <li key={frame}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onPicks(togglePick(picks, pick))}
                className={cn("flex w-full items-center gap-2 px-3 py-2.5 text-left min-[360px]:gap-3 min-[360px]:px-4 hover:bg-accent/60", on && "bg-accent")}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 @xl:flex-row @xl:items-center @xl:gap-3">
                  <span className="flex flex-1 flex-wrap gap-x-1.5">
                    {Object.entries(charm.skills).map(([system, points]) => (
                      // 条件に関係しないスキルは薄くする
                      <span key={system} className={cn(system !== pick.system1 && system !== pick.system2 && "text-muted-foreground/70")}>
                        {system}
                        {points > 0 && "+"}
                        {points}
                      </span>
                    ))}
                    <span>スロ{charm.slots}</span>
                  </span>
                  <span className="flex gap-x-2 whitespace-nowrap text-foreground/80 tabular-nums min-[360px]:gap-x-3 @xl:gap-x-5">
                    <Column text={frameTime(frame)} longest={frameTime(longest)} />
                    <Column text={`${frame}F`} longest={`${longest}F`} />
                    <span>{index}番目</span>
                  </span>
                </span>
                {on ? <Check className="size-4 shrink-0 text-primary" /> : <Plus className="size-4 shrink-0 text-muted-foreground" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
