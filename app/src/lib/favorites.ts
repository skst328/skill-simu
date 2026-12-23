import { useCallback, useState } from "react"

const KEY = "skill-simu:favorite-skills"

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []
  } catch {
    return []
  }
}

export interface Favorites {
  list: string[]
  toggle: (item: string) => void
  /** ポップアップで開いているタブ。開き直しても、前に見ていたタブのままにする（お気に入りから選ぶ人は毎回そこから選ぶので） */
  tab: "all" | "favorites"
  setTab: (tab: Favorites["tab"]) => void
}

/** 検索条件のスキルのお気に入り */
export function useFavorites(): Favorites {
  const [list, setList] = useState<string[]>(load)
  const [tab, setTab] = useState<Favorites["tab"]>("all")
  const toggle = useCallback((item: string) => {
    setList((prev) => {
      const next = prev.includes(item) ? prev.filter((s) => s !== item) : [...prev, item]
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        // 保存できない環境（プライベートモードなど）では、開いている間だけ覚える
      }
      return next
    })
  }, [])
  return { list, toggle, tab, setTab }
}
