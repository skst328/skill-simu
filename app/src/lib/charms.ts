/**
 * 護石の登録。登録した護石は localStorage に保存し、すべてをまとめて検索する。
 * 付けられる系統とポイントの範囲は data/amulets.json で確かめる
 */
import { useCallback, useEffect, useState } from "react"

import amuletsJson from "../../data/amulets.json"
import { skillSystems } from "./catalog"
import type { AmuletData, Range } from "./solver/charm-search"
import type { Charm } from "./solver/types"

export const amulets = amuletsJson as unknown as AmuletData
const rangesOf = new Map(amulets.systems.map((s) => [s.system, s.ranges]))

export interface CharmSkill {
  system: string
  points: number
}

/** 入力中のスキル。ポイントを選ぶまでは points が null */
export interface CharmSkillInput {
  system: string
  points: number | null
}

export interface RegisteredCharm {
  id: string
  skill1: CharmSkill
  skill2?: CharmSkill
  slots: number
}

/** 範囲のどれかに入るポイントを、大きい順に並べる。0 は「付いていない」と同じなので除く */
const pointsIn = (rs: (Range | undefined)[]): number[] => {
  const points = new Set<number>()
  for (const r of rs) if (r) for (let v = r.min; v <= r.max; v++) if (v !== 0) points.add(v)
  return [...points].sort((a, b) => b - a)
}
const inRange = (r: Range | undefined, v: number) => !!r && r.min <= v && v <= r.max

/** 第1スキルに付く系統（skills.json の順） */
export const skill1Systems: string[] = skillSystems
  .map((s) => s.system)
  .filter((s) => Object.values(rangesOf.get(s) ?? {}).some((r) => r.skill1))

/** 第1スキルに付くポイント（どれかの種類で付くもの） */
export function skill1Points(system: string): number[] {
  return pointsIn(Object.values(rangesOf.get(system) ?? {}).map((r) => r.skill1))
}

/** 第1スキルが s1 になりうる種類。ポイントを選んでいなければ、系統だけで決める */
function typesFor(s1: CharmSkillInput): string[] {
  const r = rangesOf.get(s1.system) ?? {}
  return amulets.types.filter((t) => (s1.points === null ? !!r[t]?.skill1 : inRange(r[t]?.skill1, s1.points)))
}

/** 第1スキルが s1 のときに、第2スキルに付く系統 */
export function skill2Systems(s1: CharmSkillInput): string[] {
  const ts = typesFor(s1)
  return skillSystems
    .map((s) => s.system)
    .filter((s) => s !== s1.system && ts.some((t) => rangesOf.get(s)?.[t]?.skill2))
}

/** 第1スキルが s1 のときに、第2スキルに付くポイント */
export function skill2Points(s1: CharmSkillInput, system: string): number[] {
  const r = rangesOf.get(system) ?? {}
  return pointsIn(typesFor(s1).map((t) => r[t]?.skill2))
}

/** ゲームで出うる護石か（同じ種類の護石で、第1・第2スキルのポイントがどちらも範囲に入るか） */
export function isPossible(c: Omit<RegisteredCharm, "id">): boolean {
  if (c.slots < 0 || c.slots > 3) return false
  return typesFor(c.skill1).some((t) => {
    if (!c.skill2) return true
    if (c.skill2.points === 0 || c.skill2.system === c.skill1.system) return false
    return inRange(rangesOf.get(c.skill2.system)?.[t]?.skill2, c.skill2.points)
  })
}

export function toCharm(c: Omit<RegisteredCharm, "id">): Charm {
  const skills: Record<string, number> = { [c.skill1.system]: c.skill1.points }
  if (c.skill2) skills[c.skill2.system] = c.skill2.points
  return { skills, slots: c.slots }
}

/** 護石なしで検索するときの護石 */
export const NO_CHARM: Charm = { skills: {}, slots: 0 }

const KEY = "skill-simu:charms"

function load(): RegisteredCharm[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export function useCharms() {
  const [charms, setCharms] = useState<RegisteredCharm[]>(load)
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(charms)), [charms])

  const add = useCallback((c: Omit<RegisteredCharm, "id">) => {
    setCharms((cs) => [...cs, { ...c, id: crypto.randomUUID() }])
  }, [])
  const update = useCallback((id: string, c: Omit<RegisteredCharm, "id">) => {
    setCharms((cs) => cs.map((x) => (x.id === id ? { ...c, id } : x)))
  }, [])
  const remove = useCallback((id: string) => setCharms((cs) => cs.filter((c) => c.id !== id)), [])
  return { charms, add, update, remove }
}
