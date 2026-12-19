// 検索結果を、検索の処理とは別に一から足し直して検算する: node scripts/verify.ts
import { readFileSync } from "node:fs"
import { solve } from "../src/lib/solver/solve.ts"
import type { Armor, Decoration, Query, Result, SkillSystem } from "../src/lib/solver/types.ts"

const load = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"))
// armor_manual.json は armor.json にない防具を足すためのもの
const data = { armor: [...load<Armor[]>("armor.json"), ...load<Armor[]>("armor_manual.json")], decorations: load<Decoration[]>("decorations.json") }
const skills = load<SkillSystem[]>("skills.json")
const decoByName = new Map(data.decorations.map((d) => [d.name, d]))

function targetsOf(names: string[]) {
  const t: Record<string, number> = {}
  for (const n of names) {
    const sys = skills.find((s) => s.skills.some((x) => x.name === n))!
    t[sys.system] = sys.skills.find((x) => x.name === n)!.points
  }
  return t
}

/** 系統ごとの合計ポイント。胴系統倍加・ネセトもゲームのルールどおりに足す */
function totals(r: Result, q: Query): Record<string, number> {
  const t: Record<string, number> = {}
  const add = (sk: Record<string, number>, mult: number) => {
    for (const [k, v] of Object.entries(sk)) t[k] = (t[k] ?? 0) + v * mult
  }
  const torso = r.armors.filter((a) => a.torso_up).length
  const bodyDecos: Record<string, number> = {}
  for (const d of r.decos) if (d.place === "body") for (const [k, v] of Object.entries(decoByName.get(d.name)!.skills)) bodyDecos[k] = (bodyDecos[k] ?? 0) + v * d.count
  for (const a of r.armors) add(a.skills, a.part === "body" ? 1 + torso : 1)
  add(bodyDecos, 1 + torso)
  const charmDecos: Record<string, number> = {}
  for (const d of r.decos) if (d.place === "charm") for (const [k, v] of Object.entries(decoByName.get(d.name)!.skills)) charmDecos[k] = (charmDecos[k] ?? 0) + v * d.count
  for (const d of r.decos) if (d.place === "normal") add(decoByName.get(d.name)!.skills, d.count)
  // ネセト一式: 秘術10 → スキル加点+2（全系統 +2）、それで護石強化が10になれば護石系統倍加
  const bonus = (t["秘術"] ?? 0) >= 10 ? 2 : 0
  const charmMult = (t["護石強化"] ?? 0) + bonus >= 10 ? 2 : 1
  if (charmMult === 1 && charmDecos && Object.keys(charmDecos).length) throw new Error("護石系統倍加がないのに charm の装飾品がある")
  add(q.charm.skills, charmMult)
  add(charmDecos, charmMult)
  if (bonus) for (const k of Object.keys(q.targets)) t[k] = (t[k] ?? 0) + bonus
  return t
}

function check(label: string, q: Query) {
  const { results, stats } = solve(data, q)
  let bad = 0
  for (const r of results) {
    const t = totals(r, q)
    const errors: string[] = []
    for (const [k, need] of Object.entries(q.targets)) if ((t[k] ?? 0) < need) errors.push(`${k} ${t[k] ?? 0}/${need}`)
    // 職・性別
    for (const a of r.armors) {
      if (a.part !== "head" && a.type !== q.job) errors.push(`職が違う: ${a.name}`)
      if (a.gender !== "both" && a.gender !== q.gender) errors.push(`性別が違う: ${a.name}`)
    }
    // 装飾品がスロットに収まるか（置き場所ごと）
    const torso = r.armors.some((a) => a.torso_up)
    const bins: Record<string, number[]> = { normal: [], body: [], charm: [] }
    if (q.weaponSlots) bins.normal.push(q.weaponSlots)
    for (const a of r.armors) if (a.slots) (a.part === "body" && torso ? bins.body : bins.normal).push(a.slots)
    if (q.charm.slots) (r.neset ? bins.charm : bins.normal).push(q.charm.slots)
    for (const place of ["normal", "body", "charm"] as const) {
      const sizes = r.decos.filter((d) => d.place === place).flatMap((d) => Array(d.count).fill(decoByName.get(d.name)!.slots))
      // 大きい装飾品から、空きの一番小さい入るスロットに入れていく
      const free = bins[place].slice().sort((a, b) => a - b)
      for (const s of sizes.sort((a, b) => b - a)) {
        const i = free.findIndex((f) => f >= s)
        if (i < 0) { errors.push(`${place} のスロットに入らない`); break }
        free[i] -= s
        free.sort((a, b) => a - b)
      }
    }
    if (errors.length) {
      bad++
      if (bad <= 3) console.log(`  NG ${r.armors.map((a) => a.name).join("/")}: ${errors.join(", ")}`)
    }
  }
  const torsoN = results.filter((r) => r.bodyMult > 1).length
  const nesetN = results.filter((r) => r.neset).length
  console.log(`${label}: ${results.length} 件を検算 → ${bad ? `${bad} 件おかしい` : "すべて正しい"}（${stats.ms.toFixed(0)} ms、胴系統倍加 ${torsoN} 件、ネセト ${nesetN} 件）`)
  return results
}

const charm = { skills: { 痛撃: 6 }, slots: 3 }
check("4スキル（女性）", { job: "blade", gender: "female", weaponSlots: 0, charm, targets: targetsOf(["挑戦者+2", "超会心", "弱点特効", "見切り+3"]) })
check("3スキル", { job: "blade", gender: "male", weaponSlots: 1, charm, targets: targetsOf(["弱点特効", "見切り+3", "業物"]) })
check("ガンナー4スキル", { job: "gun", gender: "female", weaponSlots: 2, charm, targets: targetsOf(["弱点特効", "見切り+3", "弾導強化", "装填数UP"]) })
check("胴系統倍加が効きそうな条件", { job: "blade", gender: "male", weaponSlots: 3, charm: { skills: {}, slots: 0 }, targets: targetsOf(["見切り+3", "攻撃力UP【大】"]) })
check("ネセトが効きそうな条件", { job: "blade", gender: "male", weaponSlots: 3, charm: { skills: { 痛撃: 6 }, slots: 3 }, targets: targetsOf(["弱点特効", "見切り+3", "挑戦者+2", "超会心", "業物"]) })
check("胴系統倍加（上限2万件）", { job: "blade", gender: "male", weaponSlots: 3, charm: { skills: {}, slots: 0 }, targets: targetsOf(["見切り+3", "攻撃力UP【大】"]), limit: 20000 })
check("ネセト（上限2万件）", { job: "blade", gender: "male", weaponSlots: 3, charm: { skills: { 痛撃: 6 }, slots: 3 }, targets: targetsOf(["弱点特効", "見切り+3", "挑戦者+2"]), limit: 20000 })
check("ネセト ガンナー（上限2万件）", { job: "gun", gender: "male", weaponSlots: 3, charm: { skills: { 痛撃: 6 }, slots: 3 }, targets: targetsOf(["弱点特効", "見切り+3", "弾導強化"]), limit: 20000 })
