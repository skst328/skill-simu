import type { Result } from "./solver/types"

/** 武器のスロット数。結果は合計しか持たないので、防具と護石の分を引いて求める */
export function weaponSlotsOf(r: Result): number {
  return r.totalSlots - r.charm.slots - r.armors.reduce((s, a) => s + a.slots, 0)
}
