// 複合スキルを数えた検索を、満たし方を1つも省かずに全部調べた結果と比べる: node scripts/verify-compounds.ts [条件の番号（0 から）]
import { searchCharms } from "../src/lib/solver/charm-search.ts"
import type { Targets } from "../src/lib/solver/compound.ts"
import { searchExtraSkills } from "../src/lib/solver/extra-search.ts"
import { solve, solveCharms } from "../src/lib/solver/solve.ts"
import type { Charm, Result } from "../src/lib/solver/types.ts"
import { amulets, candidates, data, decoByName, skills, slotLimit, targetsOf } from "./common.ts"

const levels = skills.flatMap((s) => s.skills.filter((x) => x.points > 0).map((x) => ({ system: s.system, ...x })))
const byName = new Map(levels.map((x) => [x.name, x]))
let bad = 0
const report = (label: string, ok: boolean, detail: string) => {
  if (!ok) bad++
  console.log(`  ${ok ? "一致" : "不一致"} ${label}: ${detail}`)
}

/** どの条件も「そのまま」か「それを含む複合スキル」で満たす、すべての選び方（重なりだけ除く） */
function allWays(t: Targets): Targets[] {
  let ways: Targets[] = [{}]
  for (const [s, p] of Object.entries(t)) {
    const picks: [string, number][] = [[s, p], ...data.compounds.filter((c) => (c.gives[s] ?? 0) >= p).map((c): [string, number] => [c.system, c.points])]
    ways = ways.flatMap((w) => picks.map(([x, n]) => ({ ...w, [x]: Math.max(w[x] ?? 0, n) })))
    ways = [...new Map(ways.map((w) => [JSON.stringify(Object.entries(w).sort()), w])).values()]
  }
  return ways
}

/** 合計ポイントから、複合スキルの中身も含めて届いている系統とポイント */
function reached(r: Result): Targets {
  const t: Targets = {}
  const add = (sk: Record<string, number>, m: number) => Object.entries(sk).forEach(([k, v]) => (t[k] = (t[k] ?? 0) + v * m))
  const torso = 1 + r.armors.filter((a) => a.torso_up).length
  const cm = r.neset ? 2 : 1
  for (const a of r.armors) add(a.skills, a.part === "body" ? torso : 1)
  for (const d of r.decos) add(decoByName.get(d.name)!.skills, d.count * (d.place === "body" ? torso : d.place === "charm" ? cm : 1))
  add(r.charm.skills, cm)
  if (r.neset) for (const s of skills) t[s.system] = (t[s.system] ?? 0) + 2
  const names = levels.filter((x) => (t[x.system] ?? 0) >= x.points).map((x) => x.name)
  for (let i = 0; i < names.length; i++) {
    const x = byName.get(names[i])!
    t[x.system] = Math.max(t[x.system] ?? 0, x.points)
    if (x.description.includes("合わせた効果")) for (const m of x.description.replace(/\s/g, "").matchAll(/「([^」]+)」/g)) if (byName.has(m[1])) names.push(m[1])
  }
  return t
}
const expand = (r: Result): string[] =>
  r.armors.reduce<string[]>((acc, a, p) => acc.flatMap((x) => [a, ...r.alternatives[p]].map((b) => `${x}/${b.name}`)), [JSON.stringify(r.charm)])

