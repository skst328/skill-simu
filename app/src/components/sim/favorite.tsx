import { Star } from "lucide-react"

import type { Favorites } from "@/lib/favorites"
import { cn } from "@/lib/utils"
import { NoItems } from "./search-dialog"

/** 一覧を「すべて」と「お気に入り」で切り替えるタブ */
export function FavoriteTabs({ favorites: { list, tab, setTab } }: { favorites: Favorites }) {
  return (
    <div role="tablist" className="flex gap-1">
      {(
        [
          ["all", "すべて"],
          ["favorites", `お気に入り ${list.length}`],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={tab === key}
          onClick={() => setTab(key)}
          className={cn(
            "h-8 rounded-md border px-3 text-sm tabular-nums hover:bg-accent",
            tab === key && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
          )}
        >
          {key === "favorites" && <Star className="mr-1 inline size-3.5 -translate-y-px" fill="currentColor" />}
          {label}
        </button>
      ))}
    </div>
  )
}

/** 行の右端の星。押すとお気に入りに入れる・外す */
export function FavoriteStar({ favorites, item }: { favorites: Favorites; item: string }) {
  const on = favorites.list.includes(item)
  const label = on ? "お気に入りから削除" : "お気に入りに登録"
  return (
    <button
      type="button"
      onClick={() => favorites.toggle(item)}
      className={cn("grid size-7 shrink-0 place-items-center rounded-md hover:bg-accent", on ? "text-primary" : "text-muted-foreground/60")}
      aria-label={label}
      aria-pressed={on}
      title={label}
    >
      <Star className="size-4" fill={on ? "currentColor" : "none"} />
    </button>
  )
}

/** 一覧が空のときの文。お気に入りを1つも登録していなければ、登録のしかたを出す */
export function NoFavoriteItems({ favorites: { tab, list } }: { favorites: Favorites }) {
  return <NoItems>{tab === "favorites" && list.length === 0 ? "☆ を押すと、お気に入りに登録できます" : "見つかりません"}</NoItems>
}
