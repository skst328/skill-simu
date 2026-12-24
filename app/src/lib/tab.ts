/**
 * 画面のタブ。開いているタブは URL の末尾（#charms など）に入れて、読み込み直しても同じタブが開くようにする。
 * ブラウザの「戻る」でも前のタブに戻れる
 */
import { useCallback, useEffect, useRef, useState } from "react"

export type Tab = "search" | "charms" | "myset"
export const TABS: [Tab, string][] = [
  ["search", "検索"],
  ["charms", "護石"],
  ["myset", "マイセット"],
]

const fromHash = (): Tab => {
  const h = location.hash.slice(1)
  return h === "charms" || h === "myset" ? h : "search"
}

export function useTab() {
  const [tab, setTab] = useState<Tab>(fromHash)
  useEffect(() => {
    const onHash = () => setTab(fromHash())
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])
  const go = useCallback((t: Tab) => {
    // 検索タブは # を付けない（URL をきれいに保つ）
    if (t === "search") history.pushState(null, "", location.pathname + location.search)
    else location.hash = t
    setTab(t)
    window.scrollTo({ top: 0 })
  }, [])
  return [tab, go] as const
}

/** ブラウザの「戻る」「進む」でタブが変わったら、開いている窓を閉じる。検索タブは隠すだけなので、閉じないと窓がほかのタブの上に残る */
export function useCloseOnBack(close: () => void) {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    const onPop = () => latest.current()
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])
}
