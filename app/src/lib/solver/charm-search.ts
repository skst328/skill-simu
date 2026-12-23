/**
 * 護石検索。条件のスキルを組むのに要る護石を、最低限のもの（どれも、ほかの護石より厳しくない）だけ並べる。
 *
 * 護石を良くして組めなくなることはないので、組める・組めないの境目だけが分かればよい。
 * 条件の満たし方（compound.ts）ごとに、境目を charm-engine.ts で求める。ここでは、ゲームで出うる護石の表と、結果のまとめを受け持つ。
 */
import { compoundHope, type FoundCharm, makeExplorer, MAX_POINTS, openWays, type OpenWay, type PairTable } from "./charm-engine.ts"
import { extend, type Targets, targetsKey, waysToMeet } from "./compound.ts"
import type { ExtraCandidate, SolverData } from "./solve.ts"
import type { Query } from "./types.ts"

export interface Range {
  min: number
  max: number
}

/** data/amulets.json。鑑定前のお守りの種類ごとに、第1・第2スキルに付くポイントの範囲 */
export interface AmuletData {
  /** 鑑定前の名前（なぞのお守り など）。画面には出さない */
  types: string[]
  systems: { system: string; ranges: Record<string, { skill1?: Range; skill2?: Range }> }[]
}

export interface NeededCharm {
  slots: number
  /** 第1スキル・第2スキル。条件に関係しないところは null */
  skill1: [system: string, points: number] | null
  skill2: [system: string, points: number] | null
}

export type CharmQuery = Omit<Query, "charm" | "limit" | "exists" | "armors">

/** お守りの種類と充足値（1〜20）ごとの、スロットの数の上限 */
const SLOT_LIMIT: Record<string, (fill: number) => number> = {
  なぞのお守り: (fill) => (fill <= 10 ? 1 : 0),
  光るお守り: (fill) => (fill <= 16 ? 2 : 1),
  古びたお守り: () => 3,
  風化したお守り: (fill) => (fill > 1 ? 3 : 0),
}

/** 充足値。第1・第2スキルのポイントが、それぞれの上限に対してどれだけ高いか */
const fillOf = (p1: number, max1: number, p2 = 0, max2 = 1) => Math.floor(((p1 * max2 + p2 * max1) * 10) / (max1 * max2))

/** 護石に求めるスキル。0 ポイントは求めないことを表す */
type Want = [system: string, points: number]

const N = MAX_POINTS + 1

