import { useRef } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 読み上げ用の名前（画面には出さない） */
  title: string
  className?: string
  children: React.ReactNode
}

/** 画面の下から開くシート */
export function BottomSheet({ open, onOpenChange, title, className, children }: Props) {
  const popupRef = useRef<HTMLDivElement>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={popupRef}
        // マウスやタッチで開いたときはシート全体にフォーカスを置き、最初のボタンに枠が付いて強調されて見えないようにする（キーボードのときは最初のボタンへ）
        initialFocus={(type) => (type === "keyboard" ? true : popupRef.current)}
        className={cn(
          "top-auto bottom-0 left-0 flex max-h-[85svh] max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-b-none p-0 pt-3 sm:max-w-none data-open:zoom-in-100 data-open:slide-in-from-bottom data-closed:zoom-out-100 data-closed:slide-out-to-bottom",
          className,
        )}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}
