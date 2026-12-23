import { useCallback, useEffect, useRef, useState } from "react"

import type { CharmQuery, NeededCharm } from "./charm-search"
import type { ExtraCandidate } from "./solve"
import type { MultiQuery, Result, SolveStats } from "./types"
import type { WorkerRequest, WorkerResponse } from "./worker"

/** 検索に使った条件のうち、どの種類の検索にもあるもの */
export type SearchedQuery = CharmQuery

export type SolverState =
  | { status: "idle" }
  | { status: "running"; kind: WorkerRequest["kind"] }
  | { status: "done"; query: MultiQuery; results: Result[]; stats: SolveStats }
  /** 追加スキル検索の結果。今の条件に1つ足しても組めるスキルの名前 */
  | { status: "extra"; query: SearchedQuery; names: string[]; ms: number }
  /** 護石検索の結果 */
  | { status: "charms"; query: SearchedQuery; charms: NeededCharm[]; ms: number }
  | { status: "error"; message: string }

// union の各型から id を除く（Omit は union に分配されないので）
type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never

/** 検索用の Worker を1つ持ち、最後に投げた検索の結果だけを返す */
export function useSolver() {
  const workerRef = useRef<Worker | null>(null)
  const lastId = useRef(0)
  const [state, setState] = useState<SolverState>({ status: "idle" })

  useEffect(() => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
    workerRef.current = worker
    return () => worker.terminate()
  }, [])

  const send = useCallback((req: WithoutId<WorkerRequest>) => {
    const worker = workerRef.current
    if (!worker) return
    const id = ++lastId.current
    setState({ status: "running", kind: req.kind })
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const res = e.data
      if (res.id !== lastId.current) return // 古い検索の結果は捨てる
      if (res.kind === "error") setState({ status: "error", message: res.error })
      else if (res.kind === "search" && req.kind === "search") setState({ status: "done", query: req.query, results: res.results, stats: res.stats })
      else if (res.kind === "charms") setState({ status: "charms", query: req.query, charms: res.charms, ms: res.ms })
      else if (res.kind === "extra") setState({ status: "extra", query: req.query, names: res.names, ms: res.ms })
    }
    worker.postMessage({ ...req, id } as WorkerRequest)
  }, [])

  const run = useCallback((query: MultiQuery) => send({ kind: "search", query }), [send])
  const runExtra = useCallback((query: MultiQuery, candidates: ExtraCandidate[]) => send({ kind: "extra", query, candidates }), [send])

  const runCharms = useCallback((query: CharmQuery) => send({ kind: "charms", query }), [send])

  /** 結果を消して、検索前の状態に戻す。検索中なら、その結果も捨てる */
  const reset = useCallback(() => {
    lastId.current++
    setState({ status: "idle" })
  }, [])

  return { state, run, runExtra, runCharms, reset }
}