/** ゲームで出うる護石かどうかを答える */
function makeCatalog(amulets: AmuletData) {
  const ranges = new Map(amulets.systems.map((s) => [s.system, s.ranges]))
  /** 種類 t の、第1スキルが a 以上・第2スキルが b 以上（なければ null）の護石に付くスロットの上限。出なければ -1 */
  const limitOf = (t: string, a: Want, b: Want | null): number => {
    const r1 = ranges.get(a[0])?.[t]?.skill1
    if (!r1 || a[1] > r1.max) return -1
    const r2 = b && ranges.get(b[0])?.[t]?.skill2
    if (b && (!r2 || b[1] > r2.max)) return -1
    return SLOT_LIMIT[t](fillOf(Math.max(a[1], r1.min), r1.max, b?.[1], r2?.max))
  }
  /** 第2スキルだけを求めるとき、第1スキルは何でもよい */
  const limitAny = (t: string, b: Want): number =>
    Math.max(-1, ...amulets.systems.filter((s) => s.system !== b[0] && s.ranges[t]?.skill1).map((s) => limitOf(t, [s.system, 1], b)))

  const cache = new Map<string, number[]>()
  /** 種類ごとのスロットの上限。a は第1スキル、b は第2スキル */
  const limits = (a: Want | null, b: Want | null): number[] => {
    const key = `${a},${b}`
    let v = cache.get(key)
    if (!v) cache.set(key, (v = amulets.types.map((t) => (a ? limitOf(t, a, b) : limitAny(t, b!)))))
    return v
  }
  const pick = (w: Want): Want | null => (w[1] > 0 ? w : null)
  /** 求めるスキルの、第1・第2スキルへの置き方。出る種類の多いほうを返す。どちらでも出なければ null */
  const arrange = (x: Want, y: Want, slots: number): [Want | null, Want | null] | null => {
    const a = pick(x) ?? pick(y)
    const b = pick(x) && pick(y)
    if (!a) return slots <= 3 ? [null, null] : null
    const ways: [Want | null, Want | null][] = [[a, b], [b, a]]
    const [m, n] = ways.map(([p, q]) => limits(p, q).filter((l) => l >= slots).length)
    return m === 0 && n === 0 ? null : m >= n ? ways[0] : ways[1]
  }
  /** 求めるスキルを満たす護石のうち、ポイントが最低のもの（種類によって、付くポイントの下限が違う） */
  const lowest = (x: Want, y: Want, slots: number): [Want, Want][] => {
    if (!pick(x) && !pick(y)) return [[x, y]]
    const up = (w: Want, r: Range | undefined): Want => (w[1] > 0 && r ? [w[0], Math.max(w[1], r.min)] : w)
    return amulets.types.flatMap((t, i): [Want, Want][] => {
      const rx = ranges.get(x[0])?.[t]
      const ry = ranges.get(y[0])?.[t]
      const out: [Want, Want][] = []
      if (limits(pick(x), pick(y))[i] >= slots) out.push([up(x, rx?.skill1), up(y, ry?.[x[1] > 0 ? "skill2" : "skill1"])])
      if (limits(pick(y), pick(x))[i] >= slots) out.push([up(x, rx?.[y[1] > 0 ? "skill2" : "skill1"]), up(y, ry?.skill1)])
      return out
    })
  }
  /** 第2スキルが b の y ポイントの護石（第1スキルは何でもよい）のスロットの上限。y は 0〜MAX_POINTS */
  const secondOnly = new Map<string, number[][]>()
  const secondCaps = (b: string): number[][] => {
    let v = secondOnly.get(b)
    if (!v) {
      v = amulets.types.map((t) => {
        const max = ranges.get(b)?.[t]?.skill2?.max ?? 0
        return Array.from({ length: N }, (_, y) => (y > 0 && y <= max ? limitAny(t, [b, y]) : -1))
      })
      secondOnly.set(b, v)
    }
    return v
  }
  /** 系統 a が x 以上・b が y 以上の護石のスロットの上限の表（添字は x * N + y）。出なければ -1。b が空なら a だけの表 */
  const capTable = (a: string, b: string): Int8Array => {
    const cap = new Int8Array(N * N).fill(-1)
    cap[0] = 3
    const raise = (i: number, s: number) => {
      if (s > cap[i]) cap[i] = s
    }
    amulets.types.forEach((t, ti) => {
      const slotsOf = SLOT_LIMIT[t]
      // 第1スキルが p、第2スキルが q。添字は、p のポイント × stepP + q のポイント × stepQ
      const fillIn = (p: string, q: string, stepP: number, stepQ: number) => {
        const r1 = ranges.get(p)?.[t]?.skill1
        const max2 = ranges.get(q)?.[t]?.skill2?.max ?? 0
        const only = q ? secondCaps(q)[ti] : []
        for (let y = 1; y <= max2; y++) raise(y * stepQ, only[y])
        if (!r1) return
        for (let x = 1; x <= r1.max; x++) {
          const p1 = Math.max(x, r1.min)
          raise(x * stepP, slotsOf(fillOf(p1, r1.max)))
          for (let y = 1; y <= max2; y++) raise(x * stepP + y * stepQ, slotsOf(fillOf(p1, r1.max, y, max2)))
        }
      }
      fillIn(a, b, N, 1)
      if (b) fillIn(b, a, 1, N)
      else for (let x = 1; x < N; x++) raise(x * N, secondCaps(a)[ti][x])
    })
    return cap
  }
  return { arrange, lowest, capTable }
}

/** 護石検索の下ごしらえ。条件の満たし方と、護石に求める系統の組を求める道具 */
function prepare(data: SolverData, amulets: AmuletData, q: CharmQuery) {
  const catalog = makeCatalog(amulets)
  const order = new Map(amulets.systems.map((s, i) => [s.system, i]))
  const charmMax = Object.fromEntries(
    amulets.systems.map((s) => [s.system, Math.max(0, ...Object.values(s.ranges).flatMap((r) => [r.skill1?.max ?? 0, r.skill2?.max ?? 0]))]),
  )
  const hope = compoundHope(data, q, charmMax)
  const ways = waysToMeet(q.targets, data.compounds, hope)
  const tables = new Map<string, PairTable>()
  /** 条件 targets で護石に求める系統の、組ごとの表。護石に付かない系統は、求めても仕方がない。onNew は、表を初めて作ったときに呼ぶ */
  const tablesOf = (targets: Targets, onNew?: (t: PairTable) => void): PairTable[] => {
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
        const cap = catalog.capTable(a, b)
        t = { a, b, cap, cells: Int16Array.from(cap.keys()).filter((i) => cap[i] >= 0), least: new Int8Array(N * N).fill(4) }
        tables.set(key, t)
        onNew?.(t)
      }
      return t
    })
  }
  return { catalog, order, hope, ways, tables, tablesOf }
}

