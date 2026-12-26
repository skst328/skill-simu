import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { charmLabel } from "@/lib/solver/solve"
import type { Charm } from "@/lib/solver/types"
import { useCloseOnBack } from "@/lib/tab"
import type { Goal, WishMarks } from "@/lib/wishes"
import { ConfirmDialog } from "./confirm-dialog"
import { SaveButton } from "./save-button"
import { ConditionLines } from "./searched-conditions"

interface Props {
  /** 入力の済んでいない護石なら undefined */
  charm: Charm | undefined
  wishes: WishMarks
  className?: string
}

/** 護石と組みたいスキルをウィッシュリストに入れるボタン。入れるときはラベルを付ける窓、外すときは確認の窓を出す */
export function WishButton({ charm, wishes, className }: Props) {
  const { goal, shared } = charm ? wishes.mark(charm) : { goal: undefined, shared: false }
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(false)
  /** 確認の窓に出す組みたいスキル。外したあとも、窓が閉じ終わるまで残す */
  const [target, setTarget] = useState<{ goal: Goal; last: boolean }>()
  useCloseOnBack(() => {
    setAdding(false)
    setRemoving(false)
  })
  return (
    <>
      <SaveButton
        to="wishes"
        saved={!!goal}
        shared={shared}
        disabled={!charm}
        onClick={() => {
          if (!goal) return setAdding(true)
          setTarget({ goal, last: !shared })
          setRemoving(true)
        }}
        className={className}
      />
      {charm && (
        <>
          <AddDialog open={adding} onOpenChange={setAdding} charm={charm} wishes={wishes} />
          {target && <RemoveGoalDialog open={removing} onOpenChange={setRemoving} charm={charm} {...target} onConfirm={() => wishes.remove(charm, target.goal)} />}
        </>
      )}
    </>
  )
}

interface AddProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  charm: Charm
  wishes: WishMarks
}

function AddDialog({ open, onOpenChange, charm, wishes }: AddProps) {
  const popup = useRef<HTMLDivElement>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={popup}
        // タッチの端末では、いきなりキーボードが開かないように、入力欄にフォーカスを置かない
        initialFocus={() => (matchMedia("(pointer: fine)").matches ? popup.current!.querySelector("input") : popup.current)}
      >
        <AddForm
          charm={charm}
          wishes={wishes}
          onSubmit={(label) => {
            onOpenChange(false)
            wishes.add(charm, label)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function AddForm({ charm, wishes, onSubmit }: Pick<AddProps, "charm" | "wishes"> & { onSubmit: (label: string) => void }) {
  const [label, setLabel] = useState("")
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(label.trim())
      }}
    >
      <DialogHeader>
        <DialogTitle>ウィッシュリストに追加</DialogTitle>
      </DialogHeader>
      <div className="font-semibold">{charmLabel(charm)} 以上</div>
      <div className="space-y-3 rounded-lg border bg-muted-foreground/5 p-3">
        <LabelInput value={label} onChange={setLabel} />
        {wishes.query && <ConditionLines query={wishes.query} />}
      </div>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>キャンセル</DialogClose>
        <Button type="submit">追加</Button>
      </DialogFooter>
    </form>
  )
}

/** 組みたいスキルのラベルの入力欄 */
export function LabelInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Input value={value} maxLength={30} placeholder="ラベル" aria-label="組みたいスキルのラベル" onChange={(e) => onChange(e.target.value)} />
}

interface RemoveProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  charm: Charm
  goal: Goal
  /** 最後の1つで、護石ごと外れるか */
  last?: boolean
  onConfirm: () => void
}

/** 護石から組みたいスキルを1つ外すときの確認 */
export function RemoveGoalDialog({ charm, goal, last, ...props }: RemoveProps) {
  return (
    <ConfirmDialog title={last ? "ウィッシュリストから削除" : "組みたいスキルの削除"} {...props}>
      <div className="font-semibold">{charmLabel(charm)} 以上</div>
      <div className="space-y-2 rounded-lg border bg-muted-foreground/5 p-3">
        {goal.label && <div className="font-semibold wrap-anywhere">{goal.label}</div>}
        {goal.query && <ConditionLines query={goal.query} />}
      </div>
    </ConfirmDialog>
  )
}
