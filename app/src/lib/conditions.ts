import { findSkill } from "./catalog"
import type { Element, Gender, Job } from "./solver/types"

/** 画面の検索条件 */
export interface Conditions {
  job: Job
  gender: Gender
  weaponSlots: number
  minDefense: number
  /** 空文字 = 指定なし */
  minResist: Record<Element, string>
  limit: number
  /** 系統 → 選んだスキル名（同じ系統からは1つだけ） */
  skills: Record<string, string>
}

export const initialConditions: Conditions = {
  job: "blade",
  gender: "male",
  weaponSlots: 0,
  minDefense: 0,
  minResist: { fire: "", water: "", thunder: "", ice: "", dragon: "" },
  limit: 200,
  skills: {},
}

const PROFILE_KEY = "skill-simu:profile"

/** 前回の職と性別を戻した初期条件。ほかの条件は毎回まっさらから始める */
export function loadConditions(): Conditions {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}")
    return {
      ...initialConditions,
      job: p.job === "gun" ? "gun" : "blade",
      gender: p.gender === "female" ? "female" : "male",
    }
  } catch {
    return initialConditions
  }
}

/** 職と性別だけを覚えておく */
export function saveProfile(c: Pick<Conditions, "job" | "gender">) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ job: c.job, gender: c.gender }))
}

/** スキルを条件に入れる（同じ系統のスキルが入っていれば入れ替える）。同じスキルが入っていれば外す */
export function toggleSkill(c: Conditions, name: string): Conditions {
  const o = findSkill(name)
  if (!o) return c
  const skills = { ...c.skills }
  if (skills[o.system] === name) delete skills[o.system]
  else skills[o.system] = name
  return { ...c, skills }
}
