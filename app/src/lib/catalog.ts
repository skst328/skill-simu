/**
 * スキル・装飾品のデータと、画面で使う計算。
 * 防具のデータ（armor.json）は大きいので、ここでは読まない（検索用の Worker だけが読む）
 */
import decorationsJson from "../../data/decorations.json"
import skillsJson from "../../data/skills.json"
import type { Decoration, Job, Result, SkillSystem } from "./solver/types"

// JSON から推論される型は細かすぎるので、unknown を経由して定義どおりの型にする
export const decorations = decorationsJson as unknown as Decoration[]
export const skillSystems = skillsJson as unknown as SkillSystem[]
const decoByName = new Map(decorations.map((d) => [d.name, d]))

/** 選べるスキル（発動に必要なポイントがプラスのもの） */
export interface SkillOption {
  name: string
  system: string
  points: number
  description: string
}

export const skillOptions: SkillOption[] = skillSystems.flatMap((s) =>
  s.skills.filter((x) => x.points > 0).map((x) => ({ name: x.name, system: s.system, points: x.points, description: x.description })),
)
const optionByName = new Map(skillOptions.map((o) => [o.name, o]))
export const findSkill = (name: string) => optionByName.get(name)

/** 系統のスキルを、必要ポイントの低い順に（見切り+1, +2, +3） */
export function levelsOf(system: string): SkillOption[] {
  return skillOptions.filter((o) => o.system === system).sort((a, b) => a.points - b.points)
}

/** 全角・半角をそろえ、ひらがなをカタカナにする（「がーど」で「ガード性能」に当たるように） */
export function normalize(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
}
/**
 * スキルを選ぶ一覧の1行。並びは skills.json の順。
 * 名前の一部だけが変わる系統は1行にまとめ、変わる部分をレベルのボタンにする
 * （攻撃力UP【小】【中】【大】→ 攻撃力UP ［小］［中］［大］、見切り+1〜+3 → 見切り ［+1］［+2］［+3］）。
 * 名前そのものが変わる系統（耳栓 / 高級耳栓、気絶確率半減 / 気絶無効）は、スキルごとに別の行にする
 */
export interface SkillRowOption {
  /** お気に入りの保存に使う。まとめた行は系統名、スキルごとの行はスキル名 */
  key: string
  title: string
  system: string
  /** 必要ポイントの低い順 */
  levels: SkillOption[]
  /** レベルのボタンの文字（levels と同じ順）。レベルが1つなら空 */
  labels: string[]
}

function rowsOf(system: string): SkillRowOption[] {
  const levels = levelsOf(system)
  if (levels.length === 1) return [{ key: system, title: levels[0].name, system, levels, labels: [] }]
  const parts = levels.map((l) => l.name.match(/^(.*?)(【[^】]+】|\+\d+%?)(.*)$/))
  const [first] = parts
  if (first && parts.every((m) => m && m[1] === first[1] && m[3] === first[3])) {
    return [{ key: system, title: first[1] + first[3], system, levels, labels: parts.map((m) => m![2].replace(/[【】]/g, "")) }]
  }
  return levels.map((l) => ({ key: l.name, title: l.name, system, levels: [l], labels: [] }))
}

export const skillRows: SkillRowOption[] = skillSystems.flatMap((s) => rowsOf(s.system))
const rowIndex = skillRows.map((o) => ({ o, key: normalize(o.levels.map((l) => l.name).join(" ")) }))

/**
 * 片方の職でしか使わない系統。
 * 刀匠と居合は、もう片方の職にも効くスキルを含むが、剣士用の防具にしか付かないので剣士に入れる。
 * 次のものは両方の職で使うので、ここには入れない。
 * - 装填数: ガンランスと盾斧にも効く
 * - 刃鱗: 弓にも効く
 * - 砲術: 徹甲榴弾にも効く
 * - 研磨術・研ぎ師: ガンナーも砥石を使え、剛刃研磨で射撃の威力が上がる
 * - 二つ名の魂など、両方の職に効くスキルを含む複合スキル
 */
