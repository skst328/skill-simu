/**
 * スキル検索。
 *
 * 1. 目標の系統だけを見たポイントの並び（ベクトル）で防具・装飾品・護石を表す。
 * 2. 部位ごとに、目標のポイントとスロットが同じ防具を1つのグループにまとめる。
 * 3. グループを部位ごとに1つずつ選ぶ深さ優先探索で、防具の組み合わせを探す。
 *    「残りの部位と装飾品で最大限稼いでも足りない」枝は打ち切る。
 * 4. 5部位が決まったら、足りないポイントを空きスロットの装飾品で埋められるかを調べる。
 *    答えは「足りないポイント + 空きスロットの構成」ごとに覚えて使い回す。
 * 5. 胴系統倍加（倍加にする部位の組み合わせごと）とネセト一式は、場合分けして別に解く。
 *
 * solve は系統ごとの必要ポイントだけを見る。複合スキルで条件を満たす組み方は、solveCharms などが条件を書き換えて探す（compound.ts）。
 */
import type {
  Armor,
  Charm,
  DecoPlace,
  DecoUse,
  Decoration,
  Element,
  MultiQuery,
  Query,
  Result,
  SolveStats,
} from "./types.ts"
import { type Compound, covers, type Targets, targetsKey, waysToMeet, withCompound } from "./compound.ts"
import { ELEMENTS, PARTS } from "./types.ts"

export interface SolverData {
  armor: Armor[]
  decorations: Decoration[]
  compounds: Compound[]
}

type Vec = number[]

interface Group {
  v: Vec
  slots: number
  /** 防御力の高い順 */
  members: Armor[]
  maxDef: number
}

/** スロットの置き場所。b[c-1] = 容量 c のスロットの数 */
export interface Pool {
  b: [number, number, number]
  mult: number
  place: DecoPlace
}

interface DecoPick {
  deco: number
  pool: number
  count: number
}

interface DecoSolution {
  used: number
  neg: number
  picks: DecoPick[]
}

interface Combo {
  groups: Group[] // PARTS の順
  sol: DecoSolution
  pools: Pool[]
  bodyMult: number
  neset: boolean
  totalSlots: number
}

interface Run {
  groups: Group[][] // PARTS の順
  bodyMult: number
  charmMult: number
  need: Vec
  neset: boolean
}

const NESET = "ネセト"

function toVec(skills: Record<string, number>, systems: string[]): Vec {
  return systems.map((s) => skills[s] ?? 0)
}

function groupArmors(armors: Armor[], systems: string[]): Group[] {
  const map = new Map<string, Group>()
  for (const a of armors) {
    const v = toVec(a.skills, systems)
    const key = v.join(",") + "|" + a.slots
    let g = map.get(key)
    if (!g) map.set(key, (g = { v, slots: a.slots, members: [], maxDef: 0 }))
    g.members.push(a)
  }
  for (const g of map.values()) {
    g.members.sort((x, y) => y.defense.max - x.defense.max)
    g.maxDef = g.members[0].defense.max
  }
  return [...map.values()]
}

/** a が b 以上か（スロットも、どの系統のポイントも b 以上） */
function dominates(a: Group, b: Group): boolean {
  if (a.slots < b.slots) return false
  for (let j = 0; j < a.v.length; j++) if (a.v[j] < b.v[j]) return false
  return true
}

/** ほかのグループに劣らないグループだけを残す。ポイントの合計が大きい順に並べ、成り立つ組み合わせが早く見つかるようにする */
function paretoFront(groups: Group[]): Group[] {
  const sorted = groups.slice().sort((x, y) => y.v.reduce((a, b) => a + b, 0) + y.slots - (x.v.reduce((a, b) => a + b, 0) + x.slots))
  const out: Group[] = []
  for (const g of sorted) {
    const dominated = out.some((o) => o.slots >= g.slots && o.v.every((x, j) => x >= g.v[j]))
    if (!dominated) out.push(g)
  }
  return out
}

/**
 * 足りないポイントの並び + スロットの状態を、memo のキーにする。
 * 系統 j の値を lo[j]..hi[j] に収めて、混合基数で1つの整数に詰める。
 * 2^53 を超えるときだけ文字列にする（系統がとても多いとき）。
 */
export function makeKey(lo: number[], hi: number[], poolRadix: number) {
  const D = lo.length
  const mul = new Array<number>(D)
  let total = poolRadix
  for (let j = D - 1; j >= 0; j--) {
    mul[j] = total
    total *= hi[j] - lo[j] + 1
  }
  const base = lo.slice()
  if (total <= Number.MAX_SAFE_INTEGER) {
    return (R: ArrayLike<number>, clamp: ArrayLike<number>, poolCode: number): number | string => {
      let k = poolCode
      for (let j = 0; j < D; j++) {
        const x = R[j] > clamp[j] ? R[j] : clamp[j]
        k += (x - base[j]) * mul[j]
      }
      return k
    }
  }
  return (R: ArrayLike<number>, clamp: ArrayLike<number>, poolCode: number): number | string => {
    let k = String(poolCode)
    for (let j = 0; j < D; j++) k += "," + (R[j] > clamp[j] ? R[j] : clamp[j])
    return k
  }
}

