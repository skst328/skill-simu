/**
 * 護石検索の探索。条件（系統ごとの必要ポイント）を組める護石の境目を、防具の組み合わせを1回たどるだけで求める。
 *
 * 1. 系統ごとの重み w（0 以上なら何でもよい）を決めると、ポイントもスロットも1つの点数に換算できる。
 *    スロットの点数は、そこに入る装飾品の点数の最大とする。
 *    条件を満たす組み合わせは、防具・武器・護石の点数の合計が、必ず条件の点数以上になる。
 * 2. 部位ごとに防具を選びながら、「残りの部位で一番高い点数」と「まだ組めると分かっていない護石で一番高い点数」を足しても
 *    条件の点数に届かない枝を打ち切る。組める護石が見つかるほど、打ち切りは厳しくなる。
 *    防御力と耐性は、残りの部位で一番高い防具を選んでも下限に届かない枝も打ち切る。
 * 3. 5部位が決まったら、まだ組めると分かっていない護石を、装飾品まで含めて正確に調べる。
 */
import type { Targets } from "./compound.ts"
import { emptyStats, makeDecoSolver, makeKey, type Pool, type SolverData, wearable } from "./solve.ts"
import type { Armor, Decoration, Query } from "./types.ts"
import { ELEMENTS, PARTS } from "./types.ts"

export type EngineQuery = Pick<Query, "job" | "gender" | "weaponSlots" | "minDefense" | "minResist">

/** 護石に付くポイントの上限（これより大きいポイントの護石はない） */
export const MAX_POINTS = 14
const N = MAX_POINTS + 1
const BODY = PARTS.indexOf("body")
const EPS = 1e-7

/** 2つの系統の護石の表。添字は x * N + y（x は a のポイント、y は b のポイント、0 は求めない） */
export interface PairTable {
  a: string
  b: string
  /** x・y 以上の護石のスロットの上限。使える護石がなければ -1 */
  cap: Int8Array
  /** 使える護石の添字 */
  cells: Int16Array
  /** 組めると分かっている護石のスロットの下限。なければ 4 */
  least: Int8Array
}

export interface FoundCharm {
  a: string
  x: number
  b: string
  y: number
  slots: number
}

interface PartIndex {
  /** スロットの多い順 */
  armors: Armor[]
  torso: Armor[]
  /** 系統 → その系統のポイントがプラスの防具 */
  plus: Map<string, Armor[]>
}
interface ArmorIndex {
  parts: PartIndex[]
  neset: Armor[] | null
}

const indexCache = new WeakMap<SolverData, Map<string, ArmorIndex>>()
function armorIndex(data: SolverData, q: EngineQuery): ArmorIndex {
  let m = indexCache.get(data)
  if (!m) indexCache.set(data, (m = new Map()))
  const key = `${q.job},${q.gender}`
  let ix = m.get(key)
  if (!ix) {
    const w = wearable(data, q)
    const parts = w.parts.map((list): PartIndex => {
      const armors = list.filter((a) => !a.torso_up).sort((x, y) => y.slots - x.slots)
      const plus = new Map<string, Armor[]>()
      for (const a of armors)
        for (const s in a.skills) {
          if (a.skills[s] <= 0) continue
          const l = plus.get(s)
          if (l) l.push(a)
          else plus.set(s, [a])
        }
      return { armors, torso: list.filter((a) => a.torso_up), plus }
    })
    ix = { parts, neset: w.neset.every((l) => l.length === 1) ? w.neset.map((l) => l[0]) : null }
    m.set(key, ix)
  }
  return ix
}

/** 部位の候補。v は候補ごとの値の並び（系統のポイント、続けて防御力と耐性） */
interface Cands {
  n: number
  v: Int32Array
  slots: Int32Array
}

function toCands(armors: Armor[], systems: string[], extras: ((a: Armor) => number)[]): Cands {
  const D = systems.length
  const C = D + extras.length
  const out: Cands = { n: armors.length, v: new Int32Array(armors.length * C), slots: new Int32Array(armors.length) }
  armors.forEach((a, i) => {
    for (let j = 0; j < D; j++) out.v[i * C + j] = a.skills[systems[j]] ?? 0
    for (let j = D; j < C; j++) out.v[i * C + j] = extras[j - D](a)
    out.slots[i] = a.slots
  })
  return out
}

/** ほかの候補に劣らないものだけを、スロットの多い順に残す。落とした候補ごとに、それに勝る残した候補を onDrop で知らせる */
function strongest(c: Cands, C: number, onDrop?: (dropped: number, by: number) => void): Cands {
  const sum = new Int32Array(c.n)
  for (let i = 0; i < c.n; i++) {
    let x = c.slots[i]
    for (let j = 0; j < C; j++) x += c.v[i * C + j]
    sum[i] = x
  }
  const order = Array.from(sum.keys()).sort((x, y) => sum[y] - sum[x])
  const kept: number[] = []
  next: for (const i of order) {
    other: for (const k of kept) {
      if (c.slots[k] < c.slots[i]) continue
      for (let j = 0; j < C; j++) if (c.v[k * C + j] < c.v[i * C + j]) continue other
      onDrop?.(i, k)
      continue next
    }
    kept.push(i)
  }
  kept.sort((x, y) => c.slots[y] - c.slots[x])
  const out: Cands = { n: kept.length, v: new Int32Array(kept.length * C), slots: new Int32Array(kept.length) }
  kept.forEach((k, i) => {
    for (let j = 0; j < C; j++) out.v[i * C + j] = c.v[k * C + j]
    out.slots[i] = c.slots[k]
  })
  return out
}