export function searchCharms(data: SolverData, amulets: AmuletData, q: CharmQuery): { charms: NeededCharm[]; ms: number } {
  const t0 = performance.now()
  const { catalog, order, ways, tables, tablesOf } = prepare(data, amulets, q)
  const { arrange, lowest } = catalog
  const none: Want = ["", 0]
  /** 組める護石のうち、それ以上は減らせないもの */
  const found: FoundCharm[] = []
  /** 組めると分かった護石以上の護石を、表に書き込む */
  const mark = (t: PairTable, c: FoundCharm) => {
    let x0 = 0
    let y0 = 0
    for (const [s, p] of [[c.a, c.x], [c.b, c.y]] as const) {
      if (p === 0) continue
      if (s === t.a) x0 = p
      else if (s === t.b) y0 = p
      else return
    }
    for (let x = x0; x < N; x++) for (let y = y0; y < N; y++) if (t.least[x * N + y] > c.slots) t.least[x * N + y] = c.slots
  }
  const explore = makeExplorer(data, q, [...new Set(ways.flatMap((t) => Object.keys(t)))], (c) => {
    found.push(c)
    for (const t of tables.values()) mark(t, c)
  })
  for (const targets of ways) explore(targets, tablesOf(targets, (t) => found.forEach((c) => mark(t, c))))

  type Cell = { x: Want; y: Want; slots: number }
  const points = (c: Cell, s: string) => (c.x[0] === s ? c.x[1] : c.y[0] === s ? c.y[1] : 0)
  /** c は d より厳しくない */
  const easier = (c: Cell, d: Cell) =>
    c.slots <= d.slots && (c.x[1] === 0 || c.x[1] <= points(d, c.x[0])) && (c.y[1] === 0 || c.y[1] <= points(d, c.y[0]))
  const rank = (w: Want | null) => (w ? order.get(w[0])! : -1)
  // 見つけた護石を、実際に付くポイントに直す（同じものは1つにする）
  const real = new Map<string, Cell>()
  for (const { a, x: px, b, y: py, slots } of found)
    for (const [x, y] of lowest(px ? [a, px] : none, py ? [b, py] : none, slots)) real.set(`${x}/${y}/${slots}`, { x, y, slots })
  const charms = [...real.values()]
    .filter((c, _, all) => !all.some((d) => d !== c && easier(d, c)))
    .map((c): NeededCharm => {
      const [skill1, skill2] = arrange(c.x, c.y, c.slots)!
      return { slots: c.slots, skill1, skill2 }
    })
    .sort(
      (a, b) =>
        rank(a.skill1) - rank(b.skill1) ||
        rank(a.skill2) - rank(b.skill2) ||
        a.slots - b.slots ||
        (a.skill1?.[1] ?? 0) - (b.skill1?.[1] ?? 0) ||
        (a.skill2?.[1] ?? 0) - (b.skill2?.[1] ?? 0),
    )
  return { charms, ms: performance.now() - t0 }
}

/**
 * 護石検索の追加スキル検索。今の条件に、候補のスキルを1つ足しても、出うる護石のどれかで組めるスキルの名前を返す。
 * 候補の並びと、条件に入っている系統の扱いは searchExtraSkills と同じ
 */
export function searchCharmExtras(data: SolverData, amulets: AmuletData, q: CharmQuery, candidates: ExtraCandidate[]): { names: string[]; ms: number } {
  const t0 = performance.now()
  const { compounds } = data
  const { hope, ways, tablesOf } = prepare(data, amulets, q)
  const open = openWays(data, q, ways, tablesOf)
  const works = (way: OpenWay, t: Targets) => {
    if (!hope(t)) return false
    const systems = Object.keys(t)
    return makeExplorer(data, q, systems, undefined, way.armorsFor(systems))(t, tablesOf(t))
  }
  const known = new Map<string, boolean>()
  const names: string[] = []
  for (const c of candidates) {
    const cur = q.targets[c.system] ?? 0
    for (const l of c.levels) {
      if (l.points <= cur) continue
      const ok = open.some((way) =>
        extend(way.targets, c.system, l.points, compounds).some((t) => {
          const key = targetsKey(t)
          let v = known.get(key)
          if (v === undefined) known.set(key, (v = works(way, t)))
          return v
        }),
      )
      if (!ok) break
      names.push(l.name)
    }
  }
  return { names, ms: performance.now() - t0 }
}
