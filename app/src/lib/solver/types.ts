export type Job = "blade" | "gun"

/** 護石の出る錬金（マカフシギ錬金・天運の錬金） */
export const MELDS = ["マカフシギ", "天運"] as const
export type Meld = (typeof MELDS)[number]
export type Gender = "male" | "female"
export type Part = "head" | "body" | "arm" | "waist" | "leg"
export const PARTS: readonly Part[] = ["head", "body", "arm", "waist", "leg"]

export type Element = "fire" | "water" | "thunder" | "ice" | "dragon"
export const ELEMENTS: readonly Element[] = ["fire", "water", "thunder", "ice", "dragon"]

/** data/armor.json の1件 */
export interface Armor {
  name: string
  part: Part
  type: Job
  gender: "both" | Gender
  rare: number
  series_id: string
  defense: { min: number; max: number }
  resist: Record<Element, number>
  slots: number
  skills: Record<string, number>
  torso_up: boolean
}

/** data/decorations.json の1件 */
export interface Decoration {
  name: string
  slots: number
  skills: Record<string, number>
}

/** data/skills.json の1件 */
export interface SkillSystem {
  system: string
  skills: { name: string; points: number; description: string }[]
}

export interface Charm {
  skills: Record<string, number>
  slots: number
}

export interface Query {
  job: Job
  gender: Gender
  weaponSlots: number
  charm: Charm
  /** 系統名 → 必要ポイント */
  targets: Record<string, number>
  /** 結果の上限（防御力の高い順） */
  limit?: number
  /** 防御力（最終強化）の下限 */
  minDefense?: number
  /** 耐性の合計の下限。指定のない属性は問わない */
  minResist?: Partial<Record<Element, number>>
  /** 条件を満たす組み合わせがあるかだけを調べる（1つ見つかったら止める） */
  exists?: boolean
}

/** 登録した護石をまとめて検索するときの条件。護石ごとに Query を作って検索し、結果を防御力の順にまとめる */
export type MultiQuery = Omit<Query, "charm"> & { charms: Charm[] }

/**
 * 装飾品の置き場所。
 * normal = 倍率のかからないスロット（武器・頭・腕・腰・脚、倍加のない胴と護石）
 * body = 胴系統倍加で倍になる胴のスロット
 * charm = 護石系統倍加（ネセト一式）で倍になる護石のスロット
 */
export type DecoPlace = "normal" | "body" | "charm"

export interface DecoUse {
  name: string
  count: number
  place: DecoPlace
}

export interface Result {
  /** PARTS の順 */
  armors: Armor[]
  decos: DecoUse[]
  defense: number
  resist: Record<Element, number>
  /** 胴のポイントにかかる倍率（胴系統倍加の数 + 1） */
  bodyMult: number
  /** ネセト一式（スキル加点+2・護石系統倍加）で組んだ結果 */
  neset: boolean
  usedSlots: number
  totalSlots: number
  /**
   * 部位ごとの「ほかの候補」（PARTS の順）。
   * 目標の系統のポイントを持たない防具（スロットだけの防具・胴系統倍加）は、同じ部位・同じスロット数なら働きが同じなので、
   * 防御力が一番高いものを armors に入れ、残りをここに入れて1行にまとめる
   */
  alternatives: Armor[][]
  /** この組み合わせで使う護石 */
  charm: Charm
  /** この組み合わせで届かせた系統と必要ポイント。複合スキルで条件を満たしたときは、検索の条件と違う。古いマイセットにはない */
  targets?: Record<string, number>
}

/** 護石1つと、それで組める装備（防御力の高い順） */
export interface CharmSets {
  charm: Charm
  results: Result[]
}

export interface SolveStats {
  /** 防具の組み合わせ（同じ働きの防具はまとめた単位）を調べた数 */
  armorNodes: number
  /** 装飾品で埋められるかを実際に計算した回数（覚えておいた答えを使った分は除く） */
  decoSolves: number
  decoCacheHits: number
  /** 条件を満たした防具の組み合わせ（まとめた単位）の数 */
  feasibleCombos: number
  /** 見つかった結果の件数。truncated のときは上限で打ち切ったので、実際はこれより多い */
  totalRows: number
  /** 上限（limit）に達して、防御力の低い組み合わせを捨てたか */
  truncated: boolean
  ms: number
}
