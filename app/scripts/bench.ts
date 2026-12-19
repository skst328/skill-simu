// 検索の速さを測る: node scripts/bench.ts
import { readFileSync } from "node:fs"
import { charmLabel, solve } from "../src/lib/solver/solve.ts"
import type { Armor, Decoration, Gender, Job, Query, SkillSystem } from "../src/lib/solver/types.ts"

const load = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"))
// armor_manual.json は armor.json にない防具を足すためのもの
const data = { armor: [...load<Armor[]>("armor.json"), ...load<Armor[]>("armor_manual.json")], decorations: load<Decoration[]>("decorations.json") }
const skills = load<SkillSystem[]>("skills.json")

// 発動スキル名 → { 系統: 必要ポイント }
function targetsOf(names: string[]): Record<string, number> {
  const t: Record<string, number> = {}
  for (const n of names) {
    const sys = skills.find((s) => s.skills.some((x) => x.name === n))
    if (!sys) throw new Error(`スキルが見つかりません: ${n}`)
    t[sys.system] = sys.skills.find((x) => x.name === n)!.points
  }
  return t
}

const charm = { skills: { 痛撃: 6 }, slots: 3 }
const cases: { label: string; job: Job; gender: Gender; weaponSlots: number; skills: string[] }[] = [
  { label: "4スキル（女性）", job: "blade", gender: "female", weaponSlots: 0, skills: ["挑戦者+2", "超会心", "弱点特効", "見切り+3"] },
  { label: "1スキル（組み合わせが多い）", job: "blade", gender: "male", weaponSlots: 0, skills: ["弱点特効"] },
  { label: "3スキル", job: "blade", gender: "male", weaponSlots: 1, skills: ["弱点特効", "見切り+3", "業物"] },
  { label: "5スキル", job: "blade", gender: "male", weaponSlots: 2, skills: ["挑戦者+2", "超会心", "弱点特効", "見切り+3", "斬れ味レベル+2"] },
  { label: "6スキル", job: "blade", gender: "male", weaponSlots: 3, skills: ["挑戦者+2", "超会心", "弱点特効", "見切り+2", "斬れ味レベル+1", "耳栓"] },
  { label: "ガンナー4スキル", job: "gun", gender: "female", weaponSlots: 2, skills: ["弱点特効", "見切り+3", "弾導強化", "装填数UP"] },
]

for (const c of cases) {
  const q: Query = { job: c.job, gender: c.gender, weaponSlots: c.weaponSlots, charm, targets: targetsOf(c.skills), limit: 500 }
  const { results, stats } = solve(data, q)
  console.log(`\n## ${c.label}: ${c.skills.join(", ")}（${c.job} ${c.gender} 武器スロ${c.weaponSlots}）`)
  console.log(`  ${stats.ms.toFixed(1)} ms / 結果 ${stats.totalRows} 件${stats.truncated ? "（上限で打ち切り）" : ""}`)
  console.log(`  防具ノード ${stats.armorNodes} / 装飾品計算 ${stats.decoSolves}（キャッシュ利用 ${stats.decoCacheHits}）/ 成立したグループの組 ${stats.feasibleCombos}`)
  for (const r of results.slice(0, 3)) {
    const decos = r.decos.map((d) => `${d.name}×${d.count}${d.place === "normal" ? "" : `(${d.place})`}`).join(" ")
    console.log(`  ${r.defense} ${r.armors.map((a) => a.name).join(" / ")} / ${charmLabel(charm)}${r.bodyMult > 1 ? ` 胴×${r.bodyMult}` : ""}${r.neset ? " [ネセト]" : ""}`)
    console.log(`      火${r.resist.fire} 水${r.resist.water} 雷${r.resist.thunder} 氷${r.resist.ice} 龍${r.resist.dragon} / スロット ${r.usedSlots}/${r.totalSlots} / ${decos}`)
  }
}
