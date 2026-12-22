import { SlidersHorizontal } from "lucide-react"
import { type RefObject, useEffect, useRef, useState } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { ConditionPanel } from "./condition-panel"

type PanelProps = Omit<React.ComponentProps<typeof ConditionPanel>, "className">

/**
 * スマホの幅（lg 未満）で、上に並んだ条件欄を通り過ぎたあとも条件を直せるようにする。
 * 条件欄が画面から外れたら右下に「条件」のボタンを出し、押すと下から条件のシートを開く。
 * シートの中身は上の条件欄と同じ部品で、条件のデータも同じものを使う。シートで検索したらシートを閉じる。
 * 横に並べる幅（lg）があるときは、条件欄がいつも見えているので出さない
 */
export function ConditionSheet({ panelRef, ...props }: PanelProps & { panelRef: RefObject<HTMLElement | null> }) {
  const [open, setOpen] = useState(false)
  const visible = useOutOfView(panelRef)
  const popupRef = useRef<HTMLDivElement>(null)

  const close = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
    setOpen(false)
    f(...a)
  }

  return (
    <>
      {visible && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed right-4 bottom-4 z-40 flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-lg lg:hidden"
        >
          <SlidersHorizontal className="size-4" />
          条件
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          ref={popupRef}
          // マウスやタッチで開いたときはシート全体にフォーカスを置き、最初のボタンに枠が付いて強調されて見えないようにする（キーボードのときは最初のボタンへ）
          initialFocus={(type) => (type === "keyboard" ? true : popupRef.current)}
          className="top-auto bottom-0 left-0 flex max-h-[85svh] max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-b-none p-0 pt-3 sm:max-w-none data-open:zoom-in-100 data-open:slide-in-from-bottom data-closed:zoom-out-100 data-closed:slide-out-to-bottom lg:hidden">
          <DialogTitle className="sr-only">検索条件</DialogTitle>
          <ConditionPanel
            {...props}
            onSearch={close(props.onSearch)}
            onSearchExtra={close(props.onSearchExtra)}
            onSearchCharms={close(props.onSearchCharms)}
            className="min-h-0 flex-1 rounded-none border-0 bg-transparent backdrop-blur-none"
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

/**
 * 要素が画面から外れているか（外れたら true）。要素がまだないときは false。
 * 画面の上の端に少しだけ残っている（上から 80px 以内）ときも、外れたとみなす（結果へスクロールしたとき、条件欄の下の端がわずかに残ることがあるため）
 */
function useOutOfView(ref: RefObject<HTMLElement | null>) {
  const [out, setOut] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setOut(!e.isIntersecting), { rootMargin: "-80px 0px 0px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return out
}
