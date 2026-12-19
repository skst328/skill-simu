/** スロットの表示。あるスロットは ◯、ない枠は短い横線で、いつも3枠ぶん出す */
export function Slots({ n }: { n: number }) {
  return (
    <span className="flex shrink-0 gap-1" aria-label={`スロット${n}`} title={`スロット${n}`}>
      {[0, 1, 2].map((i) =>
        i < n ? (
          <span key={i} className="size-2.5 rounded-full border-[1.5px] border-foreground/60" />
        ) : (
          <span key={i} className="grid size-2.5 place-items-center">
            <span className="h-[1.5px] w-2 rounded-full bg-muted-foreground/50" />
          </span>
        ),
      )}
    </span>
  )
}
