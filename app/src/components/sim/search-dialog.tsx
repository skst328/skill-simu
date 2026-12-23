import { Search } from "lucide-react"
import { useRef, useState } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  placeholder: string
  /** 入力欄で Enter を押したとき */
  onEnter?: (query: string) => void
  /** 入力欄の下に置くもの（タブなど） */
  header?: React.ReactNode
  /** 変わると、一覧を先頭から見せ直す */
  listKey?: string
  /** 一覧。絞り込みの文字を受け取る */
  children: (query: string) => React.ReactNode
  footer?: React.ReactNode
}

/** 上の入力欄で絞り込みながら、一覧から選ぶポップアップ */
export function SearchDialog({ open, onOpenChange, title, placeholder, onEnter, header, listKey, children, footer }: Props) {
  const [query, setQuery] = useState("")
  const popupRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // 開くたびに絞り込みを空に戻す
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setQuery("")
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={popupRef}
        // マウスのある端末では、すぐ打てるよう入力欄にフォーカスを置く。タッチの端末では、いきなりキーボードが開かないように置かない
        initialFocus={() => (matchMedia("(pointer: fine)").matches ? inputRef.current : popupRef.current)}
        className="flex h-[min(44rem,calc(100svh-2rem))] flex-col gap-0 p-0 sm:max-w-xl"
      >
        <div className="space-y-3 border-b p-4">
          <DialogTitle>{title}</DialogTitle>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={inputRef}
              placeholder={placeholder}
              className="pl-8"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                // 日本語入力の変換を決める Enter では選ばない
                if (e.key !== "Enter" || e.nativeEvent.isComposing || !onEnter) return
                e.preventDefault()
                onEnter(query)
              }}
            />
          </div>
          {header}
        </div>
        <div key={listKey} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {children(query)}
        </div>
        {footer}
      </DialogContent>
    </Dialog>
  )
}

/** 一覧が空のときの文 */
export function NoItems({ children }: { children: React.ReactNode }) {
  return <p className="px-2 py-6 text-center text-sm text-muted-foreground">{children}</p>
}
