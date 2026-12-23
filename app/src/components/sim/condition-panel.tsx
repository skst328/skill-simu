import { Gem, ListPlus, Minus, Plus, RotateCcw, Search, X } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { rowOfSkill } from "@/lib/catalog"
import { type Conditions, initialConditions } from "@/lib/conditions"
import { ELEMENT_LABEL } from "@/lib/labels"
import type { useCharms } from "@/lib/charms"
import { ELEMENTS } from "@/lib/solver/types"
import { cn } from "@/lib/utils"
import { SkillDialog } from "./skill-dialog"
import { ElementIcon } from "./stat-icons"

interface Props {
  value: Conditions
  onChange: (c: Conditions) => void
  charms: ReturnType<typeof useCharms>
  onSearch: () => void
  onSearchExtra: () => void
  onSearchCharms: () => void
  running: boolean
  className?: string
}

export function ConditionPanel({ value, onChange, charms, onSearch, onSearchExtra, onSearchCharms, running, className }: Props) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const charmCount = charms.charms.length
  // 絞り込みを初期値から変えているか（変えているときだけクリアを出す）
  const filtered =
    value.minDefense !== initialConditions.minDefense ||
    value.limit !== initialConditions.limit ||
    Object.values(value.minResist).some((v) => v !== "")
  const set = <K extends keyof Conditions>(k: K, v: Conditions[K]) => onChange({ ...value, [k]: v })
  const systems = Object.keys(value.skills)

  const setSkill = (system: string, name: string | null) => {
    const skills = { ...value.skills }
    if (name) skills[system] = name
    else delete skills[system]
    set("skills", skills)
  }

  return (
    <aside className={cn("flex flex-col overflow-hidden glass rounded-2xl border lg:h-full", className)}>
      {/* スクロール領域を角から少し離して、スクロールバーが角丸で切れないようにする */}
      <div className="scroll-thin mt-2 mr-1 min-h-0 lg:mr-2 flex-1 space-y-6 overflow-y-auto px-3 pt-2 pb-4">
        <Section title="装備">
          <Row label="防具">
            <Segmented
              value={value.job}
              options={[
                ["blade", "剣士用"],
                ["gun", "ガンナー用"],
              ]}
              onChange={(v) => set("job", v as Conditions["job"])}
            />
          </Row>
          <Row label="性別">
            <Segmented
              value={value.gender}
              options={[
                ["male", "男性"],
                ["female", "女性"],
              ]}
              onChange={(v) => set("gender", v as Conditions["gender"])}
            />
          </Row>
          <Row label="武器スロット">
            <Segmented
              value={String(value.weaponSlots)}
              options={[
                ["0", "なし"],
                ["1", "1"],
                ["2", "2"],
                ["3", "3"],
              ]}
              onChange={(v) => set("weaponSlots", Number(v))}
            />
          </Row>
          <Row label="護石">
            <span className="text-sm">{charmCount > 0 ? `${charmCount}個登録済み` : "なし"}</span>
          </Row>
        </Section>

        <Section
          title="スキル"
          badge={systems.length || undefined}
          action={
            systems.length > 0 && (
              <ClearButton label="スキルをクリア" onClick={() => set("skills", {})} />
            )
          }
        >
          {systems.map((system) => (
            <SkillRow key={system} name={value.skills[system]} onChange={(n) => setSkill(system, n)} />
          ))}
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-primary hover:bg-accent/50"
          >
            <Plus className="size-4" />
            {systems.length > 0 ? "スキルを追加・変更" : "スキルを選ぶ"}
          </button>
          <SkillDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            value={value.skills}
            onChange={(skills) => set("skills", skills)}
          />
        </Section>

        <Section
          title="絞り込み"
          action={
            filtered && (
              <ClearButton
                label="絞り込みをクリア"
                onClick={() =>
                  onChange({
                    ...value,
                    minDefense: initialConditions.minDefense,
                    minResist: initialConditions.minResist,
                    limit: initialConditions.limit,
                  })
                }
              />
            )
          }
        >
          <Row label="最低防御力">
            <NumberInput value={value.minDefense} initial={initialConditions.minDefense} onChange={(n) => set("minDefense", n)} />
          </Row>
          <div className="space-y-2 px-3 py-2.5">
            <span className="text-sm text-muted-foreground">耐性の下限</span>
            <div className="-mx-1.5 grid grid-cols-5 gap-1.5">
              {ELEMENTS.map((e) => (
                <label key={e} className="flex items-center gap-0.5" title={`${ELEMENT_LABEL[e]}耐性`}>
                  <ElementIcon element={e} className="size-3.5" />
                  <Input
                    inputMode="numeric"
                    placeholder="-"
                    value={value.minResist[e]}
                    onChange={(ev) => set("minResist", { ...value.minResist, [e]: ev.target.value.replace(/[^-\d]/g, "") })}
                    className="h-7 px-0 text-center text-sm"
                  />
                </label>
              ))}
            </div>
          </div>
          <Row label="結果の上限">
            <NumberInput value={value.limit} initial={initialConditions.limit} onChange={(n) => set("limit", Math.max(1, n))} />
          </Row>
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t p-3">
        <Button size="lg" className="col-span-2" disabled={systems.length === 0 || running} onClick={onSearch}>
          <Search />
          {running ? "検索中…" : "検索する"}
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={systems.length === 0 || running}
          onClick={onSearchExtra}
          title="今の条件に、あと1つ足せるスキルを探す"
        >
          <ListPlus />
          追加スキル
        </Button>
        <Button
          variant="outline"
          size="lg"
          disabled={systems.length === 0 || running}
          onClick={onSearchCharms}
          title="今の条件を組める護石を探す"
        >
          <Gem />
          護石検索
        </Button>
      </div>
    </aside>
  )
}

