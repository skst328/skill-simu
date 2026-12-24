/// <reference lib="webworker" />
/**
 * 検索を画面とは別のスレッドで動かす。防具のデータ（2.5MB）もここで読み込み、画面側には持たない
 */
import amuletsUrl from "../../../data/amulets.json?url"
import armorUrl from "../../../data/armor.json?url"
import manualUrl from "../../../data/armor_manual.json?url"
import decorationsUrl from "../../../data/decorations.json?url"
import skillsUrl from "../../../data/skills.json?url"
import { type AmuletData, type CharmQuery, type NeededCharm, searchCharms } from "./charm-search"
import { readCompounds } from "./compound"
import { type ExtraCandidate, searchCharmExtras, searchExtraSkills } from "./extra-search"
import { solveCharms, type SolverData } from "./solve"
import type { Charm, CharmSets, MultiQuery, Result, SolveStats } from "./types"

export type WorkerRequest =
  | { id: number; kind: "search"; query: MultiQuery }
  | { id: number; kind: "extra"; query: MultiQuery; candidates: ExtraCandidate[] }
  | { id: number; kind: "charms"; query: CharmQuery }
  | { id: number; kind: "charmExtra"; query: CharmQuery; candidates: ExtraCandidate[] }
  /** 護石ごとに、装備を limit 件まで探す */
  | { id: number; kind: "charmSets"; query: CharmQuery; charms: Charm[]; limit: number }
export type WorkerResponse =
  | { id: number; kind: "search"; results: Result[]; stats: SolveStats }
  | { id: number; kind: "extra" | "charmExtra"; names: string[]; ms: number }
  | { id: number; kind: "charms"; charms: NeededCharm[]; ms: number }
  | { id: number; kind: "charmSets"; sets: CharmSets[]; ms: number }
  | { id: number; kind: "error"; error: string }

const load = (url: string) => fetch(url).then((r) => r.json())
// armor_manual.json は armor.json にない防具を足すためのもの
const dataPromise: Promise<SolverData> = Promise.all([load(armorUrl), load(manualUrl), load(decorationsUrl), load(skillsUrl)]).then(
  ([armor, manual, decorations, skills]) => ({ armor: [...armor, ...manual], decorations, compounds: readCompounds(skills) }),
)
// 護石検索のときだけ読む
let amuletsPromise: Promise<AmuletData> | undefined
const loadAmulets = () => (amuletsPromise ??= load(amuletsUrl))

const post = (res: WorkerResponse) => self.postMessage(res)

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data
  try {
    const data = await dataPromise
    if (req.kind === "search") {
      const { results, stats } = solveCharms(data, req.query)
      post({ id: req.id, kind: "search", results, stats })
    } else if (req.kind === "charms") {
      const { charms, ms } = searchCharms(data, await loadAmulets(), req.query)
      post({ id: req.id, kind: "charms", charms, ms })
    } else if (req.kind === "charmSets") {
      const t0 = performance.now()
      const sets = req.charms.map((charm) => ({ charm, results: solveCharms(data, { ...req.query, charms: [charm], limit: req.limit }).results }))
      post({ id: req.id, kind: "charmSets", sets, ms: performance.now() - t0 })
    } else {
      const { names, ms } =
        req.kind === "extra" ? searchExtraSkills(data, req.query, req.candidates) : searchCharmExtras(data, await loadAmulets(), req.query, req.candidates)
      post({ id: req.id, kind: req.kind, names, ms })
    }
  } catch (err) {
    post({ id: req.id, kind: "error", error: err instanceof Error ? err.message : String(err) })
  }
}
