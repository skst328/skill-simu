import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { charmsOf, type Choices, copyPick, emptyPick, type PickedCharm } from "@/lib/picked-charms"
import { cn } from "@/lib/utils"
import type { WishMarks } from "@/lib/wishes"
import { NumberInput } from "./number-input"
import { SaveButton } from "./save-button"
import { ArmorIcon } from "./stat-icons"

/** 護石ごとに出す装備の件数の初期値 */
export const DEFAULT_LIMIT = 5

export interface PickedProps {
  picks: PickedCharm[]
  onChange: (picks: PickedCharm[]) => void
  choices: Choices
  limit: number
  onLimit: (n: number) => void
  running: boolean
  onSearch: () => void
  wishes: WishMarks
}

/** 装備検索する護石。1つずつ、スキル・値・スロットを選ぶ */
export function PickedCharms({ picks, onChange, choices, limit, onLimit, running, onSearch, wishes, className }: PickedProps & { className?: string }) {
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex h-10 shrink-0 items-center px-4 text-sm font-semibold">装備検索する護石</div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        <div className={cn(GRID, "text-center text-xs text-muted-foreground")}>
          <span>スキル</span>
          <span>値</span>
          <span>スロ</span>
        </div>
        {picks.map((p) => (
          <Row
            key={p.id}
            pick={p}
            choices={choices}
            wishes={wishes}
            onChange={(next) => onChange(picks.map((x) => (x.id === p.id ? next : x)))}
            onRemove={() => onChange(picks.length > 1 ? picks.filter((x) => x.id !== p.id) : [emptyPick()])}
          />
        ))}
        {/* 値だけ変えて並べることが多いので、最後の護石を写して足す */}
        <Button variant="ghost" size="sm" className="-ml-2.5 text-primary" onClick={() => onChange([...picks, copyPick(picks.at(-1)!)])}>
          <Plus />
          護石を追加
        </Button>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 border-t p-3">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          護石ごとに
          <NumberInput value={limit} initial={DEFAULT_LIMIT} onChange={(n) => onLimit(Math.max(1, n))} className="w-14 text-foreground" />件
        </label>
        <SearchButton picks={picks} running={running} onSearch={onSearch} />
      </div>
    </div>
  )
}

export function SearchButton({ picks, running, onSearch }: Pick<PickedProps, "picks" | "running" | "onSearch">) {
  return (
    <Button size="lg" disabled={running || charmsOf(picks).length === 0} onClick={onSearch}>
      <ArmorIcon />
      装備検索
    </Button>
  )
}

/**
 * スキル・値・スロット・ウィッシュリスト・削除の列。スキルの列は、一番長い名前（5文字ほど）が収まる幅を残す。
 * 2つのボタンは、押し間違えないように間をあける。一番狭い幅では並べると近すぎるので、ウィッシュリストをスロットの下に置く
 */
const GRID = "grid grid-cols-[minmax(0,1fr)_3.5rem_3rem_2.375rem_2.625rem] items-center gap-1.5 max-[359px]:grid-cols-[minmax(0,1fr)_3.5rem_3rem_2.5rem]"

interface RowProps {
  pick: PickedCharm
  choices: Choices
  wishes: WishMarks
  onChange: (p: PickedCharm) => void
  onRemove: () => void
}

/** 護石1つ。スキル1とスキル2を上下に並べる */
function Row({ pick: p, choices, wishes, onChange, onRemove }: RowProps) {
  const charm = charmsOf([p]).at(0)
  const change = (v: Partial<PickedCharm>) => onChange(choices.fit({ ...p, ...v }))
  return (
    <div className={cn(GRID, "border-b py-2.5")}>
      <SystemSelect label="スキル1" value={p.system1} options={choices.systems1} onChange={(system1) => change({ system1, points1: null })} />
      <NumberSelect label="スキル1の値" value={p.points1} options={choices.points1(p)} onChange={(points1) => change({ points1 })} />
      <SystemSelect label="スキル2" value={p.system2} options={choices.systems2(p)} onChange={(system2) => change({ system2, points2: null })} />
      <NumberSelect label="スキル2の値" value={p.points2} options={choices.points2(p)} onChange={(points2) => change({ points2 })} />
      <div className="col-start-3 row-start-1 row-end-3 max-[359px]:row-end-2">
        <NumberSelect label="スロット" value={p.slots} options={choices.slots(p)} onChange={(slots) => change({ slots })} />
      </div>
      <SaveButton
        to="wishes"
        {...(charm ? wishes.mark(charm) : { saved: false })}
        disabled={!charm}
        onClick={() => wishes.toggle(charm!)}
        className="col-start-4 row-start-1 row-end-3 ml-auto h-9 w-8 max-[359px]:col-start-3 max-[359px]:row-start-2 max-[359px]:mx-auto xl:h-8"
      />
      <Button
        variant="outline"
        size="icon-sm"
        onClick={onRemove}
        aria-label="護石の削除"
        title="護石の削除"
        className="col-start-5 row-start-1 row-end-3 ml-auto h-9 w-8 text-muted-foreground max-[359px]:col-start-4 max-[359px]:row-end-2 xl:h-8"
      >
        <Trash2 />
      </Button>
    </div>
  )
}

/** 何でもよいところは、必要な護石の一覧と同じく「–」で出す */
const systemName = (s: string | null) => s ?? "–"

interface SystemSelectProps {
  label: string
  value: string | null | undefined
  options: (string | null)[]
  onChange: (v: string | null) => void
}

function SystemSelect({ label, value, options, onChange }: SystemSelectProps) {
  // Select の null は「選んでいない」を表すので、位置で持つ
  const index = value === undefined ? null : options.indexOf(value)
  return (
    <Select value={index} onValueChange={(i) => i !== null && onChange(options[i])} disabled={options.length === 0}>
      <SelectTrigger aria-label={label} className="h-9 w-full min-w-0 gap-1 px-2 xl:h-8">
        <SelectValue>{(i: number | null) => (i === null ? <span className="text-muted-foreground">{label}</span> : systemName(options[i]))}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((s, i) => (
          <SelectItem key={s ?? ""} value={i}>
            {systemName(s)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

interface NumberSelectProps {
  label: string
  value: number | null
  /** 大きい順。空のときは押せない */
  options: number[]
  onChange: (v: number) => void
}

function NumberSelect({ label, value, options, onChange }: NumberSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(v)} disabled={options.length === 0}>
      <SelectTrigger aria-label={label} className="h-9 w-full gap-1 px-2 tabular-nums xl:h-8">
        <SelectValue>{(v: number | null) => v ?? ""}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((v) => (
          <SelectItem key={v} value={v} className="tabular-nums">
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
