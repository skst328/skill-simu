/**
 * 画面の切り替え。ホームのほかは、一番上のタブの中に、さらに切り替える画面がある（検索 = 条件と結果、護石 = 所持済みとウィッシュリスト）。
 * 条件と結果は、横に並べる幅（lg）があるときは両方を出すので、狭いときだけ切り替える。
 * 開いている画面は URL の末尾（#charms など）に入れて、読み込み直しても同じ画面が開くようにする。ブラウザの「戻る」でも前の画面に戻れる
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

export type Tab = "search" | "charms" | "myset"
export const TABS: [Tab, string][] = [
  ["search", "検索"],
  ["charms", "護石"],
  ["myset", "マイセット"],
]

export type View = "home" | "conditions" | "result" | "charms" | "wishes" | "myset"
const TAB_OF: Record<View, Tab | "home"> = { home: "home", conditions: "search", result: "search", charms: "charms", wishes: "charms", myset: "myset" }

/** 条件と結果を横に並べる幅があるか */
export const isWide = () => window.matchMedia("(min-width: 64rem)").matches

const fromHash = (): View => {
  const h = location.hash.slice(1)
  return Object.hasOwn(TAB_OF, h) ? (h as View) : "home"
}

export function useView() {
  const [view, setView] = useState(fromHash)
  const tab = TAB_OF[view]
  const current = useRef(view)
  /** タブごとに、最後に開いていた画面 */
  const last = useRef<Record<Tab | "home", View>>({ home: "home", search: "conditions", charms: "charms", myset: "myset", [tab]: view })
  const scrolls = useRef<Partial<Record<View, number>>>({})

  const show = useCallback((next: View) => {
    scrolls.current[current.current] = window.scrollY
    current.current = next
    last.current[TAB_OF[next]] = next
    setView(next)
  }, [])

  useEffect(() => {
    // スクロールの位置は画面ごとに覚えて戻すので、ブラウザには戻させない
    history.scrollRestoration = "manual"
    const onPop = () => show(fromHash())
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [show])
  useLayoutEffect(() => {
    window.scrollTo(0, scrolls.current[view] ?? 0)
  }, [view])

  /** 画面を開く。fromTop なら、前に見ていた位置ではなく先頭から見せる */
  const go = useCallback(
    (next: View, { fromTop = false } = {}) => {
      if (next !== current.current) {
        // ホームには # を付けない（URL をきれいに保つ）
        history.pushState(null, "", next === "home" ? location.pathname + location.search : `#${next}`)
        show(next)
      }
      if (fromTop) scrolls.current[next] = 0
    },
    [show],
  )
  /** タブを開く。もう開いているタブなら、先頭まで戻る */
  const goTab = useCallback(
    (next: Tab) => {
      if (next === TAB_OF[current.current]) window.scrollTo({ top: 0, behavior: "smooth" })
      else go(last.current[next])
    },
    [go],
  )
  return { tab, view, go, goTab }
}

/** ブラウザの「戻る」「進む」で画面が変わったら、開いている窓を閉じる。検索タブは隠すだけなので、閉じないと窓がほかの画面の上に残る */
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
