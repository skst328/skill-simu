import { cn } from "@/lib/utils"
import { ChangedDot } from "./changed-dot"

interface Props<T extends string> {
  value: T
  options: [value: T, label: string][]
  onChange: (v: T) => void
  /** 条件が変わった印を付ける選択肢 */
  changed?: T
}

/** 狭い幅での、タブの中の画面の切り替え。下の帯のタブとも、画面の中の下線のタブとも違う形にする */
export function SubTabs<T extends string>({ value, options, onChange, changed }: Props<T>) {
  return (
    <div role="tablist" className="mx-auto flex w-fit rounded-full border bg-card p-0.5 lg:hidden">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          onClick={() => onChange(v)}
          className={cn(
            "flex h-9 min-w-24 items-center justify-center gap-1.5 rounded-full px-4 text-sm whitespace-nowrap transition-colors",
            v === value ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground",
          )}
        >
          {label}
          {v === changed && <ChangedDot centered />}
        </button>
      ))}
    </div>
  )
}