/** 区画ごとのクリア（見出しの右に出す） */
function ClearButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="outline" size="icon-sm" onClick={onClick} aria-label={label} title={label} className="text-muted-foreground">
      <RotateCcw />
    </Button>
  )
}

function Section({
  title,
  badge,
  action,
  children,
}: {
  title: string
  badge?: number
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex min-h-7 items-center gap-2 px-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {badge !== undefined && <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{badge}</span>}
        <div className="ml-auto">{action}</div>
      </div>
      <div className="divide-y rounded-xl border bg-background/50">{children}</div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      <span className="w-24 shrink-0 text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function Segmented({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <ToggleGroup value={[value]} onValueChange={(v) => v[0] && onChange(v[0])} variant="outline" size="sm">
      {options.map(([v, label]) => (
        <ToggleGroupItem
          key={v}
          value={v}
          // 選んでいるほうをアクセントの色で塗りつぶして、どれを選んでいるかを一目で分かるようにする
          className="min-w-10 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground"
        >
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** 数値の入力欄。初期値のままなら空にして薄い文字で出し、消さずに打ち込めるようにする */
function NumberInput({ value, initial, onChange }: { value: number; initial: number; onChange: (n: number) => void }) {
  // 打っている途中の文字。途中で初期値と同じ数になっても（200 → 2000）、消えないようにする
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Input
      inputMode="numeric"
      placeholder={String(initial)}
      value={draft ?? (value === initial ? "" : String(value))}
      onChange={(e) => {
        const s = e.target.value.replace(/[^\d]/g, "")
        setDraft(s)
        onChange(s === "" ? initial : Number(s))
      }}
      onBlur={() => setDraft(null)}
      className="h-8 w-24 text-right tabular-nums"
    />
  )
}

/** 選んだスキル1つ。−/＋ で同じ系統のスキルのレベルを上げ下げする（見切り+1 ⇔ +2 ⇔ +3） */
function SkillRow({ name, onChange }: { name: string; onChange: (name: string | null) => void }) {
  // 気絶確率半減 / 気絶無効 のように名前が違うスキルは別のスキルとして扱い、−/＋ では切り替えない
  const levels = rowOfSkill(name)?.levels ?? []
  const i = levels.findIndex((o) => o.name === name)
  const cur = levels[i]
  return (
    <div className="flex items-center gap-2 px-2 py-1.5">
      <button
        type="button"
        onClick={() => onChange(null)}
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={`${name} を外す`}
      >
        <X className="size-4" />
      </button>
      <div className="min-w-0 flex-1 truncate text-sm" title={cur?.description}>
        {name}
      </div>
      {levels.length > 1 && (
        <div className="flex shrink-0 items-center">
          <Button variant="ghost" size="icon-sm" disabled={i <= 0} onClick={() => onChange(levels[i - 1].name)} aria-label="レベルを下げる">
            <Minus />
          </Button>
          <span className="w-5 text-center text-xs text-muted-foreground tabular-nums">
            {i + 1}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={i >= levels.length - 1}
            onClick={() => onChange(levels[i + 1].name)}
            aria-label="レベルを上げる"
          >
            <Plus />
          </Button>
        </div>
      )}
    </div>
  )
}

