import { Check, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  type CharmDraft,
  type CharmSkill,
  type CharmSkillInput,
  isOwned,
  isPossible,
  type RegisteredCharm,
  skill1Points,
  skill1Systems,
  skill2Points,
  skill2Systems,
  toCharm,
  type useCharms,
} from "@/lib/charms"
import { charmLabel } from "@/lib/solver/solve"
import type { Charm } from "@/lib/solver/types"
import { cn } from "@/lib/utils"
import type { Wishes } from "@/lib/wishes"
import { ConfirmDialog } from "./confirm-dialog"
import { Slots } from "./slots"
import { SubTabs } from "./sub-tabs"
import { SystemPicker } from "./system-picker"
import { Tab, TabBar } from "./tab-bar"
import { WishList } from "./wish-list"

export type CharmView = "charms" | "wishes"
const VIEWS: [CharmView, string][] = [
  ["charms", "所持済み"],
  ["wishes", "ウィッシュリスト"],
]

interface Props {
  view: CharmView
  onView: (v: CharmView) => void
  store: ReturnType<typeof useCharms>
  wishes: Wishes
}

/** 護石タブ。持っている護石と、欲しい護石（ウィッシュリスト）を切り替える */
export function CharmPage({ view, onView, store, wishes }: Props) {
  return (
    <div className="space-y-4">
      <SubTabs value={view} options={VIEWS} onChange={onView} />
      <TabBar className="max-lg:hidden">
        {VIEWS.map(([v, label]) => (
          <Tab key={v} selected={view === v} onClick={() => onView(v)}>
            {label}
          </Tab>
        ))}
      </TabBar>
      {view === "charms" ? <Owned store={store} /> : <WishList wishes={wishes} charms={store} />}
    </div>
  )
}