/** 足りないポイントを、空きスロットに入る装飾品で埋める。使うスロットが最少（同じならマイナスが最少）の組み方を返す */
export function makeDecoSolver(decorations: Decoration[], systems: string[], stats: SolveStats, maxCapacity: number) {
  const D = systems.length
  const decos = decorations
    .map((d, index) => ({
      index,
      size: d.slots,
      v: toVec(d.skills, systems),
      neg: Object.values(d.skills).reduce((s, x) => s + (x < 0 ? -x : 0), 0),
    }))
    .filter((d) => d.v.some((x) => x > 0))
    // 1スロットあたりのポイントが高い順に試すと、良い答えが早く見つかって打ち切りが効く
    .sort((x, y) => Math.max(...y.v) / y.size - Math.max(...x.v) / x.size)
  const n = decos.length
  // ratio[i][j] = i 番目以降の装飾品で、系統 j が1スロットあたり最大何ポイント得られるか
  const ratio: number[][] = Array.from({ length: n + 1 }, () => new Array(D).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = 0; j < D; j++) ratio[i][j] = Math.max(ratio[i + 1][j], Math.max(0, decos[i].v[j]) / decos[i].size)

  // loss[i*D+j] = i 番目以降の装飾品のマイナスで、系統 j が1スロットあたり最大何ポイント減るか
  const loss = new Float64Array((n + 1) * D)
  for (let i = n - 1; i >= 0; i--)
    for (let j = 0; j < D; j++) loss[i * D + j] = Math.max(loss[(i + 1) * D + j], -decos[i].v[j] / decos[i].size)

  // floor[j] = 装飾品のマイナスで系統 j が最大どれだけ減りうるか。これより余っていれば、余りの量は答えに関係ない
  const floor = systems.map((_, j) => {
    const worst = Math.max(0, ...decos.map((d) => Math.max(0, -d.v[j]) / d.size))
    return -Math.ceil(worst * maxCapacity)
  })
  // どの装飾品もプラスの付く目標の系統が1つだけなら、系統ごとに要るスロットを足し合わせて打ち切れる
  const singlePositive = decos.every((d) => d.v.filter((x) => x > 0).length === 1)

  // 探索で使う値を平らな型付き配列にしておく（dv[i*D+j] = i 番目の装飾品の系統 j のポイント）
  const dv = new Int32Array(n * D)
  const dsize = new Int32Array(n)
  const dneg = new Int32Array(n)
  const dindex = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < D; j++) dv[i * D + j] = decos[i].v[j]
    dsize[i] = decos[i].size
    dneg[i] = decos[i].neg
    dindex[i] = decos[i].index
  }
  const ratioFlat = new Float64Array((n + 1) * D)
  for (let i = 0; i <= n; i++) for (let j = 0; j < D; j++) ratioFlat[i * D + j] = ratio[i][j]

  // minSlots[j * (MAX_NEED + 1) + r] = 系統 j を r ポイント以上にするのに要るスロットの最少（その系統の装飾品だけを使うとき）。
  // スロットの大きさの組み合わせは見ないので、実際に要る数以下になる。r が MAX_NEED を超えるときは MAX_NEED の値を使う（それでも以下になる）
  const MAX_NEED = 64
  const minSlots = new Int32Array(D * (MAX_NEED + 1))
  for (let j = 0; j < D; j++) {
    const o = j * (MAX_NEED + 1)
    for (let r = 1; r <= MAX_NEED; r++) {
      let best = 1 << 20
      for (let i = 0; i < n; i++) {
        const x = dv[i * D + j]
        if (x > 0) best = Math.min(best, dsize[i] + minSlots[o + Math.max(0, r - x)])
      }
      minSlots[o + r] = best
    }
  }

  /**
   * 倍率の組（通常・胴・護石）が同じ場合分けで共有するキャッシュ。キーは数（収まらなければ文字列）。
   * キーには「足りないポイント（floor でそろえる）」と「防具が足したスロット」だけを入れる。
   * 武器・護石のスロットは検索の間ずっと同じなので、キーに入れなくてよい。
   */
  const contexts = new Map<string, ReturnType<typeof makeContext>>()
  function context(pools: Pool[], hi: number[], poolRadix: number) {
    const sig = pools.map((p) => p.place + p.mult).join(",")
    let c = contexts.get(sig)
    if (!c) contexts.set(sig, (c = makeContext(hi, poolRadix)))
    return c
  }

  function makeContext(hi: number[], poolRadix: number) {
    const cache = new Map<number | string, DecoSolution | null>()
    const existsCache = new Map<number | string, boolean>()
    const key = makeKey(floor, hi, poolRadix)

    /** 埋められるかだけを調べる。1つ見つかった時点でやめる */
    function exists(need: ArrayLike<number>, poolCode: number, pools: Pool[]): boolean {
      const k = key(need, floor, poolCode)
      const hit = existsCache.get(k)
      if (hit !== undefined) {
        stats.decoCacheHits++
        return hit
      }
      stats.decoSolves++
      const ok = search(need, pools, true) !== null
      existsCache.set(k, ok)
      return ok
    }

    /** 使うスロットが最少（同じならマイナスが最少）の組み方を返す */
    function solve(need: ArrayLike<number>, poolCode: number, pools: Pool[]): DecoSolution | null {
      const k = key(need, floor, poolCode)
      const hit = cache.get(k)
      if (hit !== undefined) return hit
      if (existsCache.get(k) === false) return null
      const sol = search(need, pools, false)
      cache.set(k, sol)
      return sol
    }

    return { exists, solve }
  }

  // search の作業用。呼ぶたびに作らず使い回す
  const MAXP = 3
  const R = new Int32Array(D)
  const counts = new Int32Array(MAXP * 3) // counts[p*3 + (容量-1)]
  const bcap = new Int32Array(MAXP * 3) // スロットの数 b[p*3 + (容量-1)]
  const caps = new Int32Array(MAXP)
  const usedCap = new Int32Array(MAXP)
  const mults = new Int32Array(MAXP)
  const pickDeco = new Int32Array(64)
  const pickPool = new Int32Array(64)
  const pickCount = new Int32Array(64)
  let P = 0
  let maxMult = 1
  let used = 0
  let neg = 0
  let npick = 0
  let firstOnly = false
  let done = false
  let best: DecoSolution | null = null

  function search(need: ArrayLike<number>, pools: Pool[], first: boolean): DecoSolution | null {
    P = pools.length
    maxMult = 1
    for (let p = 0; p < P; p++) {
      const b = pools[p].b
      bcap[p * 3] = b[0]
      bcap[p * 3 + 1] = b[1]
      bcap[p * 3 + 2] = b[2]
      caps[p] = b[0] + 2 * b[1] + 3 * b[2]
      usedCap[p] = 0
      counts[p * 3] = counts[p * 3 + 1] = counts[p * 3 + 2] = 0
      mults[p] = pools[p].mult
      if (mults[p] > maxMult) maxMult = mults[p]
    }
    for (let j = 0; j < D; j++) R[j] = need[j]
    // 系統ごとに要るスロットの最少を足して、空きスロットを超えたら埋められない（どの装飾品もプラスの系統が1つだけのとき）。
    // m 倍になるスロットは、倍にならないスロット m 個ぶんとして数える。埋められない場合のほとんどは、ここで分かる
    if (singlePositive) {
      let free = 0
      for (let p = 0; p < P; p++) free += caps[p] * mults[p]
      let lower = 0
      for (let j = 0; j < D; j++) if (R[j] > 0) lower += minSlots[j * (MAX_NEED + 1) + Math.min(R[j], MAX_NEED)]
      if (lower > free) return null
    }
    used = neg = npick = 0
    firstOnly = first
    done = false
    best = null
    dfs(0)
    return best
  }

  function dfs(i: number) {
    if (done) return
    let satisfied = true
    for (let j = 0; j < D; j++) if (R[j] > 0) { satisfied = false; break }
    if (satisfied) {
      if (!best || used < best.used || (used === best.used && neg < best.neg)) {
        const picks: DecoPick[] = []
        for (let t = 0; t < npick; t++) picks.push({ deco: pickDeco[t], pool: pickPool[t], count: pickCount[t] })
        best = { used, neg, picks }
      }
      if (firstOnly) done = true
      return
    }
    if (i === n) return
    if (best && used >= best.used) return // あと1個以上要るので、今の最良より良くならない
    let free = 0
    let freeMult = 0
    for (let p = 0; p < P; p++) {
      const f = caps[p] - usedCap[p]
      free += f
      freeMult += f * mults[p]
    }
    let slotsNeeded = 0
    const ro = i * D
    for (let j = 0; j < D; j++) {
      const r = R[j]
      if (r <= 0) continue
      const ratioJ = ratioFlat[ro + j]
      if (freeMult * ratioJ < r) return
      slotsNeeded += r / (ratioJ * maxMult)
    }
    // 系統ごとに要るスロットの合計が、空きスロットを超えたら埋められない
    if (singlePositive && slotsNeeded > free + 1e-9) return
    place(i, 0)
  }

  /** 容量 3 は容量 3 のスロットへ、容量 2 は容量 2 か余った容量 3 へ、容量 1 は残りのどこへでも入る */
  function fits(p: number): boolean {
    const o = p * 3
    const a0 = counts[o], a1 = counts[o + 1], a2 = counts[o + 2]
    const b0 = bcap[o], b1 = bcap[o + 1], b2 = bcap[o + 2]
    if (a2 > b2) return false
    if (a1 > b1 + b2 - a2) return false
    return a0 + 2 * a1 + 3 * a2 <= b0 + 2 * b1 + 3 * b2
  }

  function place(i: number, p: number) {
    if (p === P) return dfs(i + 1)
    const size = dsize[i]
    const o = i * D
    const mult = mults[p]
    // 後で入れる装飾品のマイナスで減る分まで見込んで、余分に入れる個数も試す
    let rest = 0
    for (let t = 0; t < P; t++) rest += (caps[t] - usedCap[t]) * mults[t]
    let want = 0
    for (let j = 0; j < D; j++) {
      const x = dv[o + j]
      const r = x > 0 ? R[j] + loss[o + D + j] * rest : 0
      if (r > 0) {
        const c = Math.ceil(r / (x * mult))
        if (c > want) want = c
      }
    }
    const ci = p * 3 + size - 1
    let added = 0
    while (added < want) {
      counts[ci]++
      if (!fits(p)) {
        counts[ci]--
        break
      }
      for (let j = 0; j < D; j++) R[j] -= dv[o + j] * mult
      usedCap[p] += size
      used += size
      neg += dneg[i]
      added++
    }
    for (let k = added; k >= 0; k--) {
      if (k > 0) {
        pickDeco[npick] = dindex[i]
        pickPool[npick] = p
        pickCount[npick] = k
        npick++
      }
      place(i, p + 1)
      if (k > 0) {
        npick--
        counts[ci]--
        for (let j = 0; j < D; j++) R[j] += dv[o + j] * mult
        usedCap[p] -= size
        used -= size
        neg -= dneg[i]
      }
    }
  }

  // 防具の探索の上限計算用: 系統 j を1スロットあたり最大何ポイント得られるか
  /** 系統 j を r ポイント以上にするのに要るスロットの最少（minSlots の表を引く） */
  const slotsFor = (j: number, r: number) => minSlots[j * (MAX_NEED + 1) + Math.min(r, MAX_NEED)]
  /** 不足 need を埋めるのに要るスロットの下限 */
  const lowerSlots = (need: ArrayLike<number>) => {
    let lower = 0
    if (singlePositive) for (let j = 0; j < D; j++) if (need[j] > 0) lower += slotsFor(j, need[j])
    return lower
  }
  return { context, bestRatio: ratio[0], floor, singlePositive, slotsFor, lowerSlots }
}

