/**
 * 装備検索する護石の入力。ゲームで出て、条件も組める護石だけを選べるようにする。
 * 必要な護石の一覧には組める・組めないの境目がすべて入っているので、組めるかどうかは一覧と比べるだけで分かる
 */
import { amulets } from "./charms"
import { MAX_POINTS } from "./solver/charm-engine"
import { makeCatalog, type NeededCharm, type Want } from "./solver/charm-search"
import { charmLabel } from "./solver/solve"
import type { Charm } from "./solver/types"

/** 系統。null は「何でもよい」、undefined はまだ選んでいない */
type System = string | null | undefined

export interface PickedCharm {
  /** 欄を見分ける番号。保存はしない */
  id: number
  system1: System
  system2: System
  /** 値は、組める護石になるまで null */
  points1: number | null
  points2: number | null
  slots: number | null
}

const { exactSlots } = makeCatalog(amulets)

let lastId = 0
export const emptyPick = (): PickedCharm => ({ id: ++lastId, system1: undefined, system2: undefined, points1: null, points2: null, slots: null })
export const copyPick = (p: PickedCharm): PickedCharm => ({ ...p, id: ++lastId })

/** 入力の済んだ護石。スキルを逆に付けただけのものなど、中身が同じ護石は1つにする */
export function charmsOf(picks: PickedCharm[]): Charm[] {
  const found = new Map<string, Charm>()
  for (const p of picks) {
    if (p.slots === null) continue
    const skills: Want[] = []
    if (p.system1) skills.push([p.system1, p.points1!])
    if (p.system2) skills.push([p.system2, p.points2!])
    const key = `${skills.map(String).sort()}/${p.slots}`
    if (!found.has(key)) found.set(key, { skills: Object.fromEntries(skills), slots: p.slots })
  }
  return [...found.values()]
}

/** 中身が同じ護石なら同じになる文字列。入力の済んでいない欄は空 */
export const pickKey = (p: PickedCharm) => charmsOf([p]).map(charmLabel).join()

/** 一覧で選んだ護石を欄に入れる。もう入っていれば外す */
export function togglePick(picks: PickedCharm[], pick: PickedCharm): PickedCharm[] {
  const key = pickKey(pick)
  // 入力の済んでいない欄は、選んだ護石で置き換える
  const rest = picks.filter((p) => p.slots !== null && pickKey(p) !== key)
  const next = picks.some((p) => pickKey(p) === key) ? rest : [...rest, pick]
  return next.length > 0 ? next : [emptyPick()]
}

/** 上限から下へ並べたポイント */
const POINTS = Array.from({ length: MAX_POINTS }, (_, i) => MAX_POINTS - i)
/** 前の値に一番近い選択肢。前の値がなければ、一番高いもの */
const nearest = (options: number[], prev: number | null) =>
  options.length === 0 ? null : prev === null ? options[0] : options.reduce((a, b) => (Math.abs(b - prev) < Math.abs(a - prev) ? b : a))

export type Choices = ReturnType<typeof makeChoices>

/**
 * 選べる値を答える。値の選択肢は、上の欄から順に決まる（スキル1の値 → スキル2の値 → スロット）。
 * systems は、選択肢に出す系統（条件のスキルと、必要な護石の一覧にあるスキル）
 */
export function makeChoices(systems: string[], needed: NeededCharm[]) {
  const want = (s: string | null, p: number | null): Want | null => (s && p ? [s, p] : null)
  /** スロットの選択肢。空なら、その値の護石は出ないか、条件を組めない */
  const slots = (a: Want | null, b: Want | null): number[] => {
    const max = exactSlots(a, b)
    const enough = needed.filter((n) => [n.skill1, n.skill2].every((s) => !s || [a, b].some((w) => w && w[0] === s[0] && w[1] >= s[1])))
    const min = Math.min(...enough.map((n) => n.slots))
    return [3, 2, 1, 0].filter((s) => min <= s && s <= max)
  }
  const points2 = (a: Want | null, system2: string | null) => (system2 ? POINTS.filter((p) => slots(a, [system2, p]).length > 0) : [])
  const reachable = (a: Want | null, system2: string | null) => (system2 ? POINTS.some((p) => slots(a, [system2, p]).length > 0) : slots(a, null).length > 0)
  const points1 = (system1: string | null, system2: string | null) => (system1 ? POINTS.filter((p) => reachable([system1, p], system2)) : [])
  const possible = (system1: string | null, system2: string | null) =>
    system1 ? POINTS.some((p) => reachable([system1, p], system2)) : reachable(null, system2)

  const all: (string | null)[] = [null, ...systems]
  const systems2 = new Map(all.map((a) => [a, all.filter((b) => (b === null || b !== a) && possible(a, b))]))
  const systems1 = all.filter((a) => systems2.get(a)!.length > 0)

  /** 今の値に一番近い、組める護石にする。スキルがそろわないうちは、値を空にする */
  const fit = (p: PickedCharm): PickedCharm => {
    const none = { ...p, points1: null, points2: null, slots: null }
    if (p.system1 === undefined) return { ...none, system2: undefined }
    const options = systems2.get(p.system1) ?? []
    const system2 = p.system2 !== undefined && options.includes(p.system2) ? p.system2 : options.includes(null) ? null : undefined
    if (system2 === undefined) return { ...none, system2 }
    const p1 = nearest(points1(p.system1, system2), p.points1)
    const a = want(p.system1, p1)
    const p2 = nearest(points2(a, system2), p.points2)
    return { ...p, system2, points1: p1, points2: p2, slots: nearest(slots(a, want(system2, p2)), p.slots) }
  }

  /** 一度調べたスロットの選択肢（フレーム検索で、同じ形の護石を何度も調べるため） */
  const slotsOf = new Map<string, number[]>()
  /** 護石を欄に入れた形にする。条件に関係しないスキルは「何でもよい」にする。条件を組めない護石なら null */
  const pickOf = ({ skills, slots: n }: Charm): PickedCharm | null => {
    const [a = null, b = null] = Object.entries(skills).map((w): Want | null => (systems.includes(w[0]) ? w : null))
    if ([a, b].some((w) => w && w[1] <= 0)) return null
    const key = `${a}/${b}`
    if (!slotsOf.has(key)) slotsOf.set(key, slots(a, b))
    if (!slotsOf.get(key)!.includes(n)) return null
    return { id: ++lastId, system1: a?.[0] ?? null, system2: b?.[0] ?? null, points1: a?.[1] ?? null, points2: b?.[1] ?? null, slots: n }
  }

  /** 必要な護石の一覧の1行を欄に入れた形にする。ちょうどその値の護石が出なければ、一番近いものにする */
  const pickOfNeeded = ({ skill1, skill2, slots: n }: NeededCharm): PickedCharm => {
    const p = { id: ++lastId, system1: skill1?.[0] ?? null, system2: skill2?.[0] ?? null, points1: skill1?.[1] ?? null, points2: skill2?.[1] ?? null, slots: n }
    return slots(skill1, skill2).includes(n) ? p : fit(p)
  }

  return {
    pickOf,
    pickOfNeeded,
    systems1,
    systems2: (p: PickedCharm) => (p.system1 === undefined ? [] : systems2.get(p.system1)!),
    points1: (p: PickedCharm) => (p.slots === null ? [] : points1(p.system1!, p.system2!)),
    points2: (p: PickedCharm) => (p.slots === null ? [] : points2(want(p.system1!, p.points1), p.system2!)),
    slots: (p: PickedCharm) => (p.slots === null ? [] : slots(want(p.system1!, p.points1), want(p.system2!, p.points2))),
    fit,
  }
}
