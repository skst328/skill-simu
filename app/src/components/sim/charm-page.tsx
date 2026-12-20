import { Minus, Plus, Trash2 } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { levelsOf, normalize } from "@/lib/catalog"
import {
  type CharmSkill,
  isPossible,
  type RegisteredCharm,
  skill1Range,
  skill1Systems,
  skill2Range,
  skill2Systems,
  toCharm,
  type useCharms,
} from "@/lib/charms"
import { charmLabel } from "@/lib/solver/solve"
import { cn } from "@/lib/utils"
import { Slots } from "./slots"

const SKILL1_INPUT = "charm-skill1"

/**
 * 護石タブ。左で護石を登録し、右に登録した護石を並べる。登録した護石は、すべてをまとめて検索する
 */
export function CharmPage({ store }: { store: ReturnType<typeof useCharms> }) {
  const { charms, remove } = store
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
              <CharmRow key={c.id} charm={c} onRemove={() => remove(c.id)} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function CharmRow({ charm: c, onRemove }: { charm: RegisteredCharm; onRemove: () => void }) {
  const label = charmLabel(toCharm(c))
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5">
      {/* 第1スキル・第2スキル・スロットを決まった幅の列にして、行どうしで位置をそろえる */}
      <div className="grid min-w-0 flex-1 grid-cols-[9rem_9rem_auto] items-center">
        <SkillText s={c.skill1} />
        {c.skill2 ? <SkillText s={c.skill2} /> : <span className="h-[1.5px] w-3 rounded-full bg-muted-foreground/50" aria-label="第2スキルなし" />}
        <Slots n={c.slots} />
      </div>
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => setConfirming(true)}
        className="text-muted-foreground"
        aria-label={`${label} を削除`}
        title="削除"
      >
        <Trash2 />
      </Button>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>護石を削除しますか？</DialogTitle>
            <DialogDescription>{label}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>やめる</DialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false)
                onRemove()
              }}
            >
              削除する
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SkillText({ s }: { s: CharmSkill }) {
  return (
    <span className={cn(s.points < 0 && "text-destructive")}>
      {s.system}
      <span className="tabular-nums">{s.points > 0 ? `+${s.points}` : s.points}</span>
    </span>
  )
}

