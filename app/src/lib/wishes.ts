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
  goals: Goal[]
}

/** 護石で組みたいスキル */
export interface Goal {
  id: string
  label: string
  /** 検索結果から登録したときの検索条件。手で追加したものにはない */
  query?: SearchedQuery
}

export const newGoal = (query?: SearchedQuery): Goal => ({ id: crypto.randomUUID(), label: "", query })

/** 中身が同じ護石なら、スキルの順が違っても同じになる文字列 */
export const wishKey = (c: Charm) => `${Object.entries(c.skills).map(String).sort()}/${c.slots}`

/** 組みたいスキルが同じなら同じになる文字列。武器スロットや絞り込みだけの違いは区別しない */
const queryKey = (q: SearchedQuery) => `${q.job}/${Object.entries(q.targets).map(String).sort()}`
const isFor = (g: Goal, query: SearchedQuery) => !!g.query && queryKey(g.query) === queryKey(query)
const pick = ({ skills, slots }: Charm): Charm => ({ skills, slots })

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
    // ラベルのない形（queries に検索条件だけを並べたもの）で保存されていれば、goals に直す
    return Array.isArray(v) ? v.map(({ queries, ...w }) => ({ ...w, goals: w.goals ?? (queries ?? []).map((q: SearchedQuery) => newGoal(q)) })) : []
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

  /** この護石に入っている、今のスキル（goal）と、それを除いても護石がリストにあるか（shared） */
  const mark = (c: Charm, query: SearchedQuery): WishMark => {
    const wish = wishes.find((w) => wishKey(w) === wishKey(c))
    const goal = wish?.goals.find((g) => isFor(g, query))
    return { goal, shared: !!wish && (!goal || wish.goals.length > 1) }
  }
  const add = useCallback((c: Charm, goals: Goal[]) => setWishes((ws) => [...ws, { ...pick(c), goals }]), [])
  const update = useCallback((from: Charm, c: Charm, goals: Goal[]) => {
    setWishes((ws) => ws.map((w) => (wishKey(w) === wishKey(from) ? { ...pick(c), goals } : w)))
  }, [])
  /** 護石に組みたいスキルを足す。護石がリストになければ、護石ごと足す */
  const addGoal = (c: Charm, query: SearchedQuery, label: string) => {
    const goal = { ...newGoal(query), label }
    const wish = wishes.find((w) => wishKey(w) === wishKey(c))
    if (wish) update(wish, wish, [...wish.goals, goal])
    else add(c, [goal])
  }
  /** 組みたいスキルを外す。最後の1つなら、護石ごと外す */
  const removeGoal = (c: Charm, goal: Goal) => {
    const wish = wishes.find((w) => wishKey(w) === wishKey(c))
    if (!wish) return
    const goals = wish.goals.filter((g) => g.id !== goal.id)
    if (goals.length > 0) update(wish, wish, goals)
    else remove(wish)
  }
  const remove = useCallback((c: Charm) => setWishes((ws) => ws.filter((w) => wishKey(w) !== wishKey(c))), [])
  const watch = () => setWatched({ from: frame, range, aims: new Map(wishes.map((w) => [wishKey(w), watchFrames(w, frame, range)])) })
  const clear = () => setWatched(undefined)

  return { wishes, mark, add, update, remove, addGoal, removeGoal, frame, setFrame, range, setRange, watched, watch, clear }
}

export type Wishes = ReturnType<typeof useWishes>

export interface WishMark {
  goal?: Goal
  shared: boolean
}

/** 検索結果の護石を、検索したスキルと一緒にウィッシュリストに入れたり外したりする */
export interface WishMarks {
  query: SearchedQuery | null
  mark: (c: Charm) => WishMark
  add: (c: Charm, label: string) => void
  remove: (c: Charm, goal: Goal) => void
}
