import { useCallback, useEffect, useRef, useState } from "react"

import type { ExtraCandidate } from "./solve"
import type { MultiQuery, Result, SolveStats } from "./types"
import type { WorkerRequest, WorkerResponse } from "./worker"

export type SolverState =
  | { status: "idle" }
  | { status: "running"; kind: "search" | "extra"; query: MultiQuery }
  | { status: "done"; query: MultiQuery; results: Result[]; stats: SolveStats }
  /** 追加スキル検索の結果。今の条件に1つ足しても組めるスキルの名前 */
  | { status: "extra"; query: MultiQuery; names: string[]; ms: number }
  | { status: "error"; query: MultiQuery; message: string }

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
    const { query } = req
    setState({ status: "running", kind: req.kind, query })
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const res = e.data
      if (res.id !== lastId.current) return // 古い検索の結果は捨てる
      if (res.kind === "error") setState({ status: "error", query, message: res.error })
      else if (res.kind === "search") setState({ status: "done", query, results: res.results, stats: res.stats })
      else setState({ status: "extra", query, names: res.names, ms: res.ms })
    }
    worker.postMessage({ ...req, id } as WorkerRequest)
  }, [])

  const run = useCallback((query: MultiQuery) => send({ kind: "search", query }), [send])
  const runExtra = useCallback((query: MultiQuery, candidates: ExtraCandidate[]) => send({ kind: "extra", query, candidates }), [send])

  /** 結果を消して、検索前の状態に戻す。検索中なら、その結果も捨てる */
  const reset = useCallback(() => {
    lastId.current++
    setState({ status: "idle" })
  }, [])

  return { state, run, runExtra, reset }
}