/** 職と性別で着られる防具（部位ごと）と、ネセト一式の防具（部位ごと）。追加スキル検索では何百回も使うので、職と性別ごとに覚えておく */
const wearableCache = new WeakMap<SolverData, Map<string, { parts: Armor[][]; neset: Armor[][] }>>()
export function wearable(data: SolverData, q: Pick<Query, "job" | "gender" | "armors">) {
  let byKey = wearableCache.get(data)
  if (!byKey) wearableCache.set(data, (byKey = new Map()))
  const key = `${q.job},${q.gender}`
  let w = byKey.get(key)
  if (!w) {
    const parts = PARTS.map((part) =>
      data.armor.filter(
        (a) =>
          a.part === part &&
          (part === "head" || a.type === q.job) && // 頭だけは剣士用・ガンナー用のどちらも着られる
          (a.gender === "both" || a.gender === q.gender),
      ),
    )
    const neset = PARTS.map((p) => data.armor.filter((a) => a.series_id && a.name.startsWith(NESET) && a.part === p && a.type === q.job))
    byKey.set(key, (w = { parts, neset }))
  }
  const allowed = q.armors
  if (!allowed) return w
  return { parts: w.parts.map((list) => list.filter((a) => allowed.has(a))), neset: w.neset.map((list) => list.filter((a) => allowed.has(a))) }
}

