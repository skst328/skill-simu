import { ChevronDown, Search, Trash2 } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { type CharmSkill, isPossible, type RegisteredCharm, skill1Points, type useCharms } from "@/lib/charms"
import type { FrameAim } from "@/lib/frame-search"
import { FPS, frameTime, roughSpan } from "@/lib/frames"
import { charmLabel } from "@/lib/solver/solve"
import type { Charm } from "@/lib/solver/types"
import type { SearchedQuery } from "@/lib/solver/useSolver"
import { cn } from "@/lib/utils"
import { MAX_FRAME, RANGE, type Watched, type Wish, type Wishes, queryKey, wishKey } from "@/lib/wishes"
import { CharmForm } from "./charm-page"
import { MockBand } from "./mock-band"
import { NumberInput } from "./number-input"
import { OwnedCrownIcon } from "./owned-crown-icon"
import { ConditionLines } from "./searched-conditions"

/** ウィッシュリスト。現在フレームから、次に出るのが近い順に並べる */
export function WishList({ wishes: store, charms }: { wishes: Wishes; charms: ReturnType<typeof useCharms> }) {
  const { wishes, watched } = store
  /** 所持済みに登録する護石。窓が閉じ終わるまで中身を残すため、開いているかは別に持つ */
  const [got, setGot] = useState<Charm | null>(null)
  const [registering, setRegistering] = useState(false)
  /** 組みたいスキルを開いている護石（wishKey）。結果を出したり消したりしたら、すべて閉じる */
  const [opened, setOpened] = useState<string[]>([])
  const toggleOpen = (key: string) => setOpened(opened.includes(key) ? opened.filter((k) => k !== key) : [...opened, key])
  const watch = () => {
    store.watch()
    setOpened([])
  }
  const clear = () => {
    store.clear()
    setOpened([])
  }
  const next = (w: Charm) => watched?.aims.get(wishKey(w))?.[0]?.frame ?? Infinity
  const list = wishes.toSorted((a, b) => (next(a) === next(b) ? 0 : next(a) - next(b)))
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[23rem_1fr]">
      <section className="glass overflow-hidden rounded-2xl border lg:sticky lg:top-4">
        <MockBand />
        <div className="space-y-3 p-4">
          <Field label="現在フレーム" time={frameTime(store.frame)}>
            <NumberInput label="現在フレーム" value={store.frame} initial={0} onChange={(n) => store.setFrame(Math.min(n, MAX_FRAME))} className="w-full" />
          </Field>
          <Field label="検索するフレーム数" time={roughSpan(store.range)}>
            <NumberInput
              label="検索するフレーム数"
              value={store.range}
              initial={RANGE.initial}
              onChange={(n) => store.setRange(Math.min(n, RANGE.max))}
              className="min-w-0 flex-1"
            />
            <Button disabled={wishes.length === 0 || store.range === 0} onClick={watch}>
              <Search />
              フレーム検索
            </Button>
          </Field>
        </div>
      </section>

      {list.length === 0 ? (
        <div className="grid h-40 place-items-center glass rounded-2xl border border-dashed text-sm text-muted-foreground">まだ登録していません</div>
      ) : (
        <div className="min-w-0 space-y-3">
          {watched && (
            <div className="flex items-center justify-between gap-3 px-1 text-sm">
              {/* 検索したあとに入力を変えても、どこから調べた結果か分かるようにする */}
              <span className="tabular-nums">
                {watched.from}F 〜 {watched.from + watched.range}F
              </span>
              <Button variant="outline" size="sm" onClick={clear}>
                結果をクリア
              </Button>
            </div>
          )}
          <ul className="space-y-3">
            {list.map((w) => (
              <WishCard
                key={wishKey(w)}
                wish={w}
                watched={watched}
                open={opened.includes(wishKey(w))}
                onOpen={() => toggleOpen(wishKey(w))}
                onGot={() => {
                  setGot(w)
                  setRegistering(true)
                }}
                onRemove={() => store.remove(w)}
                onRemoveQuery={(q) => store.toggle(w, q)}
              />
            ))}
          </ul>
        </div>
      )}

      <Dialog open={registering} onOpenChange={setRegistering}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>護石を所持済みに登録</DialogTitle>
          </DialogHeader>
          {got && (
            <CharmForm
              initial={formOf(got)}
              others={charms.charms}
              onSubmit={(c) => {
                charms.add(c)
                store.remove(got)
                setRegistering(false)
              }}
              submitLabel="登録"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** 入力欄1つ。見出しの右に、入れたフレームを時間に直して出す */
function Field({ label, time, children }: { label: string; time: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between gap-2 text-sm whitespace-nowrap tabular-nums">
        {label}
        <span>{time}</span>
      </div>
      <div className="flex items-center gap-3">{children}</div>
    </div>
  )
}

/** 欲しい護石を、登録の入力欄の形にする。第1・第2スキルは、ゲームで出る並びにする */
function formOf({ skills, slots }: Charm): Partial<RegisteredCharm> {
  const [a, b] = Object.entries(skills).map(([system, points]): CharmSkill => ({ system, points }))
  if (!a) return { slots }
  if (!b) return skill1Points(a.system).includes(a.points) ? { skill1: a, slots } : { skill2: a, slots }
  return isPossible({ skill1: a, skill2: b, slots }) ? { skill1: a, skill2: b, slots } : { skill1: b, skill2: a, slots }
}

interface CardProps {
  wish: Wish
  /** 調べた結果。まだ調べていなければ undefined */
  watched?: Watched
  /** 組みたいスキルを開いているか */
  open: boolean
  onOpen: () => void
  onGot: () => void
  onRemove: () => void
  onRemoveQuery: (q: SearchedQuery) => void
}

function WishCard({ wish, watched, open, onOpen, onGot, onRemove, onRemoveQuery }: CardProps) {
  // 調べたあとに足した護石には、結果がない
  const aims = watched?.aims.get(wishKey(wish))
  const first = aims?.[0]
  return (
    <li className="glass space-y-3 rounded-2xl border p-4">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-sm font-semibold break-keep">{charmLabel(wish)} 以上</span>
        <Button variant="outline" size="icon-sm" className="text-muted-foreground" onClick={onGot} aria-label="所持済みに登録" title="所持済みに登録">
          <OwnedCrownIcon />
        </Button>
        <Button variant="outline" size="icon-sm" className="text-muted-foreground" onClick={onRemove} aria-label="ウィッシュリストから削除" title="ウィッシュリストから削除">
          <Trash2 />
        </Button>
      </div>
      {watched && aims && (
        <>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
            {/* 大きい単位から2つだけ出す */}
            <span className={cn("text-2xl font-bold", first ? "text-primary" : "text-muted-foreground")}>{first ? frameTime(first.frame - watched.from).split(" ").slice(0, 2).join(" ") : "–"}</span>
            <span className="text-sm text-foreground/80">{first ? `${first.frame}F　${first.index}番目` : "範囲内になし"}</span>
          </div>
          <HourGrid aims={aims} from={watched.from} range={watched.range} />
        </>
      )}
      {wish.queries.length > 0 && <WishQueries queries={wish.queries} open={open} onOpen={onOpen} onRemove={onRemoveQuery} />}
    </li>
  )
}

interface QueriesProps {
  queries: SearchedQuery[]
  open: boolean
  onOpen: () => void
  onRemove: (q: SearchedQuery) => void
}

/** この護石で組みたいスキル。選ぶと開く */
function WishQueries({ queries, open, onOpen, onRemove }: QueriesProps) {
  return (
    <div className="space-y-3 text-sm">
      <Button variant="outline" size="sm" aria-expanded={open} onClick={onOpen}>
        組みたいスキル
        <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <ul className="space-y-2">
          {queries.map((q) => (
            <li key={queryKey(q)} className="flex items-center gap-2 rounded-lg border bg-muted-foreground/5 p-3">
              <div className="min-w-0 flex-1">
                <ConditionLines query={q} />
              </div>
              {/* 1つだけのときは、護石ごと外すゴミ箱と同じ働きになるので出さない */}
              {queries.length > 1 && (
                <Button variant="outline" size="icon-sm" className="text-muted-foreground" onClick={() => onRemove(q)} aria-label="組みたいスキルを削除" title="組みたいスキルを削除">
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const HOUR = 3600 * FPS
const MAX_DAYS = 3

/** 当たりの分布。1マスが1時間、1行が1日で、最初の3日だけを出す。当たりが多い時間ほど濃くする */
function HourGrid({ aims, from, range }: { aims: FrameAim[]; from: number; range: number }) {
  const counts = new Array<number>(Math.min(Math.ceil(range / HOUR), MAX_DAYS * 24)).fill(0)
  for (const a of aims) {
    const hour = Math.floor((a.frame - from) / HOUR)
    if (hour < counts.length) counts[hour]++
  }
  return (
    <div className="relative space-y-[3px] pt-6" role="img" aria-label="1時間ごとの当たり">
      {/* 6時間ごとの目盛り。マスに重ならないように、マスとマスのすき間（3px）の真ん中に線を通す */}
      <div className="absolute inset-y-0 right-0 left-7">
        {[0, 6, 12, 18]
          .filter((h) => h < counts.length)
          .map((h) => (
            <div key={h} className="absolute inset-y-0 flex w-px flex-col items-center gap-0.5" style={{ left: `calc((100% + 3px) * ${h / 24} - 2px)` }}>
              <span className="text-sm text-foreground/80 tabular-nums">{h}h</span>
              <span className="w-px flex-1 bg-muted-foreground/60" />
            </div>
          ))}
      </div>
      {Array.from({ length: Math.ceil(counts.length / 24) }, (_, day) => (
        <div key={day} className="flex items-center gap-2">
          <span className="w-5 shrink-0 text-sm text-foreground/80 tabular-nums">{day}d</span>
          <div className="grid flex-1 grid-cols-24 gap-[3px]">
            {counts.slice(day * 24, (day + 1) * 24).map((n, h) => (
              <span
                key={h}
                title={`${day}d ${h}h: ${n} 回`}
                className={cn("h-3.5 rounded-[2px]", n === 0 ? "bg-muted-foreground/15" : n === 1 ? "bg-primary/45" : n === 2 ? "bg-primary/70" : "bg-primary")}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
