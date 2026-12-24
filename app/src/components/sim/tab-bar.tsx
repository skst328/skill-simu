import { cn } from "@/lib/utils"

/** 画面の中の切り替え。ヘッダのタブと同じ段に見えないように、文字を小さくし、端から端までの区切り線は引かない */
export function TabBar({ children }: { children: React.ReactNode }) {
  return (
    <div role="tablist" className="flex gap-1">
      {children}
    </div>
  )
}

export function Tab({ selected, disabled, onClick, children }: { selected: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "border-b-2 px-3 py-1 text-sm whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50",
        selected ? "border-foreground/50" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}
