import { Check, Plus, Trash2 } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { formOf, toCharm } from "@/lib/charms"
import type { Charm } from "@/lib/solver/types"
import { type Goal, newGoal, type Wish, wishKey } from "@/lib/wishes"
import { CharmForm } from "./charm-page"
import { ConditionLines } from "./searched-conditions"
import { LabelInput } from "./wish-button"

interface Props {
  /** 編集する護石。なければ新しく追加する */
  wish?: Wish
  wishes: Wish[]
  onSubmit: (c: Charm, goals: Goal[]) => void
}

/** 欲しい護石と、組みたいスキルのラベルの入力欄 */
export function WishForm({ wish, wishes, onSubmit }: Props) {
  const [goals, setGoals] = useState<Goal[]>(() => (wish?.goals.length ? wish.goals : [newGoal()]))
  // 保存してから窓が閉じ終わるまでのあいだに、いま保存した護石と重複していることにしない
  const [others] = useState(() => wishes.filter((w) => w !== wish))
  const submit = (c: Charm) =>
    onSubmit(
      c,
      // 何も書いていない欄は残さない
      goals.map((g) => ({ ...g, label: g.label.trim() })).filter((g) => g.label || g.query),
    )
  return (
    <CharmForm
      initial={wish && formOf(wish)}
      isDuplicate={(c) => others.some((w) => wishKey(w) === wishKey(c))}
      onSubmitDraft={(c) => submit(toCharm(c))}
      submitLabel={
        <>
          {wish ? <Check /> : <Plus />}
          {wish ? "保存" : "追加"}
        </>
      }
    >
      <div className="space-y-1.5">
        <span className="text-xs text-muted-foreground">組みたいスキル</span>
        <ul className="space-y-2">
          {goals.map((g) => (
            <li key={g.id} className="space-y-3 rounded-lg border bg-muted-foreground/5 p-3">
              <div className="flex items-center gap-4">
                <LabelInput value={g.label} onChange={(label) => setGoals(goals.map((x) => (x === g ? { ...g, label } : x)))} />
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="text-muted-foreground"
                  onClick={() => setGoals(goals.filter((x) => x !== g))}
                  aria-label="組みたいスキルを削除"
                  title="組みたいスキルを削除"
                >
                  <Trash2 />
                </Button>
              </div>
              {g.query && <ConditionLines query={g.query} />}
            </li>
          ))}
        </ul>
        <Button variant="outline" size="sm" onClick={() => setGoals([...goals, newGoal()])}>
          <Plus />
          組みたいスキルを追加
        </Button>
      </div>
    </CharmForm>
  )
}
