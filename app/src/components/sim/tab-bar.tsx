import { cn } from "@/lib/utils"

/** 画面の中の切り替え。ヘッダのタブと同じ段に見えないように、文字を少し小さくする */
export function TabBar({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div role="tablist" className={cn("flex gap-1", className)}>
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
        "border-b-2 px-3 py-1.5 text-[15px] whitespace-nowrap max-[359px]:px-2 transition-colors disabled:pointer-events-none disabled:opacity-50",
        selected ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}