const JOB_ONLY: Record<Job, string[]> = {
  blade: ["匠", "斬れ味", "剣術", "鈍器", "抜刀会心", "抜刀減気", "納刀研磨", "斬術", "刀匠", "居合"],
  gun: [
    ...["装填速度", "反動", "精密射撃", "通常弾強化", "貫通弾強化", "散弾強化", "重撃弾強化"],
    ...["通常弾追加", "貫通弾追加", "散弾追加", "榴弾追加", "拡散弾追加"],
    ...["毒瓶追加", "麻痺瓶追加", "睡眠瓶追加", "強撃瓶追加", "属強瓶追加", "接撃瓶追加", "減気瓶追加", "爆破瓶追加"],
    ...["速射", "射法", "変則射撃", "弾薬節約", "射手"],
  ],
}
/** ほかのスキルを発動させるためのもので、それ自体を目当てにしない系統（スキル加点+2、護石系統倍加） */
const HELPERS = ["秘術", "護石強化"]

/** 追加スキル検索の候補。職で使えるスキルだけを、系統ごとに必要ポイントの低い順で返す */
export function extraCandidates(job: Job) {
  const hidden = new Set([...HELPERS, ...JOB_ONLY[job === "blade" ? "gun" : "blade"]])
  return skillSystems
    .filter((s) => !hidden.has(s.system))
    .map((s) => ({ system: s.system, levels: levelsOf(s.system).map((l) => ({ name: l.name, points: l.points })) }))
    .filter((c) => c.levels.length > 0)
}

/** 選んだスキルが入っている行 */
export const rowOfSkill = (name: string) => skillRows.find((r) => r.levels.some((l) => l.name === name))

/** 行の中のどのスキル名でも探せる（「見切り+2」でも見切りの行）。カタカナの名前はひらがなでも当たる（漢字は読みのデータがないので当たらない） */
export function searchRows(query: string): SkillRowOption[] {
  const q = normalize(query.trim())
  if (!q) return skillRows
  return rowIndex.filter((x) => x.key.includes(q)).map((x) => x.o)
}

const systemKey = new Map(skillSystems.map((s) => [s.system, normalize([s.system, ...levelsOf(s.system).map((l) => l.name)].join(" "))]))

/** 系統の一覧を絞り込む。系統名のほか、系統の中のスキル名でも当たる（「見切り」で達人） */
export function searchSystems(systems: string[], query: string): string[] {
  const q = normalize(query.trim())
  return q ? systems.filter((s) => systemKey.get(s)?.includes(q)) : systems
}

/**
 * 結果の行の、系統ごとの合計ポイント。
 * 胴系統倍加（胴の防具と胴の装飾品が倍）、ネセト一式（スキル加点+2・護石系統倍加）もゲームのルールどおりに足す
 */
export function pointTotals(r: Result): Record<string, number> {
  const t: Record<string, number> = {}
  const add = (sk: Record<string, number>, mult: number) => {
    for (const [k, v] of Object.entries(sk)) t[k] = (t[k] ?? 0) + v * mult
  }
  for (const a of r.armors) add(a.skills, a.part === "body" ? r.bodyMult : 1)
  const charmMult = r.neset ? 2 : 1
  for (const d of r.decos) {
    const deco = decoByName.get(d.name)
    if (!deco) continue
    add(deco.skills, d.count * (d.place === "body" ? r.bodyMult : d.place === "charm" ? charmMult : 1))
  }
  add(r.charm.skills, charmMult)
  // スキル加点+2: ポイントが入っている系統すべてに +2
  if (r.neset) for (const k of Object.keys(t)) t[k] += 2
  return t
}

export interface ActiveSkill {
  name: string
  system: string
  points: number
  negative: boolean
}

/** 合計ポイントから、発動するスキル（プラスもマイナスも）を求める */
export function activeSkills(totals: Record<string, number>): ActiveSkill[] {
  const out: ActiveSkill[] = []
  for (const s of skillSystems) {
    const p = totals[s.system] ?? 0
    if (p === 0) continue
    // プラスは条件を満たす中で一番高いもの、マイナスは一番低いもの
    const hit = s.skills
      .filter((x) => (x.points > 0 ? p >= x.points : x.points < 0 && p <= x.points))
      .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))[0]
    if (hit) out.push({ name: hit.name, system: s.system, points: hit.points, negative: hit.points < 0 })
  }
  return out
}
