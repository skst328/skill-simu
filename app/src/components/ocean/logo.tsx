import { cn } from "@/lib/utils"

// アプリのマーク。1色の四角に3本の波。public/favicon.svg も同じ形（色は light の --primary）
const WAVE = "c2.2-2 4.5-2 6.8 0s4.6 2 6.8 0 4.6-2 6.8 0"

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary text-primary-foreground shadow-md shadow-primary/25 ring-1 ring-white/25 ring-inset", className)}>
      <svg viewBox="0 0 40 40" className="size-full" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
        <path d={`M9 16${WAVE}`} />
        <path d={`M9 22${WAVE}`} />
        <path d={`M9 28${WAVE}`} />
      </svg>
    </span>
  )
}
