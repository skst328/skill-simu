/** 検索タブの条件欄を開いているか。畳むと結果の表を広く使える。localStorage に覚えておく */
import { useEffect, useState } from "react"

const KEY = "skill-simu:panel-open"

export function usePanelOpen() {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== "false")
  useEffect(() => localStorage.setItem(KEY, String(open)), [open])
  return [open, setOpen] as const
}
