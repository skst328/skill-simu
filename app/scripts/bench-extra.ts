// 追加スキル検索の速さを測る: node scripts/bench-extra.ts
import { readFileSync } from "node:fs"
import { searchExtraSkills, type ExtraCandidate } from "../src/lib/solver/solve.ts"
import type { Armor, Decoration, MultiQuery, SkillSystem } from "../src/lib/solver/types.ts"

const load = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"))
const data = { armor: [...load<Armor[]>("armor.json"), ...load<Armor[]>("armor_manual.json")], decorations: load<Decoration[]>("decorations.json") }
const skills = load<SkillSystem[]>("skills.json")
const candidates: ExtraCandidate[] = skills
  .map((s) => ({ system: s.system, levels: s.skills.filter((x) => x.points > 0).sort((a, b) => a.points - b.points).map((x) => ({ name: x.name, points: x.points })) }))
  .filter((c) => c.levels.length > 0)

function targetsOf(names: string[]) {
  const t: Record<string, number> = {}
  for (const n of names) {
    const sys = skills.find((s) => s.skills.some((x) => x.name === n))!
    t[sys.system] = sys.skills.find((x) => x.name === n)!.points
  }
  return t
}
const cases: [string, MultiQuery][] = [
  ["4スキル・護石なし", { job: "blade", gender: "male", weaponSlots: 0, charms: [{ skills: {}, slots: 0 }], targets: targetsOf(["見切り+3", "弱点特効", "超会心", "挑戦者+1"]) }],
  ["4スキル・痛撃6スロ3", { job: "blade", gender: "male", weaponSlots: 0, charms: [{ skills: { 痛撃: 6 }, slots: 3 }], targets: targetsOf(["見切り+3", "弱点特効", "超会心", "挑戦者+1"]) }],
  ["4スキル（女性・挑戦者+2）・痛撃6スロ3", { job: "blade", gender: "female", weaponSlots: 0, charms: [{ skills: { 痛撃: 6 }, slots: 3 }], targets: targetsOf(["挑戦者+2", "超会心", "弱点特効", "見切り+3"]) }],
  ["2スキル（多く組める）", { job: "blade", gender: "male", weaponSlots: 1, charms: [{ skills: { 痛撃: 6 }, slots: 3 }], targets: targetsOf(["弱点特効", "見切り+3"]) }],
]
console.log(`候補 ${candidates.length} 系統`)
for (const [label, q] of cases) {
  const r = searchExtraSkills(data, q, candidates)
  console.log(`\n## ${label}\n  ${r.ms.toFixed(0)} ms / ${r.names.length} 件`)
  console.log("  " + r.names.join(", "))
}
