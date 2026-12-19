/// <reference lib="webworker" />
/**
 * 検索を画面とは別のスレッドで動かす。防具のデータ（2.5MB）もここで読み込み、画面側には持たない
 */
import armorUrl from "../../../data/armor.json?url"
import manualUrl from "../../../data/armor_manual.json?url"
import decorationsUrl from "../../../data/decorations.json?url"
import { type ExtraCandidate, searchExtraSkills, solveCharms, type SolverData } from "./solve"
import type { MultiQuery, Result, SolveStats } from "./types"

export type WorkerRequest =
  | { id: number; kind: "search"; query: MultiQuery }
  | { id: number; kind: "extra"; query: MultiQuery; candidates: ExtraCandidate[] }
export type WorkerResponse =
  | { id: number; kind: "search"; results: Result[]; stats: SolveStats }
  | { id: number; kind: "extra"; names: string[]; ms: number }
  | { id: number; kind: "error"; error: string }

const load = (url: string) => fetch(url).then((r) => r.json())
// armor_manual.json は armor.json にない防具を足すためのもの
const dataPromise: Promise<SolverData> = Promise.all([load(armorUrl), load(manualUrl), load(decorationsUrl)]).then(
  ([armor, manual, decorations]) => ({ armor: [...armor, ...manual], decorations }),
)

const post = (res: WorkerResponse) => self.postMessage(res)

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data
  try {
    const data = await dataPromise
    if (req.kind === "search") {
      const { results, stats } = solveCharms(data, req.query)
      post({ id: req.id, kind: "search", results, stats })
    } else {
      const { names, ms } = searchExtraSkills(data, req.query, req.candidates)
      post({ id: req.id, kind: "extra", names, ms })
    }
  } catch (err) {
    post({ id: req.id, kind: "error", error: err instanceof Error ? err.message : String(err) })
  }
}
