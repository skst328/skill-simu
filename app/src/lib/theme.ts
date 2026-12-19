import { useEffect, useState } from "react"

export type ThemeMode = "system" | "light" | "dark"

const STORAGE_KEY = "skill-simu:theme"

// 標準はシステムの設定に合わせる
const DEFAULT_MODE: ThemeMode = "system"

function readMode(): ThemeMode {
  const v = localStorage.getItem(STORAGE_KEY)
  return v === "system" || v === "light" || v === "dark" ? v : DEFAULT_MODE
}

function apply(mode: ThemeMode) {
  const dark =
    mode === "dark" ||
    (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
  document.documentElement.classList.toggle("dark", dark)
}

/** 表示モード（システム・ライト・ダーク）。選んだモードは localStorage に保存する */
export function useThemeMode() {
  const [mode, setMode] = useState<ThemeMode>(readMode)

  useEffect(() => {
    apply(mode)
    if (mode === DEFAULT_MODE) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, mode)
    if (mode !== "system") return
    // システムの設定が変わったら追従する
    const mq = matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => apply("system")
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [mode])

  return [mode, setMode] as const
}
