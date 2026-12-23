// 登録した護石での追加スキル検索を、候補のスキルを1つずつ条件に入れて装備検索をした結果と比べる: node scripts/verify-extras.ts [乱数の種]
// 条件と護石は乱数で作る。護石にはマイナスのポイントが付いたものも混ぜる
import { searchExtraSkills } from "../src/lib/solver/extra-search.ts"
import { solveCharms } from "../src/lib/solver/solve.ts"
import type { Charm, MultiQuery } from "../src/lib/solver/types.ts"
import { candidates, data, targetsOf } from "./common.ts"

const SECONDS = 30
const seed = Number(process.argv[2] ?? 1)
let state = (seed * 48271) % 2147483647
const rnd = (n: number) => (state = (state * 48271) % 2147483647) % n
const pick = <T>(xs: readonly T[]): T => xs[rnd(xs.length)]

const popular = ["見切り+1", "弱点特効", "斬れ味レベル+1", "業物", "攻撃力UP【中】", "回避性能+1", "耳栓", "超会心", "挑戦者+1", "砲術師", "火事場力+1"].map((n) => Object.keys(targetsOf([n]))[0])
const compounds = data.compounds.map((c) => c.system).filter((s) => candidates.some((c) => c.system === s))
const anySystem = () => (rnd(10) < 7 ? pick(popular) : rnd(2) ? pick(compounds) : pick(candidates).system)

function makeQuery(): MultiQuery {
  const targets: Record<string, number> = {}
  for (let n = 1 + rnd(4); n > 0; n--) {
    const s = anySystem()
    targets[s] = pick(candidates.find((c) => c.system === s)!.levels).points
  }
  const wanted = Object.keys(targets)
  const charms = Array.from({ length: 1 + rnd(4) }, (): Charm => {
    const a = rnd(2) ? pick(wanted) : anySystem()
    const b = rnd(2) ? pick(wanted) : anySystem()
    const skills: Record<string, number> = { [a]: 1 + rnd(10) }
    if (a !== b && rnd(4)) skills[b] = rnd(3) ? 1 + rnd(12) : -1 - rnd(10)
    return { skills, slots: rnd(4) }
  })
  const minResist: MultiQuery["minResist"] = {}
  if (rnd(3) === 0) for (const e of ["fire", "water", "dragon"] as const) if (rnd(2)) minResist[e] = pick([-10, 0, 5])
  return { job: pick(["blade", "gun"]), gender: pick(["male", "female"]), weaponSlots: rnd(4), charms, targets, limit: 1, minDefense: rnd(3) ? undefined : pick([600, 700, 800]), minResist }
}

const end = performance.now() + SECONDS * 1000
let queries = 0
let checks = 0
let yes = 0
let bad = 0
let slowest = 0
while (performance.now() < end) {
  const q = makeQuery()
  const r = searchExtraSkills(data, q, candidates)
  const got = new Set(r.names)
  slowest = Math.max(slowest, r.ms)
  queries++
  for (const c of candidates)
    for (const l of c.levels) {
      if (l.points <= (q.targets[c.system] ?? 0)) continue
      const want = solveCharms(data, { ...q, targets: { ...q.targets, [c.system]: l.points } }).results.length > 0
      checks++
      if (want) yes++
      if (want === got.has(l.name)) continue
      bad++
      console.log(`不一致 ${l.name}: 装備検索で${want ? "組める" : "組めない"} ${JSON.stringify(q)}`)
    }
}
console.log(`種 ${seed}: ${queries} 条件、${checks} 件（組めるもの ${yes} 件）を確かめて不一致 ${bad} 件。追加スキル検索は最大 ${slowest.toFixed(0)} ms`)
process.exit(bad ? 1 : 0)
