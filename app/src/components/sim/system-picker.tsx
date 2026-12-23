import { Check, ChevronDown } from "lucide-react"
import { useState } from "react"

import { searchSystems, skillRows } from "@/lib/catalog"
import { cn } from "@/lib/utils"
import { NoItems, SearchDialog } from "./search-dialog"

interface Props {
  /** 表示したときに、この欄にフォーカスを置く */
  autoFocus?: boolean
  /** ポップアップの見出し */
  title: string
  items: string[]
  value: string | null
  onChange: (v: string | null) => void
  placeholder: string
  disabled?: boolean
  /** 「なし」も選べるようにする */
  optional?: boolean
}

/** 護石に付く系統を選ぶ欄。押すとポップアップが開き、1つ選ぶと閉じる */
export function SystemPicker({ autoFocus, title, items, value, onChange, placeholder, disabled, optional }: Props) {
  const [open, setOpen] = useState(false)
  const pick = (v: string | null) => {
    onChange(v)
    setOpen(false)
  }
  return (
    <>
      <button
        autoFocus={autoFocus}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${title}: ${value ?? placeholder}`}
        className="flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-sm border border-input px-2.5 text-sm outline-none hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:bg-input/50 disabled:opacity-50 dark:bg-input/30"
      >
        <span className={cn("truncate", !value && "text-muted-foreground")}>{value ?? placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </button>
      <SearchDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        placeholder="スキル名で絞り込み（例: 達人）"
        // 絞り込んだときだけ、Enter で一番上を選ぶ
        onEnter={(query) => {
          const [first] = searchSystems(items, query)
          if (query.trim() && first) pick(first)
        }}
      >
        {(query) => {
          const found = searchSystems(items, query)
          return (
            <>
              <div className="divide-y">
                {optional && !query.trim() && <Row name="なし" selected={value === null} onClick={() => pick(null)} />}
                {found.map((s) => (
                  <Row
                    key={s}
                    name={s}
                    skills={skillRows.filter((r) => r.system === s).map((r) => r.title)}
                    selected={s === value}
                    onClick={() => pick(s)}
                  />
                ))}
              </div>
              {!found.length && <NoItems>見つかりません</NoItems>}
            </>
          )
        }}
      </SearchDialog>
    </>
  )
}

interface RowProps {
  name: string
  skills?: string[]
  selected: boolean
  onClick: () => void
}

/** 1行。系統名と、その系統で発動するスキル */
function Row({ name, skills = [], selected, onClick }: RowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn("flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left hover:bg-accent/50", selected && "bg-primary/10")}
    >
      <span className="w-28 shrink-0">{name}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{skills.join("・")}</span>
      {selected && <Check className="size-4 shrink-0 text-primary" />}
    </button>
  )
}
