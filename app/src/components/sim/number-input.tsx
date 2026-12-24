import { useState } from "react"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface Props {
  value: number
  initial: number
  onChange: (n: number) => void
  /** 読み上げ用の名前。見出しの label で囲んでいないときに付ける */
  label?: string
  className?: string
}

/** 数値の入力欄。初期値のままなら空にして薄い文字で出し、消さずに打ち込めるようにする */
export function NumberInput({ value, initial, onChange, label, className }: Props) {
  // 打っている途中の文字。途中で初期値と同じ数になっても（200 → 2000）、消えないようにする
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Input
      inputMode="numeric"
      aria-label={label}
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