export const emptyStats = (): SolveStats => ({ armorNodes: 0, decoSolves: 0, decoCacheHits: 0, feasibleCombos: 0, totalRows: 0, truncated: false, ms: 0 })

/** 条件を満たす組み合わせに出てくる防具を集めるときの入れ物。組み合わせが cap を超えたら集めるのをやめる */
interface Usage {
  cap: number
  combos: number
  armors: Set<Armor>
  overflow: boolean
}

export function solve(data: SolverData, q: Query, usage?: Usage): { results: Result[]; stats: SolveStats } {
  const t0 = performance.now()
  const stats = emptyStats()
  const limit = q.limit ?? 500
  const minDefense = q.minDefense ?? 0
  const rowFilter: RowFilter = { minDefense, minResist: q.minResist ?? {} }
  const systems = Object.keys(q.targets)
  const D = systems.length
  const target = toVec(q.targets, systems)
  // スロットの合計の上限（武器3 + 防具5部位×3 + 護石3）
  const deco = makeDecoSolver(data.decorations, systems, stats, 21)

  const { parts: cands, neset } = wearable(data, q)
  const normalGroups = cands.map((list) => groupArmors(list.filter((a) => !a.torso_up), systems))
  const torsoGroups = cands.map((list) => {
    const t = list.filter((a) => a.torso_up)
    return t.length ? groupArmors(t, systems) : []
  })

  // 胴系統倍加の防具は、着けた部位の数だけ胴の倍率を上げる。
  // 倍加なしから始めて、部位ごとに「その部位を倍加防具に替えた場合」を足していく
  const runs: Run[] = [{ groups: normalGroups, bodyMult: 1, charmMult: 1, need: target, neset: false }]
  torsoGroups.forEach((torso, part) => {
    if (PARTS[part] === "body" || !torso.length) return
    runs.push(...runs.map((r) => ({ ...r, groups: r.groups.with(part, torso), bodyMult: r.bodyMult + 1 })))
  })
  // ネセトを5部位そろえると、どの系統も2ポイント増え、護石のポイントとスロットは2倍に数える
  if (neset.every((list) => list.length === 1)) {
    runs.push({
      groups: neset.map((list) => groupArmors(list, systems)),
      bodyMult: 1,
      charmMult: 2,
      need: target.map((x) => x - 2),
      neset: true,
    })
  }

  const charmVec = toVec(q.charm.skills, systems)
  const top: TopRow[] = []
  // exists のときは、条件を満たす組み合わせが1つ見つかった時点で止める（追加スキル検索用）
  let stop = false
  const seen = new Set<string>() // ネセト一式を通常の探索でも見つけた場合などの重複を除く

  // 防具のマイナスで系統 j が最大どれだけ減りうるか（部位の順番によらない）
  const totalLoss = (run: Run) =>
    systems.map((_, j) =>
      run.groups.reduce((s, list, p) => {
        const pm = p === 1 ? run.bodyMult : 1
        return s + Math.max(0, ...list.map((g) => -g.v[j] * pm))
      }, 0),
    )
  // 不足の最大（護石とマイナスの防具だけのとき）。装飾品のキャッシュは倍率の組ごとに共有するので、組ごとの最大を使う
  const sigOf = (run: Run) => `${run.bodyMult},${run.charmMult}`
  const hiBySig = new Map<string, number[]>()
  for (const run of runs) {
    const loss = totalLoss(run)
    const h = run.need.map((x, j) => Math.max(x - charmVec[j] * run.charmMult + loss[j], deco.floor[j]))
    const prev = hiBySig.get(sigOf(run))
    hiBySig.set(sigOf(run), prev ? prev.map((x, j) => Math.max(x, h[j])) : h)
  }

  for (const run of runs) {
    if (stop) break
    // 使える防具が1つもない部位があれば組めない
    if (run.groups.some((list) => list.length === 0)) continue
    const { bodyMult: m, charmMult: F } = run
    const partMult = PARTS.map((p) => (p === "body" ? m : 1))
    // 候補の少ない部位から決める。各部位の中は防御力の高い順（防御力の打ち切りを早く効かせる）
    const order = [0, 1, 2, 3, 4].sort((x, y) => run.groups[x].length - run.groups[y].length)
    const groups = run.groups.map((list) => list.slice().sort((x, y) => y.maxDef - x.maxDef))
    // 成り立つかどうかを調べるときは、劣ったグループ（どの系統のポイントもスロットも、ほかのグループ以下）は試さなくてよい
    const pareto = groups.map((list) => paretoFront(list))

    // sufGain[k][j] = order[k..] の部位で、系統 j を最大何ポイント稼げるか（防具 + そのスロットの装飾品）
    // sufLoss[k][j] = order[k..] の部位の防具で、系統 j が最大何ポイント減りうるか
    const sufGain: number[][] = Array.from({ length: 6 }, () => new Array(D).fill(0))
    const sufLoss: number[][] = Array.from({ length: 6 }, () => new Array(D).fill(0))
    // sufArmor[k][j] = order[k..] の部位の防具だけで、系統 j を最大何ポイント得られるか
    // sufSlots[k] = order[k..] の部位のスロットの合計の最大
    const sufArmor: number[][] = Array.from({ length: 6 }, () => new Array(D).fill(0))
    const sufSlots = new Array(6).fill(0)
    // sufSlotsMult[k] = sufSlots と同じ。ただし倍率のかかる部位（胴系統倍加の胴）のスロットは、倍率の数だけ数える
    const sufSlotsMult = new Array(6).fill(0)
    const sufDef = new Array(6).fill(0)
    const maxMult = Math.max(m, F)
    // sufEquiv[k] = order[k..] の部位で、1部位1グループずつ選んだときの「スロット + 防具のポイントをスロットに換算した値」の最大
    const equiv = (g: Group, pm: number) => {
      let x = g.slots
      // 装飾品のない系統（二つ名の系統など）は換算できないので入れない。その系統は sufGain の判定で見る
      for (let j = 0; j < D; j++) if (g.v[j] > 0 && deco.bestRatio[j] > 0) x += (g.v[j] * pm) / (deco.bestRatio[j] * maxMult)
      return x
    }
    const sufEquiv = new Array(6).fill(0)
    for (let k = 4; k >= 0; k--) {
      const p = order[k]
      sufDef[k] = sufDef[k + 1] + groups[p][0].maxDef
      sufSlots[k] = sufSlots[k + 1] + Math.max(...groups[p].map((g) => g.slots))
      sufSlotsMult[k] = sufSlotsMult[k + 1] + Math.max(...groups[p].map((g) => g.slots)) * partMult[p]
      sufEquiv[k] = sufEquiv[k + 1] + Math.max(...groups[p].map((g) => equiv(g, partMult[p])))
      for (let j = 0; j < D; j++) {
        let gain = -Infinity
        let armor = -Infinity
        let loss = 0
        for (const g of groups[p]) {
          gain = Math.max(gain, (g.v[j] + g.slots * deco.bestRatio[j]) * partMult[p])
          armor = Math.max(armor, g.v[j] * partMult[p])
          loss = Math.max(loss, -g.v[j] * partMult[p])
        }
        sufGain[k][j] = sufGain[k + 1][j] + gain
        sufArmor[k][j] = sufArmor[k + 1][j] + armor
        sufLoss[k][j] = sufLoss[k + 1][j] + loss
      }
    }

    // 成り立つかを調べるときは、換算値の高い順に試す。足りなくなったら、その先のグループも足りないので打ち切れる
    const equivOf = new Map<Group, number>()
    for (let p = 0; p < 5; p++) for (const g of groups[p]) equivOf.set(g, equiv(g, partMult[p]))
    for (const list of pareto) list.sort((x, y) => equivOf.get(y)! - equivOf.get(x)!)
    const paretoEquiv = pareto.map((list) => Float64Array.from(list, (g) => equivOf.get(g)!))

    // スロットの置き場所: normal / body（胴が倍になるとき） / charm（護石が倍になるとき）
    const pools: Pool[] = [{ b: [0, 0, 0], mult: 1, place: "normal" }]
    const bodyPool = m > 1 ? pools.push({ b: [0, 0, 0], mult: m, place: "body" }) - 1 : 0
    const charmPool = F > 1 ? pools.push({ b: [0, 0, 0], mult: F, place: "charm" }) - 1 : 0
    if (q.weaponSlots > 0) pools[0].b[q.weaponSlots - 1]++
    if (q.charm.slots > 0) pools[charmPool].b[q.charm.slots - 1]++

    const A = new Int32Array(charmVec.map((x) => x * F)) // ここまでに得たポイント
    const chosen: Group[] = new Array(5)
    // 深さ k で使う「残りの不足」の入れ物。呼ぶたびに配列を作らない
    const Rbuf = Array.from({ length: 6 }, () => new Int32Array(D))
    const runNeed = Int32Array.from(run.need)
    const need = (k: number) => {
      const R = Rbuf[k]
      for (let j = 0; j < D; j++) R[j] = runNeed[j] - A[j]
      return R
    }

    // 防具が足したスロットを1つの整数で持つ（memo のキー用）。
    // normal: 容量ごとに最大5個（6進）、body: 胴だけなので最大1個（2進）
    let poolCode = 0
    const POOL_RADIX = 6 ** 3 * 2 ** 3
    const slotWeight = PARTS.map((_, p) => [0, 1, 2, 3].map((size) => (size === 0 ? 0 : m > 1 && p === 1 ? 6 ** 3 * 2 ** (size - 1) : 6 ** (size - 1))))

    // キーの範囲: 不足の最小は floor - sufLoss（それ以下はそろえる）、最大は護石とマイナスの防具だけのとき
    const lo = deco.floor.map((f, j) => f - sufLoss[0][j])
    // （そろえた後の値は floor 以下なので、上限は floor も下回らないようにする）
    const hi = hiBySig.get(sigOf(run))!
    const key = makeKey(lo, hi, POOL_RADIX)
    const clampAt = sufLoss.map((row) => Int32Array.from(row, (x, j) => deco.floor[j] - x))
    const dctx = deco.context(pools, hi, POOL_RADIX)

    // 状態 = （何番目の部位まで決めたか、残りの不足、空きスロット）。同じ状態の答えは同じなので覚える
    const feasMemo = Array.from({ length: 6 }, () => new Map<number | string, boolean>())

    const partMultArr = Int32Array.from(partMult)
    const apply = (p: number, g: Group, sign: 1 | -1) => {
      const pm = partMultArr[p]
      const v = g.v
      for (let j = 0; j < D; j++) A[j] += sign * v[j] * pm
      if (g.slots > 0) {
        pools[p === 1 ? bodyPool : 0].b[g.slots - 1] += sign
        poolCode += sign * slotWeight[p][g.slots]
      }
    }

    const bestRatio = deco.bestRatio
    const slotsFor = deco.slotsFor
    // k 番目以降の部位をうまく選べば、条件を満たせるか
    const feasible = (k: number): boolean => {
      stats.armorNodes++
      const R = need(k)
      let free = 0
      let freeMult = 0
      for (let i = 0; i < pools.length; i++) {
        const b = pools[i].b
        const c = b[0] + 2 * b[1] + 3 * b[2]
        free += c
        freeMult += c * pools[i].mult
      }
      const sa = sufArmor[k]
      // 残りの部位の防具で最大限稼いだあとの不足を、系統ごとに要るスロットの最少で数える。
      // 今の空きスロットと残りの部位のスロット（倍率のかかるものは倍率の数だけ）を合わせても足りなければ成り立たない
      if (deco.singlePositive) {
        let lower = 0
        for (let j = 0; j < D; j++) {
          const rest = R[j] - sa[j]
          if (rest > 0) lower += slotsFor(j, rest)
        }
        if (lower > freeMult + sufSlotsMult[k]) return false
      }
      if (k === 5) return dctx.exists(R, poolCode, pools)
      // 上限による打ち切り: 今の空きスロット + 残りの部位で最大限稼いでも足りないなら成り立たない
      const sg = sufGain[k]
      let slotsNeeded = 0
      let demand = 0
      for (let j = 0; j < D; j++) {
        if (R[j] > sg[j] + freeMult * bestRatio[j]) return false
        // 残りの部位の防具だけで足りない分は、装飾品で埋めるしかない
        const rest = R[j] - sa[j]
        if (rest > 0) slotsNeeded += rest / (bestRatio[j] * maxMult)
        if (R[j] > 0 && bestRatio[j] > 0) demand += R[j] / (bestRatio[j] * maxMult)
      }
      if (deco.singlePositive && slotsNeeded > free + sufSlots[k] + 1e-9) return false
      // 不足を全部スロットに換算した量が、空きスロット + 残りの部位で得られる換算値を超えたら成り立たない
      if (deco.singlePositive && demand > free + sufEquiv[k] + 1e-9) return false
      const kk = key(R, clampAt[k], poolCode)
      const memo = feasMemo[k]
      const hit = memo.get(kk)
      if (hit !== undefined) return hit
      let ok = false
      const p = order[k]
      const plist = pareto[p]
      const peq = paretoEquiv[p]
      const restEquiv = free + sufEquiv[k + 1] + 1e-9
      for (let gi = 0; gi < plist.length; gi++) {
        if (deco.singlePositive && demand > restEquiv + peq[gi]) break
        const g = plist[gi]
        apply(p, g, 1)
        ok = feasible(k + 1)
        apply(p, g, -1)
        if (ok) break
      }
      memo.set(kk, ok)
      return ok
    }

    // 防御力の高い順に、条件を満たす組み合わせを上位 limit 件まで集める
    const threshold = () => (top.length < limit ? -Infinity : top[top.length - 1].def)
    const collect = (k: number, upper: number) => {
      if (k === 5) {
        if (usage) {
          for (const g of chosen) for (const a of g.members) usage.armors.add(a)
          if (++usage.combos > usage.cap) {
            usage.overflow = true
            stop = true
          }
          return
        }
        const sol = dctx.solve(need(5), poolCode, pools)!
        stats.feasibleCombos++
        const combo: Combo = {
          groups: chosen.slice(),
          sol,
          pools: pools.map((pl) => ({ ...pl, b: [...pl.b] as Pool["b"] })),
          bodyMult: m,
          neset: run.neset,
          totalSlots: q.weaponSlots + q.charm.slots + chosen.reduce((s, g) => s + g.slots, 0),
        }
        addRows(combo, top, limit, seen, stats, rowFilter)
        if (q.exists && top.length > 0) stop = true
        return
      }
      const p = order[k]
      // ここで成り立たなかったグループ。これに劣る（どの系統のポイントもスロットも以下の）グループも成り立たないので試さない
      const failed: Group[] = []
      for (const g of groups[p]) {
        // 防御力の高い順に並べているので、最低防御力に届かなければ、この先のグループも届かない
        if (upper - groups[p][0].maxDef + g.maxDef < minDefense) break
        // 同じく、ここで上位に入らなければ、この先のグループも入らない
        if (upper - groups[p][0].maxDef + g.maxDef <= threshold()) {
          stats.truncated = true
          break
        }
        if (failed.some((f) => dominates(f, g))) continue
        apply(p, g, 1)
        if (feasible(k + 1)) {
          chosen[p] = g
          collect(k + 1, upper - groups[p][0].maxDef + g.maxDef)
          if (stop) {
            apply(p, g, -1)
            return
          }
        } else failed.push(g)
        apply(p, g, -1)
      }
    }

    // 全部で何件あるかは数えない（数えるには、上位に入らない組み合わせまで全部たどる必要がある）。
    // 上限に届かなければ、集めた件数がそのまま全件になる
    if (feasible(0)) collect(0, sufDef[0])
  }

  stats.totalRows = top.length
  const results = top.map((row) => toResult(row, data, q))
  stats.ms = performance.now() - t0
  return { results, stats }
}

