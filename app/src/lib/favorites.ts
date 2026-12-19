import { useCallback, useState } from "react"

/** お気に入りのスキルの系統。ブラウザに保存して、スキル選択のポップアップの一番上に並べる */
const KEY = "skill-simu:favorite-skills"

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []
  } catch {
    return []
  }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<string[]>(load)
  const toggle = useCallback((system: string) => {
    setFavorites((prev) => {
      const next = prev.includes(system) ? prev.filter((s) => s !== system) : [...prev, system]
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        // 保存できない環境（プライベートモードなど）では、開いている間だけ覚える
      }
      return next
    })
  }, [])
  return [favorites, toggle] as const
}