/** 部位の防具のうち、systems のどれかに関係しうるもの */
function relevant(p: PartIndex, systems: string[]): Armor[] {
  const out = new Set<Armor>()
  for (const s of systems) for (const a of p.plus.get(s) ?? []) out.add(a)
  // どの系統も持たない防具は、スロットが一番多いものだけでよい
  for (const a of p.armors) {
    out.add(a)
    let plain = true
    for (const s of systems) if (a.skills[s]) plain = false
    if (plain) break
  }
  return [...out]
}

/** 候補の値から、列 cols（系統）と、U 列目以降（防御力と耐性）だけを取り出す。関係しない候補は除く */
function pickColumns(c: Cands, C: number, U: number, cols: number[]): Cands {
  const D = cols.length
  const E = C - U
  const W = D + E
  const v = new Int32Array(c.n * W)
  const slots = new Int32Array(c.n)
  let n = 0
  let plainSeen = false
  for (let i = 0; i < c.n; i++) {
    let plus = false
    let plain = true
    for (let j = 0; j < D; j++) {
      const x = (v[n * W + j] = c.v[i * C + cols[j]])
      if (x !== 0) plain = false
      if (x > 0) plus = true
    }
    if (!plus && E === 0) {
      // スロットの多い順なので、どの系統も持たない防具が出たあとは、ポイントがプラスのものだけでよい
      if (plainSeen) continue
      if (plain) plainSeen = true
    }
    for (let e = 0; e < E; e++) v[n * W + D + e] = c.v[i * C + U + e]
    slots[n++] = c.slots[i]
  }
  return { n, v: v.subarray(0, n * W), slots: slots.subarray(0, n) }
}

/**
 * 複合スキルの系統だけの条件を、組める見込みがあるか。複合スキルの系統には装飾品がないので、
 * 防具と護石のポイント（必要ポイントに対する割合）の合計だけで見積もる
 */
export function compoundHope(data: SolverData, q: EngineQuery, charmMax: Record<string, number>): (t: Targets) => boolean {
  const ix = armorIndex(data, q)
  const withDeco = new Set(data.decorations.flatMap((d) => Object.keys(d.skills).filter((s) => d.skills[s] > 0)))
  return (t) => {
    const names = Object.keys(t)
    if (names.some((s) => withDeco.has(s))) return true
    const rate = names.map((s) => 1 / t[s])
    const share = (sk: Record<string, number>) => {
      let x = 0
      for (let i = 0; i < names.length; i++) x += (sk[names[i]] ?? 0) * rate[i]
      return x
    }
    const best = ix.parts.map((part) => {
      let m = 0
      for (const s of names) for (const a of part.plus.get(s) ?? []) m = Math.max(m, share(a.skills))
      return m
    })
    const charm = share(charmMax)
    let armor = best[BODY]
    for (let p = 0; p < 5; p++) {
      if (p === BODY) continue
      // 胴系統倍加の防具なら、自分のポイントに加えて、胴のポイントがもう一度入る
      let torso = 0
      for (const a of ix.parts[p].torso) torso = Math.max(torso, share(a.skills) + best[BODY])
      armor += Math.max(best[p], torso)
    }
    if (armor + charm >= names.length - EPS) return true
    if (!ix.neset) return false
    let neset = 2 * charm
    for (const a of ix.neset) neset += share(a.skills)
    for (const r of rate) neset += 2 * r
    return neset >= names.length - EPS
  }
}

/**
 * 条件ごとに、護石に求める系統の組の表を用意する道具。charmMax は護石に付くポイントの系統ごとの最大、
 * capTable は組の表の cap を作る関数。同じ組の表は使い回す（組の中の並びは charmMax の順）
 */
export function charmTables(charmMax: Record<string, number>, capTable: (a: string, b: string) => Int8Array) {
  const order = new Map(Object.keys(charmMax).map((s, i) => [s, i]))
  const tables = new Map<string, PairTable>()
  /** onNew は、表を初めて作ったときに呼ぶ */
  const tablesOf = (targets: Targets, onNew?: (t: PairTable) => void): PairTable[] => {
    // 護石に付かない系統は、求めても仕方がない
    const systems = Object.keys(targets)
      .filter((s) => charmMax[s] > 0)
      .sort((a, b) => order.get(a)! - order.get(b)!)
    const pairs = systems.flatMap((a, i) => systems.slice(i + 1).map((b) => [a, b]))
    // 護石に付く系統が1つもなければ、スロットだけを調べる
    if (!pairs.length) pairs.push([systems[0] ?? Object.keys(targets)[0], ""])
    return pairs.map(([a, b]) => {
      const key = `${a}/${b}`
      let t = tables.get(key)
      if (!t) {
        const cap = capTable(a, b)
        t = { a, b, cap, cells: Int16Array.from(cap.keys()).filter((i) => cap[i] >= 0), least: new Int8Array(N * N).fill(4) }
        tables.set(key, t)
        onNew?.(t)
      }
      return t
    })
  }
  return { tables, tablesOf }
}