const NONE: Charm = { skills: {}, slots: 0 }
const base = { job: "blade", gender: "male" } as const
const cases: { names: string[]; w: number; charms: Charm[]; job?: "gun"; min?: number }[] = [
  { names: ["業物", "回避性能+2", "攻撃力UP【大】", "耳栓"], w: 2, charms: [{ skills: { 鏖魔: 3 }, slots: 2 }, { skills: { 攻撃: 7, 回避性能: 4 }, slots: 1 }] },
  { names: ["挑戦者+2", "超会心", "弱点特効", "見切り+3", "業物"], w: 3, charms: [{ skills: { 斬れ味: 4, 達人: 10 }, slots: 1 }] },
  { names: ["高級耳栓", "攻撃力UP【大】", "業物"], w: 0, charms: [NONE, { skills: { 攻撃: 3 }, slots: 0 }] },
  { names: ["真打", "斬れ味レベル+1", "体力+20"], w: 2, charms: [{ skills: { 体力: 5 }, slots: 3 }] },
  { names: ["心眼", "業物", "高級耳栓", "体力+20"], w: 0, charms: [{ skills: { 聴覚保護: 5 }, slots: 3 }, { skills: { 体力: 8 }, slots: 2 }] },
  { names: ["回避性能+2", "攻撃力UP【大】", "見切り+3"], w: 2, job: "gun", min: 600, charms: [{ skills: { 達人: 4 }, slots: 3 }] },
  { names: ["見切り+3", "弱点特効", "超会心", "攻撃力UP【大】"], w: 3, charms: [{ skills: { 達人: 5 }, slots: 2 }] },
  { names: ["高級耳栓", "攻撃力UP【中】", "回避性能+2"], w: 0, charms: [{ skills: { 鏖魔: 3 }, slots: 0 }] },
]
const only = process.argv[2]
for (const [i, c] of cases.entries()) {
  if (only !== undefined && Number(only) !== i) continue
  const q = { ...base, job: c.job ?? base.job, weaponSlots: c.w, targets: targetsOf(c.names), minDefense: c.min }
  const ways = allWays(q.targets)
  console.log(`${i} ${c.names.join("・")}: 満たし方 ${ways.length} 通り`)

  // 装備検索: 上位の防御力の並びと、同じ防御力で打ち切られない範囲の組み合わせ
  const limit = 1500
  const r = solveCharms(data, { ...q, charms: c.charms, limit })
  const wrong = r.results.filter((x) => Object.entries(q.targets).some(([s, p]) => (reached(x)[s] ?? 0) < p))
  report("条件を満たすか", wrong.length === 0, `${r.results.length} 件中 ${wrong.length} 件おかしい（複合スキルで満たすもの ${r.results.filter((x) => Object.keys(q.targets).some((s) => !(s in x.targets!))).length} 件）${r.stats.ms.toFixed(0)} ms`)
  const all = ways.flatMap((targets) => c.charms.flatMap((charm) => solve(data, { ...q, targets, charm, limit }).results))
  const cut = r.stats.truncated ? r.results.at(-1)!.defense : -1
  const setOf = (xs: Result[]) => new Set(xs.filter((x) => x.defense > cut).flatMap(expand))
  // solveCharms は、ほかの護石の下位互換になる護石を使わない
  const used = new Set(r.results.map((x) => x.charm))
  const want = setOf(all.filter((x) => used.has(x.charm)))
  const got = setOf(r.results)
  report("装備検索", [...want].every((x) => got.has(x)) && [...got].every((x) => want.has(x)), `組み合わせ ${got.size} / ${want.size}`)
  const keys = r.results.map((x) => JSON.stringify([x.charm, x.armors.map((a) => a.name)]))
  console.log(`  同じ防具の行の重なり ${keys.length - new Set(keys).size} 件`)

  // 護石検索: 乱数で選んだ護石について、組めるかどうかが一覧と合うか
  const needed = searchCharms(data, amulets, q)
  const systems = [...new Set(ways.flatMap((t) => Object.keys(t)))].filter((s) => amulets.systems.some((a) => a.system === s))
  let seed = 7
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  let miss = 0
  let yes = 0
  const tries = ways.length > 300 ? 30 : 100
  for (let k = 0; k < tries; k++) {
    const slots = rnd(4)
    // 半分は、一覧の護石のポイントを1つだけ動かしたもの（境目）を調べる
    const n = needed.charms.length ? needed.charms[rnd(needed.charms.length)] : null
    const sk: Targets = {}
    let sl = slots
    if (n && k % 2) {
      for (const x of [n.skill1, n.skill2]) if (x) sk[x[0]] = x[1]
      sl = n.slots
      const list = Object.keys(sk)
      if (list.length && rnd(3)) sk[list[rnd(list.length)]] -= 1
      else sl = Math.max(0, sl - 1)
    } else for (let j = 0; j < 2; j++) sk[systems[rnd(systems.length)]] = 1 + rnd(8)
    const naive = ways.some((targets) => solve(data, { ...q, targets, charm: { skills: sk, slots: sl }, limit: 1, exists: true }).results.length > 0)
    const listed = needed.charms.some((x) => x.slots <= sl && [x.skill1, x.skill2].every((y) => !y || (sk[y[0]] ?? 0) >= y[1]))
    // 一覧には実在する護石の下限を載せるので、実在しない護石（下限より低い）では「組めるのに載っていない」ことがある
    if (listed && !naive) miss++
    if (naive && !listed) {
      const real = amulets.types.some((t) => {
        const list = Object.entries(sk).filter(([, p]) => p > 0)
        const has = (s: string, p: number, z: "skill1" | "skill2") => {
          const v = amulets.systems.find((a) => a.system === s)?.ranges[t]?.[z]
          return !!v && p >= v.min && p <= v.max
        }
        const fill = (a: [string, number], b?: [string, number]) => {
          const m = (s: string, z: "skill1" | "skill2") => amulets.systems.find((x) => x.system === s)!.ranges[t][z]!.max
          return Math.floor((a[1] / m(a[0], "skill1") + (b ? b[1] / m(b[0], "skill2") : 0)) * 10 + 1e-9)
        }
        if (list.length === 1) return has(...list[0], "skill1") && slotLimit(t, fill(list[0])) >= sl
        if (list.length !== 2) return false
        return [[list[0], list[1]], [list[1], list[0]]].some(([a, b]) => has(...a, "skill1") && has(...b, "skill2") && slotLimit(t, fill(a, b)) >= sl)
      })
      if (real) miss++
    }
    if (naive) yes++
  }
  report("護石検索", miss === 0, `${needed.charms.length} 行 ${needed.ms.toFixed(0)} ms、${tries} 個の護石（組める ${yes}）で食い違い ${miss}`)

  // 追加スキル検索: 候補を間引いて、全部の満たし方で調べた結果と比べる
  const full = searchExtraSkills(data, { ...q, charms: c.charms }, candidates)
  // 満たし方が多い条件は、全部調べると長くかかるので、候補を減らす
  const sample = candidates.filter((x, k) => ways.length > 300 ? k % 40 === i : k % 9 === i || data.compounds.some((d) => d.gives[x.system] && !(d.system.length > 2) && k % 3 === i % 3))
  const some = searchExtraSkills(data, { ...q, charms: c.charms }, sample)
  const expected = sample.flatMap((x) =>
    x.levels
      .filter((l) => l.points > (q.targets[x.system] ?? 0))
      .filter((l) => allWays({ ...q.targets, [x.system]: l.points }).some((targets) => c.charms.some((charm) => solve(data, { ...q, charm, targets, limit: 1, exists: true }).results.length > 0)))
      .map((l) => l.name),
  )
  report("追加スキル検索", expected.join() === some.names.join() && some.names.every((n) => full.names.includes(n)), `${full.names.length} 件 ${full.ms.toFixed(0)} ms、${sample.length} 系統で ${some.names.length} / ${expected.length}`)
}
console.log(bad ? `不一致 ${bad} 件` : "すべて一致")
process.exit(bad ? 1 : 0)
