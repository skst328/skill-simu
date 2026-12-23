/**
 * 追加スキル検索。今の条件に、候補のスキルを1つ足しても組めるスキルの名前を返す。
 *
 * 使える護石を表（PairTable）にまとめ、どれかの護石で組めるかを charm-engine.ts で1度に調べる。
 * 装備検索では登録した護石、護石検索ではゲームで出うる護石をすべて使う。
 */
import { charmTables, compoundHope, type EngineQuery, makeExplorer, MAX_POINTS, type OpenWay, openWays, type PairTable } from "./charm-engine.ts"
import { type AmuletData, type CharmQuery, possibleCharms } from "./charm-search.ts"
import { extend, type Targets, targetsKey, waysToMeet } from "./compound.ts"
import { canBuild, type SolverData } from "./solve.ts"
import type { Charm, MultiQuery } from "./types.ts"

/** 候補。系統ごとに、必要ポイントの低い順 */
export interface ExtraCandidate {
  system: string
  levels: { name: string; points: number }[]
}

export interface ExtraResult {
  names: string[]
  ms: number
}

interface UsableCharms {
  charmMax: Record<string, number>
  tablesOf: (t: Targets) => PairTable[]
  /** 表の上では組める条件 t を、本当に組めるか確かめる。find は、別の表で調べ直す関数。表が正確なら要らない */
  confirm?: (t: Targets, find: (tables: PairTable[]) => boolean) => boolean
}

/**
 * 同じ系統は低いレベルから調べ、組めなかったら、それより上のレベルも組めないので打ち切る。
 * 条件に入っている系統は、今より上のレベルだけを調べる
 */
function searchExtras(data: SolverData, q: EngineQuery & { targets: Targets }, candidates: ExtraCandidate[], { charmMax, tablesOf, confirm }: UsableCharms): string[] {
  const { compounds } = data
  const hope = compoundHope(data, q, charmMax)
  const open = openWays(data, q, waysToMeet(q.targets, compounds, hope), tablesOf)
  /** 条件 t → 組めるか。違う候補や満たし方から、同じ条件になることがある */
  const known = new Map<string, boolean>()
  const works = (way: OpenWay, t: Targets) => {
    const key = targetsKey(t)
    let ok = known.get(key)
    if (ok === undefined) {
      ok = false
      if (hope(t)) {
        const systems = Object.keys(t)
        const explore = makeExplorer(data, q, systems, undefined, way.armorsFor(systems))
        const find = (tables: PairTable[]) => explore(t, tables)
        ok = find(tablesOf(t)) && (!confirm || confirm(t, find))
      }
      known.set(key, ok)
    }
    return ok
  }
  const names: string[] = []
  for (const c of candidates) {
    const cur = q.targets[c.system] ?? 0
    for (const l of c.levels) {
      if (l.points <= cur) continue
      if (!open.some((way) => extend(way.targets, c.system, l.points, compounds).some((t) => works(way, t)))) break
      names.push(l.name)
    }
  }
  return names
}

/** 登録した護石の表。マイナスのポイントは 0 とみなす */
function registeredTables(charms: Charm[], charmMax: Record<string, number>) {
  const N = MAX_POINTS + 1
  return charmTables(charmMax, (a, b) => {
    const cap = new Int8Array(N * N).fill(-1)
    for (const c of charms) {
      const px = Math.max(0, c.skills[a] ?? 0)
      const py = Math.max(0, c.skills[b] ?? 0)
      for (let x = 0; x <= px; x++) for (let y = 0; y <= py; y++) cap[x * N + y] = Math.max(cap[x * N + y], c.slots)
    }
    return cap
  }).tablesOf
}

/** 装備検索の追加スキル検索。登録した護石（スキルは2つまで）のどれかで組めるものを返す */
export function searchExtraSkills(data: SolverData, q: MultiQuery, candidates: ExtraCandidate[]): ExtraResult {
  const t0 = performance.now()
  const charmMax: Record<string, number> = {}
  for (const c of q.charms) for (const [s, p] of Object.entries(c.skills)) charmMax[s] = Math.max(charmMax[s] ?? 0, p)
  const names = searchExtras(data, q, candidates, {
    charmMax,
    tablesOf: registeredTables(q.charms, charmMax),
    // 条件の系統がマイナスの護石は、表では実際より良く見える。ほかの護石で組めなければ、1つずつ正確に調べる
    confirm: (t, find) => {
      const minus = q.charms.filter((c) => Object.keys(t).some((s) => c.skills[s] < 0))
      if (!minus.length) return true
      const others = q.charms.filter((c) => !minus.includes(c))
      if (others.length && find(registeredTables(others, charmMax)(t))) return true
      return minus.some((charm) => canBuild(data, { ...q, charm, targets: t }))
    },
  })
  return { names, ms: performance.now() - t0 }
}

/** 護石検索の追加スキル検索。出うる護石のどれかで組めるものを返す */
export function searchCharmExtras(data: SolverData, amulets: AmuletData, q: CharmQuery, candidates: ExtraCandidate[]): ExtraResult {
  const t0 = performance.now()
  return { names: searchExtras(data, q, candidates, possibleCharms(amulets)), ms: performance.now() - t0 }
}