/** 新しい護石の入力欄。選べる系統とポイントは、ゲームで出うる範囲（data/amulets.json）に絞る */
function AddForm({ store }: { store: ReturnType<typeof useCharms> }) {
  const [s1, setS1] = useState<CharmSkill | null>(null)
  const [s2, setS2] = useState<CharmSkill | null>(null)
  const [slots, setSlots] = useState(0)

  const r1 = s1 && skill1Range(s1.system)
  const s2Systems = s1 ? skill2Systems(s1) : []
  const r2 = s1 && s2 && skill2Range(s1, s2.system)

  const pickS1 = (system: string | null) => {
    if (!system) return (setS1(null), setS2(null))
    const r = skill1Range(system)!
    const next = { system, points: r.max }
    setS1(next)
    fitS2(next, s2)
  }
  // 第1スキルを変えたら、第2スキルが付かなくなるか範囲を外れることがあるので合わせる
  const fitS2 = (first: CharmSkill, second: CharmSkill | null) => {
    if (!second) return
    const r = skill2Range(first, second.system)
    if (!r || second.system === first.system) setS2(null)
    else setS2({ system: second.system, points: clampNonZero(second.points, r) })
  }
  const setP1 = (points: number) => {
    const next = { system: s1!.system, points }
    setS1(next)
    fitS2(next, s2)
  }
  const pickS2 = (system: string | null) => {
    if (!system || !s1) return setS2(null)
    setS2({ system, points: skill2Range(s1, system)!.max })
  }

  const candidate = s1 && { skill1: s1, skill2: s2 ?? undefined, slots }
  const duplicate =
    candidate && store.charms.some((c) => charmLabel(toCharm(c)) === charmLabel(toCharm(candidate)))
  const possible = candidate && isPossible(candidate)

  const submit = () => {
    if (!candidate || !possible || duplicate) return
    store.add(candidate)
    setS1(null)
    setS2(null)
    setSlots(0)
    // 続けて登録しやすいように、第1スキルの入力欄に戻る。タッチの端末では、キーボードが開いてしまうので戻らない
    if (matchMedia("(pointer: fine)").matches) document.getElementById(SKILL1_INPUT)?.focus()
  }

  return (
    <section className="glass space-y-4 rounded-2xl border p-4 lg:sticky lg:top-4">
      <h2 className="text-sm font-semibold">護石を追加</h2>
      <Field label="第1スキル">
        <SystemPicker id={SKILL1_INPUT} items={skill1Systems} value={s1?.system ?? null} onChange={pickS1} placeholder="スキル名を入力" />
        <Stepper value={s1?.points} range={r1} onChange={setP1} />
      </Field>
      <Field label="第2スキル">
        <SystemPicker
          items={s2Systems}
          value={s2?.system ?? null}
          onChange={pickS2}
          placeholder={s1 ? "なし" : "第1スキルを先に"}
          disabled={!s1}
        />
        <Stepper value={s2?.points} range={r2} onChange={(points) => setS2({ system: s2!.system, points })} skipZero />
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
      <Button size="lg" className="w-full" disabled={!possible || !!duplicate} onClick={submit}>
        <Plus />
        {duplicate ? "登録済み" : "追加"}
      </Button>
    </section>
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

const clamp = (v: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, v))
/** 第2スキルの 0 は「付いていない」と同じなので、0 を避ける */
const clampNonZero = (v: number, r: { min: number; max: number }) => {
  const c = clamp(v, r)
  return c !== 0 ? c : r.max > 0 ? 1 : -1
}

function Stepper({
  value,
  range,
  onChange,
  skipZero,
}: {
  value: number | undefined
  range: { min: number; max: number } | null | undefined
  onChange: (v: number) => void
  skipZero?: boolean
}) {
  const disabled = value === undefined || !range
  const step = (d: number) => {
    if (disabled) return
    let v = value + d
    if (skipZero && v === 0) v += d
    if (v >= range.min && v <= range.max) onChange(v)
  }
  const [text, setText] = useState<string | null>(null) // 入力中の文字（"-" だけのときなど）
  return (
    <div className="flex items-center gap-1" title={range ? `${fmt(range.min)}〜${fmt(range.max)}` : undefined}>
      <Button variant="outline" size="icon-sm" disabled={disabled || value - 1 < range.min} onClick={() => step(-1)} aria-label="ポイントを下げる">
        <Minus />
      </Button>
      <Input
        inputMode="numeric"
        disabled={disabled}
        value={text ?? (value === undefined ? "" : fmt(value))}
        onChange={(e) => {
          const s = e.target.value.replace(/[^-+\d]/g, "")
          setText(s)
          const n = Number(s)
          if (!disabled && s !== "" && Number.isInteger(n) && !(skipZero && n === 0) && n >= range.min && n <= range.max) onChange(n)
        }}
        onBlur={() => setText(null)}
        className="h-8 w-12 px-1 text-center tabular-nums"
        aria-label="ポイント"
      />
      <Button variant="outline" size="icon-sm" disabled={disabled || value + 1 > range.max} onClick={() => step(1)} aria-label="ポイントを上げる">
        <Plus />
      </Button>
    </div>
  )
}

const fmt = (v: number) => (v > 0 ? `+${v}` : String(v))

/** 系統を入力で探して選ぶ。系統名のほか、系統の中のスキル名でも当たる（「見切り」で達人） */
function SystemPicker({
  id,
  items,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  id?: string
  items: string[]
  value: string | null
  onChange: (v: string | null) => void
  placeholder: string
  disabled?: boolean
}) {
  return (
    <Combobox
      items={items}
      value={value}
      onValueChange={(v) => onChange((v as string | null) ?? null)}
      filter={(item, q) => {
        const nq = normalize(q.trim())
        return !nq || searchKey(item as string).includes(nq)
      }}
      autoHighlight
    >
      <ComboboxInput id={id} placeholder={placeholder} disabled={disabled} showClear={!!value} className="min-w-0 flex-1" />
      <ComboboxContent>
        <ComboboxEmpty>見つかりません</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

const keyCache = new Map<string, string>()
function searchKey(system: string): string {
  let k = keyCache.get(system)
  if (k === undefined) {
    k = normalize([system, ...levelsOf(system).map((l) => l.name)].join(" "))
    keyCache.set(system, k)
  }
  return k
}