interface TopRow {
  def: number
  combo: Combo
  armors: Armor[]
  alternatives: Armor[][]
}

interface RowFilter {
  minDefense: number
  minResist: Partial<Record<Element, number>>
}

/**
 * まとめた防具のグループを1件ずつの組み合わせに展開し、防御力の高い順に limit 件まで top に入れる。
 * 目標の系統のポイントを持たないグループは展開せず、防御力が一番高い防具で1行にまとめる。
 * ただし耐性の下限があるときは、まとめると条件に合う防具を見落とすので、まとめない
 */
function addRows(c: Combo, top: TopRow[], limit: number, seen: Set<string>, stats: SolveStats, filter: RowFilter) {
  const threshold = () => (top.length < limit ? -Infinity : top[top.length - 1].def)
  const resistKeys = ELEMENTS.filter((e) => filter.minResist[e] !== undefined)
  const merge = resistKeys.length === 0
  const mergeable = c.groups.map((g) => merge && g.v.every((x) => x === 0))
  const pick: Armor[] = new Array(5)
  const restMax = [0, 0, 0, 0, 0, 0]
  for (let p = 4; p >= 0; p--) restMax[p] = restMax[p + 1] + c.groups[p].maxDef
  const walk = (p: number, def: number) => {
    if (def + restMax[p] < filter.minDefense) return
    if (def + restMax[p] <= threshold()) {
      stats.truncated = true
      return
    }
    if (p === 5) {
      for (const e of resistKeys) {
        let sum = 0
        for (const a of pick) sum += a.resist[e]
        if (sum < filter.minResist[e]!) return
      }
      const key = pick.map((a) => a.name).join("|")
      if (seen.has(key)) return
      seen.add(key)
      // 防御力の高い順を保つ位置（同じ防御力なら後ろ）を二分探索で求める
      let lo = 0
      let hi = top.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (top[mid].def >= def) lo = mid + 1
        else hi = mid
      }
      const alternatives = c.groups.map((g, i) => (mergeable[i] ? g.members.slice(1) : []))
      top.splice(lo, 0, { def, combo: c, armors: pick.slice(), alternatives })
      if (top.length > limit) {
        top.pop()
        stats.truncated = true
      }
      return
    }
    const members = c.groups[p].members
    const n = mergeable[p] ? 1 : members.length
    for (let i = 0; i < n; i++) {
      pick[p] = members[i]
      walk(p + 1, def + members[i].defense.max)
    }
  }
  walk(0, 0)
}

