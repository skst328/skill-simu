// 追加スキル検索の速さを測る: node scripts/bench-extra.ts
import { searchExtraSkills } from "../src/lib/solver/extra-search.ts"
import type { MultiQuery } from "../src/lib/solver/types.ts"
import { candidates, data, targetsOf } from "./common.ts"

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
