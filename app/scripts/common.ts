// 検査と計測のスクリプトで共通に使う、データの読み込みと道具
import { readFileSync } from "node:fs"
import type { AmuletData } from "../src/lib/solver/charm-search.ts"
import { readCompounds, type Targets } from "../src/lib/solver/compound.ts"
import type { SolverData } from "../src/lib/solver/solve.ts"
import type { Armor, Decoration, SkillSystem } from "../src/lib/solver/types.ts"

const load = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"))
export const skills = load<SkillSystem[]>("skills.json")
export const amulets = load<AmuletData>("amulets.json")
export const data: SolverData = {
  // armor_manual.json は armor.json にない防具を足すためのもの
  armor: [...load<Armor[]>("armor.json"), ...load<Armor[]>("armor_manual.json")],
  decorations: load<Decoration[]>("decorations.json"),
  compounds: readCompounds(skills),
}
export const decoByName = new Map(data.decorations.map((d) => [d.name, d]))

/** 発動スキル名 → { 系統: 必要ポイント } */
export function targetsOf(names: string[]): Targets {
  const t: Targets = {}
  for (const n of names) {
    const sys = skills.find((s) => s.skills.some((x) => x.name === n))
    if (!sys) throw new Error(`スキルが見つかりません: ${n}`)
    t[sys.system] = sys.skills.find((x) => x.name === n)!.points
  }
  return t
}

/** 系統ごとの、発動スキル（ポイントがプラスのもの）を低い順に並べたもの */
export const candidates = skills
  .map((s) => ({ system: s.system, levels: s.skills.filter((x) => x.points > 0).sort((a, b) => a.points - b.points).map((x) => ({ name: x.name, points: x.points })) }))
  .filter((c) => c.levels.length > 0)

/** お守りの種類と充足値から決まる、スロットの数の上限 */
export function slotLimit(type: string, fill: number): number {
  if (type === "なぞのお守り") return fill <= 10 ? 1 : 0
  if (type === "光るお守り") return fill <= 16 ? 2 : 1
  return type === "古びたお守り" || fill > 1 ? 3 : 0
}
