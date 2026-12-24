import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

interface Props {
  value: string
  options: [value: string, label: string][]
  onChange: (v: string) => void
  /** 選べない選択肢 */
  disabled?: string[]
}

/** 横に並べたボタンから1つを選ぶ */
export function Segmented({ value, options, onChange, disabled }: Props) {
  return (
    <ToggleGroup value={[value]} onValueChange={(v) => v[0] && onChange(v[0])} variant="outline" size="sm">
      {options.map(([v, label]) => (
        <ToggleGroupItem
          key={v}
          value={v}
          disabled={disabled?.includes(v)}
          // 選んでいるほうをアクセントの色で塗りつぶして、どれを選んでいるかを一目で分かるようにする
          className="min-w-10 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground"
        >
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
