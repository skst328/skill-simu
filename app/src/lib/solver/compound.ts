/**
 * 複合スキル（心剣一体 = 心眼 + 業物 など）。
 * 条件のスキルは、そのスキルを含む複合スキルを発動させても満たせる。
 * ここでは条件を、「どの系統を何ポイントにすればよいか」の並びに書き換える。検索はその1つずつについて行う
 */
import type { SkillSystem } from "./types.ts"

/** 系統名 → 必要ポイント */
export type Targets = Record<string, number>

export interface Compound {
  system: string
  points: number
  /** 発動すると、この系統がこのポイントに届いたのと同じ効果になる */
  gives: Targets
}

/** スキルの説明（「「心眼」と「業物」を合わせた効果を持つ。」）から、複合スキルの中身を読み取る */
export function readCompounds(systems: SkillSystem[]): Compound[] {
  const skills = new Map(systems.flatMap((s) => s.skills.map((x) => [x.name, { system: s.system, ...x }] as const)))
  const partsOf = (name: string): string[] => {
    const d = skills.get(name)?.description.replace(/\s/g, "") ?? ""
    return d.includes("合わせた効果") ? [...d.matchAll(/「([^」]+)」/g)].map((m) => m[1]).filter((n) => skills.has(n)) : []
  }
  return [...skills.values()].flatMap((s) => {
    const gives: Targets = {}
    // 複合スキルの中に、さらに複合スキルが入っていることがある（朧隠の魂 → 心剣一体 → 業物）
    const add = (name: string) => {
      for (const n of partsOf(name)) {
        const x = skills.get(n)!
        gives[x.system] = Math.max(gives[x.system] ?? 0, x.points)
        add(n)
      }
    }
    add(s.name)
    return Object.keys(gives).length ? [{ system: s.system, points: s.points, gives }] : []
  })
}

/** ポイントがどの系統も t 以上なら、系統 system の points は満たされているか（複合スキルの効果も数える） */
export function covers(t: Targets, system: string, points: number, compounds: Compound[]): boolean {
  return (t[system] ?? 0) >= points || compounds.some((c) => (t[c.system] ?? 0) >= c.points && (c.gives[system] ?? 0) >= points)
}

/** t に、複合スキル c の発動を足す */
export const withCompound = (t: Targets, c: Compound): Targets => ({ ...t, [c.system]: Math.max(t[c.system] ?? 0, c.points) })

/** 満たし方 t に、系統 system の points を足した条件の満たし方 */
export const extend = (t: Targets, system: string, points: number, compounds: Compound[]): Targets[] =>
  covers(t, system, points, compounds)
    ? [t]
    : [{ ...t, [system]: points }, ...compounds.filter((c) => (c.gives[system] ?? 0) >= points).map((c) => withCompound(t, c))]

export const targetsKey = (t: Targets) =>
  Object.entries(t)
    .map((x) => x.join(""))
    .sort()
    .join()

/**
 * 条件の満たし方をすべて並べる。そのままの条件があれば先頭になる。ほかの満たし方より厳しいだけのものは入れない。
 * possible は、複合スキルの系統だけの条件を受け取り、組める見込みがあるかを答える（なければ、それを含む満たし方を並べない）
 */
export function waysToMeet(targets: Targets, compounds: Compound[], possible: (t: Targets) => boolean): Targets[] {
  const wants = Object.entries(targets)
  const isCompound = new Set(compounds.map((c) => c.system))
  const known = new Map<string, boolean>()
  const hopeful = (t: Targets) => {
    const only = Object.fromEntries(Object.entries(t).filter(([s]) => isCompound.has(s)))
    const key = targetsKey(only)
    let v = known.get(key)
    if (v === undefined) known.set(key, (v = possible(only)))
    return v
  }
  const found = new Map<string, Targets>()
  const walk = (i: number, t: Targets) => {
    if (i === wants.length) {
      const key = targetsKey(t)
      if (!found.has(key)) found.set(key, t)
      return
    }
    const [system, points] = wants[i]
    if (covers(t, system, points, compounds)) return walk(i + 1, t)
    walk(i + 1, { ...t, [system]: points })
    for (const c of compounds) {
      if ((c.gives[system] ?? 0) < points) continue
      const next = withCompound(t, c)
      if (hopeful(next)) walk(i + 1, next)
    }
  }
  walk(0, {})
  const all = [...found.values()]
  const easier = (a: Targets, b: Targets) => Object.entries(a).every(([s, p]) => (b[s] ?? 0) >= p)
  return all.filter((t) => !all.some((o) => o !== t && easier(o, t)))
}
