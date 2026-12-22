// 護石検索の結果を、出うる護石を1つずつ全部調べた結果と比べる: node scripts/verify-charms.ts
// ここでは複合スキルを数えない（複合スキルは verify-compounds.ts で確かめる）
import { type CharmQuery, type NeededCharm, searchCharms } from "../src/lib/solver/charm-search.ts"
import { solve } from "../src/lib/solver/solve.ts"
import { amulets, data as allData, slotLimit, targetsOf } from "./common.ts"

const data = { ...allData, compounds: [] }
const ranges = new Map(amulets.systems.map((s) => [s.system, s.ranges]))

/** 条件の系統のポイント（systems の順）とスロット */
type Cell = number[]
const le = (a: Cell, b: Cell) => a.every((x, i) => x <= b[i])

/** ゲームで出うる護石を、条件の系統のポイントとスロットだけにしたもの */
function allCells(systems: string[]): Cell[] {
  const out = new Map<string, Cell>()
  const none = [null, 0] as const
  for (const t of amulets.types) {
    const list = (k: "skill1" | "skill2") => {
      const xs: (readonly [string | null, number, number])[] = []
      for (const [s, r] of ranges) {
        const v = r[t]?.[k]
        if (!v) continue
        // 条件にない系統は、充足値が一番低くなるポイントだけを見る
        const target = systems.includes(s)
        for (let p = Math.max(1, v.min); p <= (target ? v.max : Math.max(1, v.min)); p++) xs.push([target ? s : null, p, v.max])
      }
      return xs
    }
    for (const [a, p, m1] of list("skill1")) {
      for (const [b, q, m2] of [[...none, 1] as const, ...list("skill2")]) {
        if (a !== null && a === b) continue
        const fill = Math.floor(((p * m2 + q * m1) * 10) / (m1 * m2))
        const slots = slotLimit(t, fill)
        for (let s = 0; s <= slots; s++) {
          const c = [...systems.map((x) => (x === a ? p : x === b ? q : 0)), s]
          out.set(c.join(), c)
        }
      }
    }
  }
  return [...out.values()]
}

function bruteForce(q: CharmQuery): string[] {
  const systems = Object.keys(q.targets)
  const ok = allCells(systems).filter((c) => {
    const charm = { skills: Object.fromEntries(systems.map((s, i) => [s, c[i]])), slots: c[systems.length] }
    return solve(data, { ...q, charm, limit: 1, exists: true }).results.length > 0
  })
  return ok.filter((c) => !ok.some((d) => d !== c && le(d, c))).map((c) => systems.map((s, i) => (c[i] ? s + c[i] : "")).filter(Boolean).sort().join("+") + "/" + c[systems.length])
}
const label = (c: NeededCharm) => [c.skill1, c.skill2].filter((x) => x !== null).map((x) => x.join("")).sort().join("+") + "/" + c.slots

const base = { job: "blade", gender: "male", weaponSlots: 1 } as const
const cases: [CharmQuery, string[]][] = [
  [{ ...base, targets: {} }, ["見切り+3", "弱点特効", "超会心", "攻撃力UP【中】"]],
  [{ ...base, targets: {}, minDefense: 850 }, ["見切り+3", "弱点特効", "超会心", "攻撃力UP【中】"]],
  [{ ...base, targets: {}, weaponSlots: 0 }, ["見切り+3", "弱点特効", "超会心", "挑戦者+2"]],
  [{ ...base, targets: {}, weaponSlots: 3 }, ["見切り+2", "弱点特効", "超会心", "斬れ味レベル+1", "業物"]],
  [{ ...base, targets: {}, weaponSlots: 3 }, ["見切り+3", "弱点特効", "超会心"]],
  [{ ...base, targets: {}, weaponSlots: 2 }, ["耳栓", "業物", "回避性能+2", "攻撃力UP【大】"]],
  [{ ...base, job: "gun", gender: "female", targets: {}, weaponSlots: 2 }, ["弱点特効", "見切り+3", "弾導強化", "装填数UP"]],
  [{ ...base, targets: {}, weaponSlots: 2, minResist: { fire: 0, dragon: 0 } }, ["見切り+3", "弱点特効", "超会心"]],
]
let bad = 0
for (const [q, names] of cases) {
  q.targets = targetsOf(names)
  const r = searchCharms(data, amulets, q)
  const got = r.charms.map(label)
  const t0 = performance.now()
  const want = bruteForce(q)
  const ms = performance.now() - t0
  const miss = want.filter((x) => !got.includes(x))
  const extra = got.filter((x) => !want.includes(x))
  if (miss.length || extra.length) bad++
  console.log(`${names.join("・")}${q.minDefense ? ` 防御${q.minDefense}` : ""}${q.minResist ? " 耐性あり" : ""}: ${got.length} 行 ${r.ms.toFixed(0)} ms（全部調べると ${ms.toFixed(0)} ms）${miss.length || extra.length ? ` 不一致 足りない[${miss}] 余分[${extra}]` : " 一致"}`)
}
console.log(bad ? `不一致 ${bad} 件` : "すべて一致")
process.exit(bad ? 1 : 0)
