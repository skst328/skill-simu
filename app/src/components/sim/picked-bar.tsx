import { ChevronUp } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { charmsOf } from "@/lib/picked-charms"
import { useCloseOnBack } from "@/lib/tab"
import { cn } from "@/lib/utils"
import { BottomSheet } from "./bottom-sheet"
import { PickedCharms, type PickedProps, SearchButton } from "./picked-charms"

/** 数が増えるたびに要素を弾ませる。動きを減らす設定なら何もしない */
function useBounce(count: number) {
  const ref = useRef<HTMLButtonElement>(null)
  const last = useRef(count)
  useEffect(() => {
    const grew = count > last.current
    last.current = count
    if (!grew || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    ref.current?.animate(
      [
        { transform: "none" },
        { transform: "translateY(-7px) scale(1.04)", borderColor: "var(--primary)", backgroundColor: "var(--accent)", offset: 0.35 },
        { transform: "translateY(2px) scale(0.98)", offset: 0.7 },
        { transform: "none" },
      ],
      { duration: 380, easing: "ease-out" },
    )
  }, [count])
  return ref
}

/**
 * 装備検索する護石の欄を一覧の横に並べる幅（xl）がないときに、結果の下に出す帯。護石は、下から開くシートで選び直せる。
 * 下のタブと重なって場所をとる幅（lg 未満）では、護石を選ぶまで出さない
 */
export function PickedBar(props: PickedProps) {
  const [open, setOpen] = useState(false)
  useCloseOnBack(() => setOpen(false))
  const count = charmsOf(props.picks).length
  const button = useBounce(count)
  const search = () => {
    setOpen(false)
    props.onSearch()
  }
  return (
    <div
      className={cn(
        "z-30 flex items-center gap-1.5 bg-card px-3 py-2.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-(--bottom-nav) border-t lg:mt-auto xl:hidden",
        count === 0 && "max-lg:hidden",
      )}
    >
      <Button ref={button} variant="outline" size="lg" className="flex-1 px-2" onClick={() => setOpen(true)}>
        {count === 0 ? "護石を選択" : `護石 ${count} 個`}
        <ChevronUp />
      </Button>
      <SearchButton picks={props.picks} running={props.running} onSearch={search} />
      <BottomSheet open={open} onOpenChange={setOpen} title="装備検索する護石" className="xl:hidden">
        <PickedCharms {...props} onSearch={search} />
      </BottomSheet>
    </div>
  )
}