function toResult({ def, combo, armors, alternatives }: TopRow, data: SolverData, q: Query): Result {
  const resist = Object.fromEntries(ELEMENTS.map((e) => [e, armors.reduce((s, a) => s + a.resist[e], 0)])) as Record<Element, number>
  const decos: DecoUse[] = combo.sol.picks.map((pk) => ({
    name: data.decorations[pk.deco].name,
    count: pk.count,
    place: combo.pools[pk.pool].place,
  }))
  return {
    armors,
    decos,
    defense: def,
    resist,
    bodyMult: combo.bodyMult,
    neset: combo.neset,
    usedSlots: combo.sol.used,
    totalSlots: combo.totalSlots,
    alternatives,
    charm: q.charm,
    targets: q.targets,
  }
}

/**
 * 目標の系統のポイントとスロットがどれも別の護石以下の護石（下位互換）を除く。
 * その護石でできる組み合わせは、上位の護石でも同じ防具・装飾品でできるので、結果が重なるだけになる。
 * 目標の系統で同じ働きの護石が複数あるときは、マイナスの少ないもの（目標外のマイナスのスキルが発動しにくい）、
 * 同じなら先に登録したものを残す
 */
function usefulCharms(charms: Charm[], systems: string[]): Charm[] {
  const atLeast = (a: Charm, b: Charm) => a.slots >= b.slots && systems.every((s) => (a.skills[s] ?? 0) >= (b.skills[s] ?? 0))
  const minus = (c: Charm) => Object.values(c.skills).reduce((t, v) => t + Math.min(0, v), 0)
  const before = (d: Charm, j: number, c: Charm, i: number) => minus(d) > minus(c) || (minus(d) === minus(c) && j < i)
  return charms.filter((c, i) => !charms.some((d, j) => j !== i && atLeast(d, c) && (!atLeast(c, d) || before(d, j, c, i))))
}