/** 防御力と耐性の条件。値の取り出し方と下限 */
function extraGoals(q: EngineQuery): { value: (a: Armor) => number; min: number }[] {
  const out: { value: (a: Armor) => number; min: number }[] = []
  if (q.minDefense) out.push({ value: (a) => a.defense.max, min: q.minDefense })
  for (const e of ELEMENTS) {
    const min = q.minResist?.[e]
    if (min !== undefined) out.push({ value: (a) => a.resist[e], min })
  }
  return out
}

/** 部位ごとの防具 */
interface ArmorLists {
  normal: Armor[][]
  torso: Armor[][]
  /** 調べる場合分け（caseOf の番号）。なければすべて */
  cases?: Set<number>
}

/** 場合分けの番号。胴系統倍加の防具を使う部位の集まりを、1つの整数で表す。どこにも使わなければ 0 */
const caseOf = (parts: number[]) => parts.reduce((x, p) => x | (1 << p), 0)
const NESET_CASE = -1

/** 条件を組める組み合わせをすべてたどって、出てくる防具と場合分けを記録する */
interface Survey {
  /** 部位 p の候補の i 番目が出てきた */
  mark: (torso: boolean, p: number, i: number) => void
  cases: Set<number>
  /** 途中の状態を1つ調べる前に呼ぶ。false なら、多すぎるので打ち切る */
  spend: () => boolean
}
/** 調べる途中の状態の数の上限 */
const SURVEY_BUDGET = 1000

/** 条件の満たし方のうち組めるものと、それに別の系統を足して調べるときに要る防具 */
export interface OpenWay {
  targets: Targets
  /** 足したあとの系統を受け取り、要る防具を返す */
  armorsFor: (systems: string[]) => ArmorLists
}

/**
 * 条件の満たし方 ways に別の系統を足して何度も調べるときに、組める満たし方だけを残し、防具も先に絞っておく。
 * - 足したあとの組み合わせは、足す前の条件も満たす。なので、足す前の条件を組める組み合わせに出てくる防具だけでよい
 *   （組み合わせが多すぎて数えきれないときは、この絞り込みはしない）。
 * - 足す前の系統だけを見てほかの防具に劣る防具は、足した系統のどれかで勝っているときだけ要る。
 *   勝る防具に替えても条件は満たすので、勝る防具が組み合わせに出てこないなら、劣る防具も出てこない
 */
export function openWays(data: SolverData, q: EngineQuery, ways: Targets[], tablesOf: (t: Targets) => PairTable[]): OpenWay[] {
  const ix = armorIndex(data, q)
  const goals = extraGoals(q)
  const values = goals.map((x) => x.value)
  const universe = [...new Set(ways.flatMap((t) => Object.keys(t)))]
  const split = (armors: Armor[]) => {
    const beaten = new Set<Armor>()
    /** 系統 → 劣る防具のうち、その系統では勝っているものと、それに勝る防具 */
    const better = new Map<string, [Armor, Armor][]>()
    strongest(toCands(armors, universe, values), universe.length + values.length, (i, k) => {
      const a = armors[i]
      const by = armors[k]
      beaten.add(a)
      for (const s of new Set([...Object.keys(a.skills), ...Object.keys(by.skills)])) {
        if ((a.skills[s] ?? 0) <= (by.skills[s] ?? 0)) continue
        const l = better.get(s)
        if (l) l.push([a, by])
        else better.set(s, [[a, by]])
      }
    })
    return { kept: armors.filter((a) => !beaten.has(a)), better }
  }
  const normal = ix.parts.map((p) => split(p.armors))
  const torso = ix.parts.map((p) => split(p.torso))

  const everything = { normal: normal.map((x) => new Set(x.kept)), torso: torso.map((x) => new Set(x.kept)), cases: undefined }
  const sets = () => ix.parts.map(() => new Set<Armor>())
  return ways.flatMap((targets): OpenWay[] => {
    const systems = Object.keys(targets)
    const cands = (list: Armor[]) => toCands(list, systems, values)
    const space: Space = {
      extraGoal: goals.map((x) => x.min),
      normal: normal.map((x) => cands(x.kept)),
      torso: torso.map((x) => cands(x.kept)),
      neset: ix.neset?.map((a) => cands([a])) ?? null,
      decorations: data.decorations,
    }
    const seen = { normal: sets(), torso: sets(), cases: new Set<number>() }
    let budget = SURVEY_BUDGET
    explore(q, systems, targets, tablesOf(targets), undefined, space, {
      mark: (isTorso, p, i) => (isTorso ? seen.torso[p].add(torso[p].kept[i]) : seen.normal[p].add(normal[p].kept[i])),
      cases: seen.cases,
      spend: () => --budget >= 0,
    })
    if (budget >= 0 && !seen.cases.size) return []
    if (budget < 0 && !explore(q, systems, targets, tablesOf(targets), undefined, space)) return []
    const used = budget < 0 ? everything : seen
    const armorsFor = (all: string[]): ArmorLists => {
      const added = all.filter((s) => !systems.includes(s))
      const pick = ({ better }: ReturnType<typeof split>, kept: Set<Armor>) => [
        ...new Set([...kept, ...added.flatMap((s) => (better.get(s) ?? []).filter(([, by]) => kept.has(by)).map(([a]) => a))]),
      ]
      return { normal: normal.map((x, p) => pick(x, used.normal[p])), torso: torso.map((x, p) => pick(x, used.torso[p])), cases: used.cases }
    }
    return [{ targets, armorsFor }]
  })
}

