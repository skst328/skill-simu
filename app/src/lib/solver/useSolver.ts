import { useCallback, useEffect, useRef, useState } from "react"

import { extraCandidates } from "../catalog"
import type { CharmQuery, NeededCharm } from "./charm-search"
import type { Charm, CharmSets, MultiQuery, Result, SolveStats } from "./types"
import type { WorkerRequest, WorkerResponse } from "./worker"

/** 検索に使った条件のうち、どの種類の検索にもあるもの */
export type SearchedQuery = CharmQuery

/** 追加スキル検索。結果の条件に1つ足しても組めるスキルの名前。まだ調べていなければ undefined */
export type ExtraState = { status: "running" } | { status: "done"; names: string[]; ms: number } | { status: "error"; message: string } | undefined

/** 選んだ護石ごとの装備検索。まだ調べていなければ undefined */
export type SetsState = { status: "running" } | { status: "done"; sets: CharmSets[]; ms: number } | { status: "error"; message: string } | undefined

export type SolverState =
  | { status: "idle" }
  | { status: "running"; kind: "search" | "charms" }
  | { status: "done"; query: MultiQuery; results: Result[]; stats: SolveStats; extra: ExtraState }
  /** 護石検索の結果 */
  | { status: "charms"; query: CharmQuery; charms: NeededCharm[]; ms: number; extra: ExtraState; sets: SetsState }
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

  /** 検索を投げる。あとから別の検索を投げたり、結果を消したりしたら、onResponse は呼ばない */
  const send = useCallback((req: WithoutId<WorkerRequest>, onResponse: (res: WorkerResponse) => void) => {
    const worker = workerRef.current
    if (!worker) return
    const id = ++lastId.current
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.id === lastId.current) onResponse(e.data)
    }
    worker.postMessage({ ...req, id } as WorkerRequest)
  }, [])

  const run = useCallback(
    (query: MultiQuery) => {
      setState({ status: "running", kind: "search" })
      send({ kind: "search", query }, (res) => {
        if (res.kind === "error") setState({ status: "error", message: res.error })
        else if (res.kind === "search") setState({ status: "done", query, results: res.results, stats: res.stats, extra: undefined })
      })
    },
    [send],
  )
  const runCharms = useCallback(
    (query: CharmQuery) => {
      setState({ status: "running", kind: "charms" })
      send({ kind: "charms", query }, (res) => {
        if (res.kind === "error") setState({ status: "error", message: res.error })
        else if (res.kind === "charms") setState({ status: "charms", query, charms: res.charms, ms: res.ms, extra: undefined, sets: undefined })
      })
    },
    [send],
  )
  /** 今の結果と同じ条件・同じ護石の範囲で、追加スキルを調べる */
  const runExtra = useCallback(
    () => {
      if (state.status !== "done" && state.status !== "charms") return
      const candidates = extraCandidates(state.query.job)
      setState({ ...state, extra: { status: "running" } })
      send(state.status === "done" ? { kind: "extra", query: state.query, candidates } : { kind: "charmExtra", query: state.query, candidates }, (res) => {
        if (res.kind === "error") setState({ ...state, extra: { status: "error", message: res.error } })
        else if (res.kind === "extra" || res.kind === "charmExtra") setState({ ...state, extra: { status: "done", names: res.names, ms: res.ms } })
      })
    },
    [send, state],
  )

  /** 護石検索の結果と同じ条件で、護石ごとに装備を探す */
  const runCharmSets = useCallback(
    (charms: Charm[], limit: number) => {
      if (state.status !== "charms") return
      setState({ ...state, sets: { status: "running" } })
      send({ kind: "charmSets", query: state.query, charms, limit }, (res) => {
        if (res.kind === "error") setState({ ...state, sets: { status: "error", message: res.error } })
        else if (res.kind === "charmSets") setState({ ...state, sets: { status: "done", sets: res.sets, ms: res.ms } })
      })
    },
    [send, state],
  )

  /** 結果を消して、検索前の状態に戻す。検索中なら、その結果も捨てる */
  const reset = useCallback(() => {
    lastId.current++
    setState({ status: "idle" })
  }, [])

  return { state, run, runExtra, runCharms, runCharmSets, reset }
}
