import { ChevronUp, SlidersHorizontal } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { charmsOf } from "@/lib/picked-charms"
import { BottomSheet } from "./bottom-sheet"
import { PickedCharms, type PickedProps, SearchButton } from "./picked-charms"

/** 装備検索する護石の欄を一覧の横に並べる幅（xl）がないときに、結果の下に出す帯。護石は、下から開くシートで選ぶ */
export function PickedBar({ onOpenConditions, ...props }: PickedProps & { onOpenConditions: () => void }) {
  const [open, setOpen] = useState(false)
  const count = charmsOf(props.picks).length
  const search = () => {
    setOpen(false)
    props.onSearch()
  }
  return (
    <div data-picked-bar className="sticky bottom-0 z-30 mt-auto -mx-3 flex items-center gap-1.5 border-t bg-card px-3 py-2.5 sm:mx-0 sm:rounded-2xl sm:border xl:hidden">
      <Button variant="outline" size="lg" className="lg:hidden" onClick={onOpenConditions}>
        <SlidersHorizontal />
        条件
      </Button>
      <Button variant="outline" size="lg" className="flex-1 px-2" onClick={() => setOpen(true)}>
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
