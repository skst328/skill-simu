import { SlidersHorizontal } from "lucide-react"
import { type RefObject, useEffect, useState } from "react"

import { BottomSheet } from "./bottom-sheet"
import { ChangedDot } from "./changed-dot"
import { ConditionPanel } from "./condition-panel"

type PanelProps = Omit<React.ComponentProps<typeof ConditionPanel>, "className">
interface Props extends PanelProps {
  panelRef: RefObject<HTMLElement | null>
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * スマホの幅（lg 未満）で、上に並んだ条件欄を通り過ぎたあとも条件を直せるようにする。
 * 条件欄が画面から外れたら右下に「条件」のボタンを出し、押すと下から条件のシートを開く。
 * シートの中身は上の条件欄と同じ部品で、条件のデータも同じものを使う。シートで検索したらシートを閉じる。
 * 結果の下に護石の帯（picked-bar.tsx）が出ているときは、帯の中に「条件」があるので、このボタンは隠す。
 * 横に並べる幅（lg）があるときは、条件欄がいつも見えているので出さない
 */
export function ConditionSheet({ panelRef, open, onOpenChange, ...props }: Props) {
  const visible = useOutOfView(panelRef)

  const close = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
    onOpenChange(false)
    f(...a)
  }

  return (
    <>
      {visible && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="fixed right-4 bottom-4 z-40 flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-lg lg:hidden [:root:has([data-picked-bar])_&]:hidden"
        >
          <SlidersHorizontal className="size-4" />
          条件
          {props.changed && <ChangedDot />}
        </button>
      )}
      <BottomSheet open={open} onOpenChange={onOpenChange} title="検索条件" className="lg:hidden">
        <ConditionPanel
          {...props}
          onSearch={close(props.onSearch)}
          onSearchCharms={close(props.onSearchCharms)}
          className="min-h-0 flex-1 rounded-none border-0 bg-transparent backdrop-blur-none"
        />
      </BottomSheet>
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