/** 点数の換算のしかた。w = 系統（と防御力・耐性）の1ポイントの点数、f = 大きさ 0〜3 のスロットの点数 */
interface Weights {
  w: Float64Array
  f: [number, number, number, number]
}

/**
 * 条件を組める護石を調べる関数を作る。universe は、調べる条件に出てくる系統すべて（防具の表を1度だけ作って使い回す）。
 * できた関数は、条件 targets を組める護石を見つけるたびに add を呼ぶ（add は tables の least を書き換える）。
 * tables は、条件の系統のうち護石に付くものの組の表。すでに組めると分かっている護石は調べない。
 * add がなければ、組める護石が1つでもあるかだけを調べて答える。lists は、先に絞った防具（openWays）があれば渡す
 */
export function makeExplorer(data: SolverData, q: EngineQuery, universe: string[], add?: (c: FoundCharm) => void, lists?: ArmorLists) {
  const ix = armorIndex(data, q)
  const goals = extraGoals(q)
  const extras = goals.map((x) => x.value)
  const extraGoal = goals.map((x) => x.min)
  const U = universe.length
  const W = U + extras.length
  const all = (list: Armor[]) => strongest(toCands(list, universe, extras), W)
  const space: Space = {
    extraGoal,
    normal: ix.parts.map((p, i) => all(lists?.normal[i] ?? (extras.length ? p.armors : relevant(p, universe)))),
    torso: ix.parts.map((p, i) => all(lists?.torso[i] ?? p.torso)),
    neset: ix.neset?.map((a) => all([a])) ?? null,
    decorations: data.decorations.filter((d) => universe.some((s) => d.skills[s] > 0)),
  }
  const column = new Map(universe.map((s, j) => [s, j]))
  return (targets: Targets, tables: PairTable[]): boolean => {
    const systems = Object.keys(targets)
    const cols = systems.map((s) => column.get(s)!)
    const take = (list: Cands[]) => list.map((c) => pickColumns(c, W, U, cols))
    return explore(q, systems, targets, tables, add, {
      ...space,
      normal: take(space.normal),
      torso: take(space.torso),
      neset: space.neset && take(space.neset),
      cases: lists?.cases,
    })
  }
}

interface Space {
  /** 防御力と耐性の下限 */
  extraGoal: number[]
  /** 部位ごとの候補 */
  normal: Cands[]
  /** 部位ごとの、胴系統倍加の防具 */
  torso: Cands[]
  neset: Cands[] | null
  decorations: Decoration[]
  /** 調べる場合分け。なければすべて */
  cases?: Set<number>
}