/** どの系統のポイントもスロットも、charms の中の最大をとった護石。これで組めなければ、charms のどれでも組めない */
function bestOf(charms: Charm[]): Charm {
  const best: Charm = { skills: {}, slots: 0 }
  for (const c of charms) {
    best.slots = Math.max(best.slots, c.slots)
    for (const [s, p] of Object.entries(c.skills)) best.skills[s] = Math.max(best.skills[s] ?? 0, p)
  }
  return best
}

const canBuild = (data: SolverData, q: Query) => solve(data, { ...q, limit: 1, exists: true }).results.length > 0

/** a の組み合わせ（ほかの候補も含む）が、すべて b の行に入っているか */
function within(a: Result, b: Result): boolean {
  const has = (p: number, x: Armor) => b.armors[p] === x || b.alternatives[p].includes(x)
  return a.charm === b.charm && a.armors.every((x, p) => has(p, x)) && a.alternatives.every((list, p) => list.every((x) => has(p, x)))
}

/**
 * 登録した護石をまとめて検索する。条件の満たし方と護石の組ごとに上位 limit 件を集め、防御力の高い順に limit 件にまとめる
 * （どの組の上位 limit 件にも入らない組み合わせは、まとめた上位 limit 件にも入らない）
 */
export function solveCharms(data: SolverData, q: MultiQuery): { results: Result[]; stats: SolveStats } {
  const t0 = performance.now()
  const limit = q.limit ?? 500
  const stats = emptyStats()
  const best = bestOf(q.charms)
  let all: Result[] = []
  for (const targets of waysToMeet(q.targets, data.compounds, (t) => canBuild(data, { ...q, charm: best, targets: t }))) {
    const charms = usefulCharms(q.charms, Object.keys(targets))
    if (charms.length > 1 && !canBuild(data, { ...q, charm: best, targets })) continue
    for (const charm of charms) {
      // すでに limit 件を超えているなら、その最後の行より防御力の低い組み合わせは探さなくてよい
      const minDefense = stats.truncated && all.length === limit ? Math.max(q.minDefense ?? 0, all[limit - 1].defense) : q.minDefense
      const r = solve(data, { ...q, charm, targets, minDefense })
      stats.armorNodes += r.stats.armorNodes
      stats.decoSolves += r.stats.decoSolves
      stats.decoCacheHits += r.stats.decoCacheHits
      stats.feasibleCombos += r.stats.feasibleCombos
      stats.truncated ||= r.stats.truncated
      // 同じ組み合わせが、別の満たし方でも見つかることがある
      const others = all.filter((x) => x.targets !== targets && x.charm === charm)
      const added = r.results.filter((x) => !others.some((o) => within(x, o)))
      const covered = new Set(others.filter((o) => added.some((x) => within(o, x))))
      // 同じ防御力なら、先に見つけたもの（そのままの条件、先に登録した護石）を前にする。sort は安定なので並びが保たれる
      all = all.filter((x) => !covered.has(x)).concat(added).sort((a, b) => b.defense - a.defense)
      if (all.length > limit) {
        all.length = limit
        stats.truncated = true
      }
    }
  }
  stats.totalRows = all.length
  stats.ms = performance.now() - t0
  return { results: all, stats }
}