/** 左で護石を登録し、右に登録した護石を並べる。登録した護石は、すべてをまとめて検索する */
function Owned({ store }: { store: ReturnType<typeof useCharms> }) {
  const { charms } = store
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[23rem_1fr]">
      <AddForm store={store} />
      <section className="min-w-0 space-y-3">
        <div className="flex min-h-9 items-center gap-3 px-1 text-sm">
          <span>
            登録した護石 <span className="font-semibold tabular-nums">{charms.length}</span> 個
          </span>
          <span className="text-xs text-muted-foreground">
            {charms.length > 0 ? "すべてを使って検索します" : "登録していないときは、護石なしで検索します"}
          </span>
        </div>
        {charms.length === 0 ? (
          <div className="grid h-40 place-items-center glass rounded-2xl border border-dashed text-sm text-muted-foreground">
            まだ登録していません
          </div>
        ) : (
          <div className="glass divide-y rounded-2xl border px-2 py-1">
            {charms.map((c) => (
              <CharmRow key={c.id} charm={c} store={store} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function CharmRow({ charm: c, store }: { charm: RegisteredCharm; store: ReturnType<typeof useCharms> }) {
  const label = charmLabel(toCharm(c))
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5">
      {/* 第1スキル・第2スキル・スロットを決まった幅の列にして、行どうしで位置をそろえる */}
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,9rem)_minmax(0,9rem)_auto] items-center">
        <SkillText s={c.skill1} />
        {c.skill2 ? <SkillText s={c.skill2} /> : <span className="h-[1.5px] w-3 rounded-full bg-muted-foreground/50" aria-label="第2スキルなし" />}
        <Slots n={c.slots} />
      </div>
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => setEditing(true)}
        className="text-muted-foreground"
        aria-label={`${label} の編集`}
        title="編集"
      >
        <Pencil />
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => setConfirming(true)}
        className="text-muted-foreground"
        aria-label={`${label} の削除`}
        title="削除"
      >
        <Trash2 />
      </Button>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>護石の編集</DialogTitle>
          </DialogHeader>
          <CharmForm
            initial={c}
            isDuplicate={(next) => isOwned(store.charms.filter((x) => x.id !== c.id), next)}
            onSubmit={(next) => {
              store.update(c.id, next)
              setEditing(false)
            }}
            submitLabel={
              <>
                <Check />
                保存
              </>
            }
          />
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={confirming} onOpenChange={setConfirming} title="護石の削除" onConfirm={() => store.remove(c.id)}>
        <div className="text-muted-foreground">{label}</div>
      </ConfirmDialog>
    </div>
  )
}

function SkillText({ s }: { s: CharmSkill }) {
  return (
    <span className={cn(s.points < 0 && "text-destructive")}>
      {s.system}
      <span className="tabular-nums">{fmt(s.points)}</span>
    </span>
  )
}

/** 新しい護石を登録する枠 */
function AddForm({ store }: { store: ReturnType<typeof useCharms> }) {
  // 登録するたびに変えて、入力欄を空に戻す
  const [round, setRound] = useState(0)
  return (
    <section className="glass space-y-4 rounded-2xl border p-4 lg:sticky lg:top-4">
      <h2 className="text-sm font-semibold">護石を追加</h2>
      <CharmForm
        key={round}
        // 続けて登録しやすいように、第1スキルの欄に戻る
        focusOnMount={round > 0}
        isDuplicate={(c) => isOwned(store.charms, c)}
        onSubmit={(c) => {
          store.add(c)
          setRound(round + 1)
        }}
        submitLabel={
          <>
            <Plus />
            追加
          </>
        }
      />
    </section>
  )
}

interface FormBase {
  /** 最初に入れておく護石。なければ空から始める */
  initial?: CharmDraft
  /** もう登録してある護石か */
  isDuplicate: (c: Charm) => boolean
  submitLabel: React.ReactNode
  focusOnMount?: boolean
  /** スロットと決定ボタンのあいだに足す欄 */
  children?: React.ReactNode
}

type CharmFormProps = FormBase &
  (
    | { onSubmit: (c: Omit<RegisteredCharm, "id">) => void; onSubmitDraft?: undefined }
    /** 第1スキルを指定しなくても決定できるようにする */
    | { onSubmit?: undefined; onSubmitDraft: (c: CharmDraft) => void }
  )

/** 護石の入力欄。選べる系統とポイントは、ゲームで出うる範囲（data/amulets.json）に絞る */
export function CharmForm({ initial, isDuplicate, onSubmit, onSubmitDraft, submitLabel, focusOnMount, children }: CharmFormProps) {
  const [s1, setS1] = useState<CharmSkillInput | null>(initial?.skill1 ?? null)
  const [s2, setS2] = useState<CharmSkillInput | null>(initial?.skill2 ?? null)
  const [slots, setSlots] = useState(initial?.slots ?? 0)
  const draft = !!onSubmitDraft

  const changeS1 = (next: CharmSkillInput | null) => {
    setS1(next)
    // 第1スキルを変えて、第2スキルが付かなくなったら外す。ポイントだけが付かなくなったら、選び直してもらう
    if (!s2) return
    if (!next && !draft) return setS2(null)
    if (!skill2Systems(next).includes(s2.system)) return setS2(null)
    if (s2.points !== null && !skill2Points(next, s2.system).includes(s2.points)) setS2({ ...s2, points: null })
  }

  // 入力が足りないうち（ポイントを選んでいないスキルがあるなど）は null
  const candidate: CharmDraft | null =
    (s1 === null ? draft && !!(s2 || slots) : isFilled(s1)) && (s2 === null || isFilled(s2))
      ? { skill1: (s1 as CharmSkill | null) ?? undefined, skill2: s2 ?? undefined, slots }
      : null
  const duplicate = !!candidate && isDuplicate(toCharm(candidate))
  const possible = candidate && isPossible(candidate)

  const submit = () => {
    if (!candidate || !possible || duplicate) return
    if (onSubmitDraft) onSubmitDraft(candidate)
    else if (candidate.skill1) onSubmit({ ...candidate, skill1: candidate.skill1 })
  }

  return (
    <div className="space-y-4">
      <Field label="第1スキル">
        <SystemPicker
          autoFocus={focusOnMount}
          title="第1スキル"
          items={skill1Systems}
          value={s1?.system ?? null}
          onChange={(system) => changeS1(system === null ? null : { system, points: null })}
          none={draft ? "指定なし" : undefined}
          placeholder={draft ? "指定なし" : "スキルを選択"}
        />
        <PointSelect
          label="第1スキルのポイント"
          value={s1?.points ?? null}
          options={s1 ? skill1Points(s1.system) : []}
          onChange={(points) => changeS1({ ...s1!, points })}
        />
      </Field>
      <Field label="第2スキル">
        <SystemPicker
          title="第2スキル"
          none={draft ? "指定なし" : "なし"}
          items={s1 || draft ? skill2Systems(s1) : []}
          value={s2?.system ?? null}
          onChange={(system) => setS2(system === null ? null : { system, points: null })}
          placeholder={draft ? "指定なし" : s1 ? "なし" : "第1スキルを先に"}
          disabled={!s1 && !draft}
        />
        <PointSelect
          label="第2スキルのポイント"
          value={s2?.points ?? null}
          options={s2 ? skill2Points(s1, s2.system) : []}
          onChange={(points) => setS2({ ...s2!, points })}
        />
      </Field>
      <Field label="スロット">
        {[0, 1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={slots === n}
            onClick={() => setSlots(n)}
            className={cn(
              "h-8 min-w-10 rounded-md border px-2 text-sm tabular-nums hover:bg-accent",
              slots === n && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            {n}
          </button>
        ))}
      </Field>
      {children}
      <Button size="lg" className="w-full" disabled={!possible || duplicate} onClick={submit}>
        {duplicate ? "登録済み" : submitLabel}
      </Button>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}

const isFilled = (s: CharmSkillInput | null): s is CharmSkill => s !== null && s.points !== null

interface PointSelectProps {
  label: string
  value: number | null
  /** 選べるポイント。空のときは押せない */
  options: number[]
  onChange: (v: number) => void
}

function PointSelect({ label, value, options, onChange }: PointSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(v)} disabled={options.length === 0}>
      <SelectTrigger aria-label={label} className="w-20 shrink-0 tabular-nums">
        <SelectValue>{(v: number | null) => (v === null ? "" : fmt(v))}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((v) => (
          <SelectItem key={v} value={v} className="tabular-nums">
            {fmt(v)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const fmt = (v: number) => (v > 0 ? `+${v}` : String(v))
