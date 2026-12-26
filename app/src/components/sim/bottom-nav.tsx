import { Search } from "lucide-react"

import { TABS, type Tab } from "@/lib/tab"
import { cn } from "@/lib/utils"
import { MarkedIcon } from "./changed-dot"
import { Bookmark } from "./save-button"
import { CharmIcon } from "./stat-icons"

const ICONS = { search: Search, charms: CharmIcon, myset: Bookmark }

/** 狭い幅で、画面の下にいつも出しておくタブ。幅（lg）があるときはヘッダーに出す。高さは --bottom-nav */
export function BottomNav({ tab, onTab, changed }: { tab: Tab; onTab: (t: Tab) => void; /** 検索に、条件が変わった印を付けるか */ changed: boolean }) {
  return (
    <nav aria-label="画面" className="fixed inset-x-0 bottom-0 z-40 flex h-(--bottom-nav) border-t bg-card motion-safe:animate-appear lg:hidden">
      {TABS.map(([key, label]) => {
        const Icon = ICONS[key]
        return (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? "page" : undefined}
            onClick={() => onTab(key)}
            className={cn("flex flex-1 flex-col items-center justify-center gap-0.5 text-sm", tab === key ? "font-semibold text-primary" : "text-muted-foreground")}
          >
            <MarkedIcon changed={changed && key === "search"} dotClassName="ring-card">
              <Icon className="size-5" />
            </MarkedIcon>
            {label}
          </button>
        )
      })}
    </nav>
  )
}
