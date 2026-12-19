/**
 * マイセット（保存した装備の組み合わせ）。localStorage に保存する。
 * 検索結果の1件（Result）を、そのときの条件のスキル（targets）と一緒にそのまま持つ
 */
import { useCallback, useEffect, useState } from "react"

import { charmLabel } from "./solver/solve"
import type { Result } from "./solver/types"

export interface SavedSet {
  id: string
  /** 同じ組み合わせを2回保存しないための目印 */
  key: string
  savedAt: number
  result: Result
  /** 保存したときの検索条件（系統 → 必要ポイント） */
  targets: Record<string, number>
}

/** 防具・装飾品・護石・武器スロットが同じなら同じ組み合わせ */
export function setKey(r: Result): string {
  return [
    ...r.armors.map((a) => a.name),
    ...r.decos.map((d) => `${d.name}×${d.count}@${d.place}`),
    charmLabel(r.charm),
    r.totalSlots,
  ].join("|")
}

const KEY = "skill-simu:mysets"

function load(): SavedSet[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export function useMySets() {
  const [sets, setSets] = useState<SavedSet[]>(load)
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(sets)), [sets])

  /** 保存していなければ保存し、保存していれば外す */
  const toggle = useCallback((result: Result, targets: Record<string, number>) => {
    const key = setKey(result)
    setSets((ss) =>
      ss.some((s) => s.key === key)
        ? ss.filter((s) => s.key !== key)
        : // ほかの候補（同じ働きの防具）は画面に出さないので、保存しない
          [{ id: crypto.randomUUID(), key, savedAt: Date.now(), result: { ...result, alternatives: [] }, targets }, ...ss],
    )
  }, [])
  const remove = useCallback((id: string) => setSets((ss) => ss.filter((s) => s.id !== id)), [])
  return { sets, toggle, remove }
}
