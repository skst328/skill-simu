// 護石検索の追加スキル検索を、2通りの方法で確かめる: node scripts/verify-charm-extras.ts [条件の番号（0 から）]
//   1. 候補のスキルを1つずつ条件に入れて護石検索をし、組める護石が1つでもあるかと比べる（すべての候補）
//   2. 出うる護石を1つずつ使って装備検索をし、組める護石が1つでもあるかと比べる（一部の候補）
import { type CharmQuery, searchCharms } from "../src/lib/solver/charm-search.ts"
import { type ExtraCandidate, searchCharmExtras } from "../src/lib/solver/extra-search.ts"
import { solveCharms } from "../src/lib/solver/solve.ts"
import type { Charm } from "../src/lib/solver/types.ts"
import { amulets, candidates, data, slotLimit, targetsOf } from "./common.ts"

const base = { job: "blade", gender: "male", weaponSlots: 1 } as const
const cases: [Omit<CharmQuery, "targets">, string[]][] = [
  [base, ["見切り+3", "弱点特効", "超会心", "攻撃力UP【中】"]],
  [{ ...base, weaponSlots: 0 }, ["見切り+3", "弱点特効", "超会心", "挑戦者+2"]],
  [{ ...base, weaponSlots: 3 }, ["見切り+2", "弱点特効", "超会心", "斬れ味レベル+1", "業物"]],
  [{ ...base, weaponSlots: 2 }, ["業物", "回避性能+2", "攻撃力UP【大】", "耳栓"]],
  [{ ...base, job: "gun", gender: "female", weaponSlots: 2 }, ["弱点特効", "見切り+3", "弾導強化", "装填数UP"]],
  [{ ...base, minDefense: 850, minResist: { fire: 0, dragon: 0 } }, ["見切り+3", "弱点特効", "超会心"]],
  // 組める組み合わせがごく少ない条件
  [{ ...base, weaponSlots: 3 }, ["見切り+3", "弱点特効", "挑戦者+2", "超会心", "業物", "砲術師"]],
  [{ ...base, weaponSlots: 3 }, ["見切り+3", "弱点特効", "挑戦者+2", "超会心", "耳栓"]],
]

/** 系統が systems のどれかの護石のうち、ポイントとスロットが上限のもの */
function bestCharms(systems: string[]): Charm[] {
  const out: Charm[] = []
  for (const t of amulets.types) {
    const list = (k: "skill1" | "skill2") => amulets.systems.flatMap((s) => (s.ranges[t]?.[k] ? [{ system: s.system, ...s.ranges[t][k]! }] : []))
    // 条件にない系統は、充足値が一番低くなるポイントだけを見る
    const points = (r: { system: string; min: number; max: number }) => {
      const lo = Math.max(1, r.min)
      return systems.includes(r.system) ? Array.from({ length: r.max - lo + 1 }, (_, i) => lo + i) : [lo]
    }
    for (const a of list("skill1"))
      for (const x of points(a))
        for (const b of [null, ...list("skill2")]) {
          if (b?.system === a.system) continue
          for (const y of b ? points(b) : [0]) {
            const skills: Record<string, number> = {}
            if (systems.includes(a.system)) skills[a.system] = x
            if (b && systems.includes(b.system)) skills[b.system] = y
            const max2 = b?.max ?? 1
            out.push({ skills, slots: slotLimit(t, Math.floor(((x * max2 + y * a.max) * 10) / (a.max * max2))) })
          }
        }
  }
  const unique = [...new Map(out.map((c) => [JSON.stringify([Object.entries(c.skills).sort(), c.slots]), c])).values()]
  const covers = (a: Charm, b: Charm) => a.slots >= b.slots && Object.entries(b.skills).every(([s, p]) => (a.skills[s] ?? 0) >= p)
  return unique.filter((c) => !unique.some((o) => o !== c && covers(o, c)))
}

let bad = 0
const only = process.argv[2]
cases.forEach(([q0, list], n) => {
  if (only !== undefined && Number(only) !== n) return
  const q: CharmQuery = { ...q0, targets: targetsOf(list) }
  const r = searchCharmExtras(data, amulets, q, candidates)
  const got = new Set(r.names)
  const wrong: string[] = []
  let count = 0
  for (const c of candidates)
    for (const l of c.levels) {
      if (l.points <= (q.targets[c.system] ?? 0)) continue
      count++
      const want = searchCharms(data, amulets, { ...q, targets: { ...q.targets, [c.system]: l.points } }).charms.length > 0
      if (want !== got.has(l.name)) wrong.push(l.name)
    }
  // 複合スキルの系統も、護石に付けば使える
  const compounds = data.compounds.map((c) => c.system)
  const sample: ExtraCandidate[] = candidates.filter((_, i) => i % 20 === n)
  let count2 = 0
  for (const c of sample) {
    const charms = bestCharms([...Object.keys(q.targets), c.system, ...compounds])
    const want = c.levels
      .filter((l) => l.points > (q.targets[c.system] ?? 0))
      .filter((l) => solveCharms(data, { ...q, charms, targets: { ...q.targets, [c.system]: l.points }, limit: 1 }).results.length > 0)
      .map((l) => l.name)
    const mine = c.levels.map((l) => l.name).filter((x) => got.has(x))
    count2 += c.levels.length
    if (want.join() !== mine.join()) wrong.push(`${c.system}（装備検索で ${want}、追加スキル検索で ${mine}）`)
  }
  if (wrong.length) bad++
  console.log(`${n} ${list.join("・")}: ${r.names.length} 件 ${r.ms.toFixed(0)} ms、${count} 件と ${count2} 件を確かめて${wrong.length ? `不一致 ${wrong}` : "一致"}`)
})
console.log(bad ? `不一致 ${bad} 件` : "すべて一致")
process.exit(bad ? 1 : 0)
