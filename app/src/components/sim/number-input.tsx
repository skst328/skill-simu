import { useState } from "react"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** 数値の入力欄。初期値のままなら空にして薄い文字で出し、消さずに打ち込めるようにする */
export function NumberInput({ value, initial, onChange, className }: { value: number; initial: number; onChange: (n: number) => void; className?: string }) {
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
      className={cn("h-8 w-24 text-right tabular-nums", className)}
    />
  )
}