/** 組める護石を見つけたかを返す。survey を渡すと、1つ見つけても止まらずに、組める組み合わせをすべてたどって記録する */
function explore(q: EngineQuery, systems: string[], targets: Targets, tables: PairTable[], add: ((c: FoundCharm) => void) | undefined, space: Space, survey?: Survey): boolean {
  let hit = false
  /** 1つ見つかれば十分なときに、見つかった */
  const done = () => hit && !add && !survey
  const allowed = (id: number) => !space.cases || space.cases.has(id)
  const D = systems.length
  const goal = [...systems.map((s) => targets[s]), ...space.extraGoal]
  const C = goal.length
  const { torso } = space
  let { normal } = space
  const sysIndex = new Map(systems.map((s, j) => [s, j]))
  const pairs = tables.map((t) => ({ t, a: sysIndex.get(t.a)!, b: t.b === "" ? -1 : sysIndex.get(t.b)! }))
  const decorations = space.decorations.filter((d) => systems.some((s) => d.skills[s] > 0))
  const decos = decorations.map((d) => ({ size: d.slots, v: systems.map((s) => d.skills[s] ?? 0) }))

  // --- まだ組めると分かっていない護石 ---
  // 組 k の (x, y) ごとに、調べる価値があるのはスロットが一番多いもの（min(cap, least - 1)）だけ
  let openN = 0
  const openPair: number[] = []
  const openCell: number[] = []
  const openSlots: number[] = []
  /** top = true なら、ほかの護石に劣らないものだけを集める */
  const collectOpen = (top: boolean) => {
    openN = 0
    for (let k = 0; k < pairs.length; k++) {
      const { cap, least, cells } = pairs[k].t
      for (const i of cells) {
        const s = Math.min(cap[i], least[i] - 1)
        if (s < 0) continue
        if (top) {
          const y = i % N
          if (y < MAX_POINTS && Math.min(cap[i + 1], least[i + 1] - 1) >= s) continue
          if (i + N < N * N && Math.min(cap[i + N], least[i + N] - 1) >= s) continue
        }
        openPair[openN] = k
        openCell[openN] = i
        openSlots[openN++] = s
      }
    }
  }
  const charmScore = (i: number, z: Weights) => {
    const pr = pairs[openPair[i]]
    const cell = openCell[i]
    return z.w[pr.a] * ((cell / N) | 0) + (pr.b < 0 ? 0 : z.w[pr.b] * (cell % N)) + z.f[openSlots[i]]
  }

  // --- 重み ---
  const slotScores = (w: Float64Array): Weights["f"] => {
    const m = [0, 0, 0, 0]
    for (const d of decos) {
      let x = 0
      for (let j = 0; j < D; j++) x += w[j] * d.v[j]
      if (x > m[d.size]) m[d.size] = x
    }
    const f2 = Math.max(m[2], 2 * m[1])
    return [0, m[1], f2, Math.max(m[3], f2 + m[1])]
  }
  const goalScore = (w: Float64Array) => {
    let x = 0
    for (let j = 0; j < C; j++) x += w[j] * goal[j]
    return x
  }
  /** 候補の点数。胴の点数は、系統とスロットの分だけが倍率 m で増える */
  const scoreOf = (c: Cands, i: number, z: Weights, m: number) => {
    let x = z.f[c.slots[i]]
    for (let j = 0; j < D; j++) x += z.w[j] * c.v[i * C + j]
    x *= m
    for (let j = D; j < C; j++) x += z.w[j] * c.v[i * C + j]
    return x
  }

  const maxScore = (c: Cands, z: Weights) => {
    let m = -Infinity
    for (let i = 0; i < c.n; i++) m = Math.max(m, scoreOf(c, i, z, 1))
    return m
  }

  /** 通常の場合分けで試した重みと、そのときの点数（条件、護石の最高、部位ごとの最高）。胴系統倍加の場合分けを、探す前に捨てるのに使う */
  const tried: { z: Weights; goal: number; charm: number; normal: number[]; torso: number[] }[] = []
  /**
   * 点数の合計の見積もりが小さくなる重みを探す。見積もりが一番高い選び方で足りていない系統の重みを上げ、余っている系統の重みを下げることを繰り返す。
   * 見積もりが条件に届かなくなったら（組めないと分かったら）null
   */
  const tune = (lists: Cands[], m: number, rounds: number): Weights[] | null => {
    const w = new Float64Array(C)
    for (let j = 0; j < C; j++) {
      let ratio = 0
      if (j < D) for (const d of decos) ratio = Math.max(ratio, d.v[j] / d.size)
      w[j] = j < D ? 1 / (ratio || 1) : 10 / Math.max(10, Math.abs(goal[j]))
    }
    const got = new Float64Array(C)
    const seen: { z: Weights; slack: number }[] = []
    for (let r = 0; r < rounds; r++) {
      const f = slotScores(w)
      const z: Weights = { w: w.slice(), f }
      const total = goalScore(w)
      got.fill(0)
      let sum = 0
      const maxes: number[] = []
      const fillSlot = (size: number, mult: number) => {
        if (!size) return
        // そのスロットで一番点数の高い装飾品のポイントを足す
        let best: { size: number; v: number[] } | null = null
        let bx = 0
        for (const d of decos) {
          if (d.size > size) continue
          let x = 0
          for (let j = 0; j < D; j++) x += w[j] * d.v[j]
          x *= Math.floor(size / d.size)
          if (x > bx) {
            bx = x
            best = d
          }
        }
        if (best) for (let j = 0; j < D; j++) got[j] += best.v[j] * Math.floor(size / best.size) * mult
      }
      for (let p = 0; p < 5; p++) {
        const c = lists[p]
        const pm = p === BODY ? m : 1
        let bi = 0
        let bx = -Infinity
        for (let i = 0; i < c.n; i++) {
          const x = scoreOf(c, i, z, pm)
          if (x > bx) {
            bx = x
            bi = i
          }
        }
        sum += bx
        maxes.push(bx)
        for (let j = 0; j < C; j++) got[j] += c.v[bi * C + j] * (j < D ? pm : 1)
        fillSlot(c.slots[bi], pm)
      }
      sum += f[q.weaponSlots]
      fillSlot(q.weaponSlots, 1)
      let bi = -1
      let bx = -Infinity
      for (let i = 0; i < openN; i++) {
        const x = charmScore(i, z)
        if (x > bx) {
          bx = x
          bi = i
        }
      }
      if (bi < 0) return null
      sum += bx
      if (m === 1) tried.push({ z, goal: total, charm: bx, normal: maxes, torso: torso.map((c) => maxScore(c, z)) })
      const pr = pairs[openPair[bi]]
      got[pr.a] += (openCell[bi] / N) | 0
      if (pr.b >= 0) got[pr.b] += openCell[bi] % N
      fillSlot(openSlots[bi], 1)
      const slack = (sum - total) / (Math.abs(total) + 1)
      if (sum < total - EPS) return null
      seen.push({ z, slack })
      const step = 0.6 / (1 + r * 0.25)
      for (let j = 0; j < C; j++) {
        const gap = (goal[j] - got[j]) / Math.max(10, Math.abs(goal[j]))
        w[j] *= Math.exp(step * Math.max(-1.5, Math.min(1.5, gap)))
      }
    }
    seen.sort((x, y) => x.slack - y.slack)
    return seen.slice(0, 4).map((x) => x.z)
  }

  let deco: ReturnType<typeof makeDecoSolver> | undefined
  /** 胴の倍率が m のときの、系統ごとの不足の最大。装飾品の覚え書きは倍率が同じ場合分けで共有するので、どの場合分けでも足りる値にする */
  const deepest = (m: number) =>
    systems.map((_, j) => {
      let x = goal[j]
      for (let p = 0; p < 5; p++) {
        let worst = 0
        for (const c of [normal[p], torso[p], ...(space.neset ? [space.neset[p]] : [])]) for (let i = 0; i < c.n; i++) worst = Math.max(worst, -c.v[i * C + j])
        x += worst * (p === BODY ? m : 1)
      }
      return Math.max(x, deco!.floor[j])
    })

  /** 場合分けの1つをたどる。id = 場合分けの番号、m = 胴の倍率、F = 護石の倍率、need = 必要な値 */
  const run = (id: number, lists: Cands[], m: number, F: number, need: number[], zs: Weights[]) => {
    const K = zs.length
    const goals = zs.map((z) => need.reduce((s, x, j) => s + z.w[j] * x, 0))
    // 部位ごとの点数。1つ目の重みの点数の高い順に並べる
    const parts = lists.map((c, p) => {
      const pm = p === BODY ? m : 1
      const score = zs.map((z) => Float64Array.from({ length: c.n }, (_, i) => scoreOf(c, i, z, pm)))
      const order = Array.from({ length: c.n }, (_, i) => i).sort((x, y) => score[0][y] - score[0][x])
      return { p, c, pm, score, order, max: score.map((s) => s.reduce((x, y) => Math.max(x, y), -Infinity)) }
    })
    parts.sort((x, y) => x.c.n - y.c.n)
    const suf = Array.from({ length: 6 }, () => new Float64Array(K))
    for (let d = 4; d >= 0; d--) for (let k = 0; k < K; k++) suf[d][k] = suf[d + 1][k] + parts[d].max[k]

    // 組めると分かっていない護石と、その点数（1つ目の重みの点数の高い順）
    let order: number[] = []
    let cs: Float64Array[] = []
    const cmax = new Float64Array(K)
    const refresh = () => {
      collectOpen(false)
      cs = zs.map(() => new Float64Array(openN))
      order = []
      cmax.fill(-Infinity)
      // どの防具を選んでも届かない護石は、初めから除く
      next: for (let i = 0; i < openN; i++) {
        for (let k = 0; k < K; k++) if (S[0][k] + suf[0][k] + (cs[k][i] = charmScore(i, zs[k]) * F) < -EPS) continue next
        for (let k = 0; k < K; k++) if (cs[k][i] > cmax[k]) cmax[k] = cs[k][i]
        order.push(i)
      }
      order.sort((x, y) => cs[0][y] - cs[0][x])
    }

    const S = Array.from({ length: 6 }, () => new Float64Array(K))
    for (let k = 0; k < K; k++) S[0][k] = zs[k].f[q.weaponSlots] - goals[k]
    const hopeful = (d: number) => {
      for (let k = 0; k < K; k++) if (S[d][k] + suf[d][k] + cmax[k] < -EPS) return false
      return true
    }
    refresh()
    if (!order.length || !hopeful(0)) return

    deco ??= makeDecoSolver(decorations, systems, emptyStats(), 21)
    const solver = deco
    const pools: Pool[] = [{ b: [0, 0, 0], mult: 1, place: "normal" }]
    const bodyPool = m > 1 ? pools.push({ b: [0, 0, 0], mult: m, place: "body" }) - 1 : 0
    const charmPool = F > 1 ? pools.push({ b: [0, 0, 0], mult: F, place: "charm" }) - 1 : 0
    if (q.weaponSlots > 0) pools[0].b[q.weaponSlots - 1]++
    // スロットの状態を1つの整数にする（通常は大きさごとに最大7個、胴と護石は1個ずつ）
    const RADIX = 8 ** 3 * 4 * 4
    const weight = (pool: number, size: number) => (size === 0 ? 0 : pool === 0 ? 8 ** (size - 1) : pool === bodyPool && m > 1 ? 512 * size : 2048 * size)
    let code = 0

    // 値の範囲（覚え書きのキー用）。下がりうる量を見込んで、余りの多いところをそろえる
    const lossAfter = Array.from({ length: 6 }, () => new Int32Array(C))
    for (let d = 4; d >= 0; d--) {
      const { c, p, pm } = parts[d]
      for (let j = 0; j < C; j++) {
        let worst = 0
        for (let i = 0; i < c.n; i++) worst = Math.max(worst, -c.v[i * C + j])
        lossAfter[d][j] = lossAfter[d + 1][j] + worst * (j < D && p === BODY ? pm : 1)
      }
    }
    const floor = Array.from({ length: C }, (_, j) => (j < D ? solver.floor[j] : 0))
    const lo = floor.map((x, j) => x - lossAfter[0][j])
    const hi = need.map((x, j) => Math.max(x + lossAfter[0][j], floor[j]))
    const key = makeKey(lo, hi, RADIX)
    const clamp = lossAfter.map((l) => Int32Array.from(l, (x, j) => floor[j] - x))
    const dctx = solver.context(pools, deepest(m), RADIX)
    const seen = Array.from({ length: 6 }, () => new Set<number | string>())
    // extraMax[d] = d 番目以降の部位で、防御力と耐性をそれぞれ最大いくつ得られるか。点数は系統の余りで補えてしまうので、別に見る
    const extraMax = Array.from({ length: 6 }, () => new Int32Array(C - D))
    for (let d = 4; d >= 0; d--)
      for (let e = 0; e < C - D; e++) {
        const { c } = parts[d]
        let most = -Infinity
        for (let i = 0; i < c.n; i++) most = Math.max(most, c.v[i * C + D + e])
        extraMax[d][e] = extraMax[d + 1][e] + most
      }

    const R = Int32Array.from(need)
    const Rc = new Int32Array(D)
    /** d 番目以降の部位をどう選んでも、防御力か耐性が足りないか */
    const lacksExtra = (d: number) => {
      for (let e = 0; e < C - D; e++) if (R[D + e] > extraMax[d][e]) return true
      return false
    }
    /** 今の防具で、護石（系統 a が x、b が y、スロット s）を使えば組めるか */
    const works = (a: number, x: number, b: number, y: number, s: number) => {
      for (let j = 0; j < D; j++) Rc[j] = R[j]
      Rc[a] -= x * F
      if (b >= 0) Rc[b] -= y * F
      if (s > 0) pools[charmPool].b[s - 1]++
      const ok = solver.lowerSlots(Rc) <= capacity(pools) && dctx.exists(Rc, code + weight(charmPool, s), pools)
      if (s > 0) pools[charmPool].b[s - 1]--
      return ok
    }

    const leaf = () => {
      const s0 = S[5]
      for (let o = 0; o < order.length; o++) {
        const i = order[o]
        if (s0[0] + cs[0][i] < -EPS) return
        let hope = true
        for (let k = 1; k < K; k++) if (s0[k] + cs[k][i] < -EPS) hope = false
        if (!hope) continue
        const { t, a, b } = pairs[openPair[i]]
        let x = (openCell[i] / N) | 0
        let y = openCell[i] % N
        let s = openSlots[i]
        if (!works(a, x, b, y, s)) continue
        hit = true
        if (!add) return
        // 組めたら、これ以上減らせないところまで護石を下げる
        for (let moved = true; moved; ) {
          moved = false
          while (s > 0 && works(a, x, b, y, s - 1)) s--
          while (x > 0 && t.cap[(x - 1) * N + y] >= s && works(a, x - 1, b, y, s)) {
            x--
            moved = true
          }
          while (y > 0 && t.cap[x * N + y - 1] >= s && works(a, x, b, y - 1, s)) {
            y--
            moved = true
          }
        }
        add({ a: t.a, x, b: t.b, y, slots: s })
        refresh()
        o = -1
      }
    }

    const walk = (d: number) => {
      if (d === 5) return leaf()
      const { p, c, pm, score, order: list } = parts[d]
      const pool = p === BODY ? bodyPool : 0
      const next = S[d + 1]
      const rest = suf[d + 1]
      for (let o = 0; o < list.length; o++) {
        const i = list[o]
        next[0] = S[d][0] + score[0][i]
        if (next[0] + rest[0] + cmax[0] < -EPS) return
        let hope = true
        for (let k = 1; k < K; k++) {
          next[k] = S[d][k] + score[k][i]
          if (next[k] + rest[k] + cmax[k] < -EPS) {
            hope = false
            break
          }
        }
        if (!hope) continue
        const base = i * C
        const size = c.slots[i]
        for (let j = 0; j < C; j++) R[j] -= c.v[base + j] * (j < D ? pm : 1)
        if (size > 0) {
          pools[pool].b[size - 1]++
          code += weight(pool, size)
        }
        if (!lacksExtra(d + 1)) {
          // 同じ状態は2度調べない（組める護石は、1度目にすべて記録してある）
          const kk = key(R, clamp[d + 1], code)
          if (!seen[d + 1].has(kk)) {
            seen[d + 1].add(kk)
            walk(d + 1)
            if (done()) return
          }
        }
        if (size > 0) {
          pools[pool].b[size - 1]--
          code -= weight(pool, size)
        }
        for (let j = 0; j < C; j++) R[j] += c.v[base + j] * (j < D ? pm : 1)
      }
    }
    /** 状態 → そこから組めるか */
    const outcome = Array.from({ length: 6 }, () => new Map<number | string, boolean>())
    /** walk と同じ順にたどり、組める組み合わせに出てくる防具を記録する。組める組み合わせがあったかを返す */
    const record = (d: number): boolean => {
      if (d === 5) {
        hit = false
        leaf()
        return hit
      }
      const { p, c, pm, score, order: list } = parts[d]
      const pool = p === BODY ? bodyPool : 0
      let any = false
      for (const i of list) {
        let hope = true
        for (let k = 0; k < K; k++) {
          S[d + 1][k] = S[d][k] + score[k][i]
          if (S[d + 1][k] + suf[d + 1][k] + cmax[k] < -EPS) hope = false
        }
        if (!hope) continue
        const base = i * C
        const size = c.slots[i]
        for (let j = 0; j < C; j++) R[j] -= c.v[base + j] * (j < D ? pm : 1)
        if (size > 0) {
          pools[pool].b[size - 1]++
          code += weight(pool, size)
        }
        let ok: boolean | undefined = false
        if (!lacksExtra(d + 1)) {
          const kk = key(R, clamp[d + 1], code)
          ok = outcome[d + 1].get(kk)
          if (ok === undefined && survey!.spend()) outcome[d + 1].set(kk, (ok = record(d + 1)))
        }
        if (ok) {
          any = true
          if (id !== NESET_CASE) survey!.mark(((id >> p) & 1) === 1, p, i)
        }
        if (size > 0) {
          pools[pool].b[size - 1]--
          code -= weight(pool, size)
        }
        for (let j = 0; j < C; j++) R[j] += c.v[base + j] * (j < D ? pm : 1)
      }
      return any
    }
    if (!survey) walk(0)
    else if (record(0)) survey.cases.add(id)
  }

  // 通常と、胴系統倍加（頭・腕・腰・脚のどこを倍加防具にするか）
  collectOpen(true)
  if (!openN) return hit
  let trimmed = false
  /** 候補を減らすのは、点数だけでは捨てられなかったときに1度だけ行う */
  const trim = () => {
    if (!trimmed && !survey) normal = normal.map((c) => strongest(c, C))
    trimmed = true
  }
  const base = allowed(0) ? tune(normal, 1, 12) : null
  if (base) {
    trim()
    run(0, normal, 1, 1, goal, base)
    if (done()) return hit
  }
  /** 胴系統倍加の防具がある部位 */
  const multParts = [0, 1, 2, 3, 4].filter((p) => p !== BODY && torso[p].n > 0)
  for (let mask = 1; mask < 1 << multParts.length; mask++) {
    const picked = multParts.filter((_, i) => (mask >> i) & 1)
    if (!allowed(caseOf(picked))) continue
    const m = picked.length + 1
    // 通常のときに試した重みのどれかで届かなければ、この場合分けは組めない
    const dead = tried.some(({ z, goal: g, charm, normal: max, torso: tmax }) => {
      if (C > D) return false
      let x = z.f[q.weaponSlots] + charm - g
      for (let p = 0; p < 5; p++) x += p === BODY ? max[p] * m : picked.includes(p) ? tmax[p] : max[p]
      return x < -EPS
    })
    if (dead) continue
    collectOpen(true)
    if (!openN) return hit
    trim()
    const lists = normal.map((c, p) => (picked.includes(p) ? torso[p] : c))
    const zs = tune(lists, m, 10)
    if (zs) run(caseOf(picked), lists, m, 1, goal, zs)
    if (done()) return hit
  }
  // ネセトを5部位そろえると、どの系統も2ポイント増え、護石のポイントとスロットは2倍に数える
  if (space.neset && allowed(NESET_CASE)) {
    const zs = tried.length ? tried.slice(-3).map((x) => x.z) : [{ w: new Float64Array(C), f: [0, 0, 0, 0] } satisfies Weights]
    run(NESET_CASE, space.neset, 1, 2, goal.map((x, j) => (j < D ? x - 2 : x)), zs)
  }
  return hit
}

function capacity(pools: Pool[]): number {
  let c = 0
  for (const { b, mult } of pools) c += (b[0] + 2 * b[1] + 3 * b[2]) * mult
  return c
}
