import { useEffect, useRef, useState } from "react"

import { type FrameHit, type FrameQuery, searchFrames } from "./frame-search"
import type { Charm } from "./solver/types"

/** 早い順にこれだけ見つけたら、検索を終える */
export const FRAME_LIMIT = 50

/** フレームの範囲の初期値 */
export const FRAME_RANGE = { from: 0, to: 10_000_000 }

/** hits は、検索中ならそこまでに見つけたもの */
export type FrameState = { status: "running"; hits: FrameHit[]; rate: number } | { status: "done"; hits: FrameHit[]; ms: number } | undefined

/** フレーム検索の入力と結果。key（護石検索の条件）が変わったら、結果だけを消す */
export function useFrameSearch(key: unknown) {
  const [query, setQuery] = useState<FrameQuery>({ meld: "マカフシギ", ...FRAME_RANGE })
  const [state, setState] = useState<FrameState>()
  const running = useRef<AbortController>(null)

  /** 検索をやめて、そこまでの結果を残す */
  const stop = () => running.current?.abort()
  const clear = () => {
    stop()
    running.current = null
    setState(undefined)
  }
  useEffect(() => clear, [key])

  const run = async (query: FrameQuery, keyOf: (c: Charm) => string | null) => {
    stop()
    const mine = (running.current = new AbortController())
    // 次の検索を始めたか、結果を消したあとは、何も出さない
    const show = (s: FrameState) => running.current === mine && setState(s)
    const t0 = performance.now()
    const onProgress = (rate: number, hits: FrameHit[]) => show({ status: "running", hits, rate })
    const hits = await searchFrames(query, { keyOf, limit: FRAME_LIMIT, signal: mine.signal, onProgress })
    show({ status: "done", hits, ms: performance.now() - t0 })
  }

  return { query, setQuery, state, run, stop, clear }
}