export function charmLabel(c: Charm): string {
  const skills = Object.entries(c.skills).map(([k, v]) => `${k}${v > 0 ? "+" : ""}${v}`)
  if (!skills.length && !c.slots) return "なし"
  return [...skills, `スロ${c.slots}`].join(" ")
}

/** 追加スキル検索の候補。系統ごとに、必要ポイントの低い順 */
export interface ExtraCandidate {
  system: string
  levels: { name: string; points: number }[]
}

/**
 * 追加スキル検索。今の条件に、候補のスキルを1つ足しても組める（どれかの護石で1件以上ある）スキルの名前を返す。
 * 同じ系統は低いレベルから調べ、組めなかったら、それより上のレベルも組めないので打ち切る。
 * 条件に入っている系統は、今より上のレベルだけを調べる
 */
export function searchExtraSkills(
  data: SolverData,
  q: MultiQuery,
  candidates: ExtraCandidate[],
): { names: string[]; ms: number } {
  const t0 = performance.now()
  const { compounds } = data
  const best = bestOf(q.charms)
  const ways = waysToMeet(q.targets, compounds, (t) => canBuild(data, { ...q, charm: best, targets: t }))
  // 足したあとの組み合わせは、今の条件も満たす。なので、今の条件を満たす組み合わせに出てくる防具だけを使えばよい。
  // 今の条件で組める組み合わせが多すぎるときは、集めるだけで時間がかかるので、集めるのをやめて全部の防具で調べる
  // 足すスキルの系統のポイントが付いた護石は、今の条件では下位互換でも除かない
  const checkers = usefulCharms(q.charms, [...new Set([...ways.flatMap((t) => Object.keys(t)), ...candidates.map((c) => c.system)])]).map((charm) => {
    const usage: Usage = { cap: 20000, combos: 0, armors: new Set(), overflow: false }
    const alive = ways.filter((targets) => {
      if (usage.overflow) return canBuild(data, { ...q, charm, targets })
      const before = usage.combos
      solve(data, { ...q, charm, targets, minResist: {}, limit: Infinity }, usage)
      return usage.combos > before
    })
    const armors = usage.overflow ? undefined : usage.armors
    const known = new Map<string, boolean>()
    const ok = (targets: Targets) => {
      const key = targetsKey(targets)
      let v = known.get(key)
      if (v === undefined) known.set(key, (v = canBuild(data, { ...q, charm, targets, armors })))
      return v
    }
    return { alive, ok }
  })
  /** 今の条件の満たし方 t に、系統 system の points を足した条件の満たし方 */
  const extend = (t: Targets, system: string, points: number): Targets[] =>
    covers(t, system, points, compounds)
      ? [t]
      : [{ ...t, [system]: points }, ...compounds.filter((c) => (c.gives[system] ?? 0) >= points).map((c) => withCompound(t, c))]
  const names: string[] = []
  for (const c of candidates) {
    const cur = q.targets[c.system] ?? 0
    for (const l of c.levels) {
      if (l.points <= cur) continue
      if (!checkers.some(({ alive, ok }) => alive.some((t) => extend(t, c.system, l.points).some(ok)))) break
      names.push(l.name)
    }
  }
  return { names, ms: performance.now() - t0 }
}
