/**
 * ウィッシュリスト。欲しい護石を「これ以上のもの」という条件で持つ。localStorage に保存する。
 * いつ出るかは現在フレームで変わるので、保存せずに調べ直す
 */
import { useCallback, useEffect, useState } from "react"

import { type FrameAim, watchFrames } from "./frame-search"
import { FPS } from "./frames"
import type { Charm } from "./solver/types"
import type { SearchedQuery } from "./solver/useSolver"

/** 欲しい護石 */
export interface Wish extends Charm {
  /** この護石で組みたいスキル。登録したときの検索条件をそのまま持つ */
  queries: SearchedQuery[]
}

/** 中身が同じ護石なら、スキルの順が違っても同じになる文字列 */
export const wishKey = (c: Charm) => `${Object.entries(c.skills).map(String).sort()}/${c.slots}`

/** 組みたいスキルが同じなら同じになる文字列。武器スロットや絞り込みだけの違いは区別しない */
export const queryKey = (q: SearchedQuery) => `${q.job}/${Object.entries(q.targets).map(String).sort()}`

/** 現在フレームの上限（約1年） */
export const MAX_FRAME = 999_999_999
/** 調べるフレーム数の初期値（1日）と上限 */
export const RANGE = { initial: 86400 * FPS, max: 100_000_000 }

/** 調べた結果。from と range は、調べたときの現在フレームとフレーム数 */
export interface Watched {
  from: number
  range: number
  /** wishKey → 早い順の当たりフレーム */
  aims: Map<string, FrameAim[]>
}

const KEY = "skill-simu:wishes"

function load(): Wish[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v.map((w) => ({ ...w, queries: w.queries ?? [] })) : []
  } catch {
    return []
  }
}

export function useWishes() {
  const [wishes, setWishes] = useState<Wish[]>(load)
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(wishes)), [wishes])
  const [frame, setFrame] = useState(0)
  const [range, setRange] = useState(RANGE.initial)
  const [watched, setWatched] = useState<Watched>()

  /** この護石が、今のスキルのために入っているか（saved）と、ほかのスキルのために入っているか（shared） */
  const mark = (c: Charm, query: SearchedQuery): WishMark => {
    const wish = wishes.find((w) => wishKey(w) === wishKey(c))
    const saved = !!wish?.queries.some((q) => queryKey(q) === queryKey(query))
    return { saved, shared: !!wish && (!saved || wish.queries.length > 1) }
  }
  /** 護石に、組みたいスキルを足す。もう入っていれば外し、1つもなくなったら護石ごと外す */
  const toggle = useCallback((c: Charm, query: SearchedQuery) => {
    const key = wishKey(c)
    setWishes((ws) => {
      const wish = ws.find((w) => wishKey(w) === key)
      if (!wish) return [...ws, { ...c, queries: [query] }]
      const rest = wish.queries.filter((q) => queryKey(q) !== queryKey(query))
      const queries = rest.length < wish.queries.length ? rest : [...rest, query]
      return queries.length === 0 ? ws.filter((w) => w !== wish) : ws.map((w) => (w === wish ? { ...w, queries } : w))
    })
  }, [])
  const remove = useCallback((c: Charm) => setWishes((ws) => ws.filter((w) => wishKey(w) !== wishKey(c))), [])
  const watch = () => setWatched({ from: frame, range, aims: new Map(wishes.map((w) => [wishKey(w), watchFrames(w, frame, range)])) })
  const clear = () => setWatched(undefined)

  return { wishes, mark, toggle, remove, frame, setFrame, range, setRange, watched, watch, clear }
}

export type Wishes = ReturnType<typeof useWishes>

export interface WishMark {
  saved: boolean
  shared: boolean
}

/** 検索結果の護石を、検索したスキルと一緒にウィッシュリストに入れたり外したりする */
export interface WishMarks {
  mark: (c: Charm) => WishMark
  toggle: (c: Charm) => void
}
