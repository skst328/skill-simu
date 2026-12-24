/**
 * フレーム検索。範囲の中のフレームで錬金して出る護石のうち、条件に合うものを早い順に返す。
 * 条件にとって同じ働きの護石は、一番早いものだけにする。
 * 中身は仮のもので、でたらめに作った護石とフレームを返す。乱数の計算（mhxx-rand）につないだら searchFrames と watchFrames を差し替える
 */
import { amulets } from "./charms"
import { FPS } from "./frames"
import { makeCatalog, MELD_TYPES } from "./solver/charm-search"
import type { Charm, Meld } from "./solver/types"

export interface FrameAim {
  /** 錬金するフレーム */
  frame: number
  /** そこで鑑定の何番目に出るか */
  index: number
}

export interface FrameHit extends FrameAim {
  charm: Charm
}

export interface FrameQuery {
  meld: Meld
  from: number
  to: number
}

interface Options {
  /** 条件にとって同じ働きの護石なら同じになる文字列。条件に合わなければ null */
  keyOf: (charm: Charm) => string | null
  /** これだけ見つけたら、そこで止める */
  limit: number
  /** 止めると、そこまでに見つけたものを返す */
  signal: AbortSignal
  /** rate は進み具合（0〜1）、hits はそこまでに見つけたもの */
  onProgress: (rate: number, hits: FrameHit[]) => void
}

const { exactSlots } = makeCatalog(amulets)
const CHUNK = 200_000

export async function searchFrames({ meld, from, to }: FrameQuery, { keyOf, limit, signal, onProgress }: Options): Promise<FrameHit[]> {
  const hits: FrameHit[] = []
  const seen = new Set<string>()
  const make = charmMaker(meld)
  for (let start = from; start < to && hits.length < limit; start += CHUNK) {
    onProgress((start - from) / (to - from), [...hits])
    await new Promise((r) => setTimeout(r, 30))
    if (signal.aborted) break
    for (let f = start; f < Math.min(start + CHUNK, to) && hits.length < limit; f++) {
      const charm = make(f)
      const key = keyOf(charm)
      if (key === null || seen.has(key)) continue
      seen.add(key)
      hits.push({ frame: f, index: 1 + (f % 3), charm })
    }
  }
  return hits
}

function charmMaker(meld: Meld) {
  const pools = amulets.types
    .filter((t) => MELD_TYPES[meld].includes(t))
    .map((t) => {
      const of = (k: "skill1" | "skill2") => amulets.systems.flatMap(({ system, ranges }) => (ranges[t]?.[k] ? [{ system, ...ranges[t][k] }] : []))
      return { first: of("skill1"), second: of("skill2") }
    })
  return (frame: number): Charm => {
    // 同じフレームからは、いつも同じ護石を作る
    let x = Math.imul(frame + 1, 0x9e3779b1) ^ (meld === "マカフシギ" ? 0 : 0x5bd1e995)
    const random = (n: number) => {
      x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d)
      x = Math.imul(x ^ (x >>> 12), 0x297a2d39)
      x ^= x >>> 15
      return (x >>> 0) % n
    }
    const pool = pools[random(pools.length)]
    const pick = (list: typeof pool.first) => {
      const s = list[random(list.length)]
      return [s.system, s.min + random(s.max - s.min + 1)] as [string, number]
    }
    const a = pick(pool.first)
    const b = pool.second.length > 0 ? pick(pool.second) : null
    const second = b && b[0] !== a[0] && b[1] !== 0 ? b : null
    const slots = random(1 + Math.max(0, exactSlots(a, second && second[1] > 0 ? second : null)))
    return { skills: Object.fromEntries(second ? [a, second] : [a]), slots }
  }
}

/** from から range フレームのあいだで、wish 以上の護石が出るフレーム（早い順） */
export function watchFrames(wish: Charm, from: number, range: number): FrameAim[] {
  let x = 1
  for (const c of JSON.stringify([wish.skills, wish.slots])) x = Math.imul(x ^ c.charCodeAt(0), 0x01000193)
  // 護石ごとに、出やすさを変える
  const gap = 2880 * FPS * (1 + ((x >>> 4) % 60))
  const aims: FrameAim[] = []
  for (let frame = 0; frame < from + range; ) {
    x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x9e3779b1
    frame += 1 + Math.floor((((x ^ (x >>> 13)) >>> 0) / 2 ** 32) * 2 * gap)
    if (frame >= from && frame < from + range) aims.push({ frame, index: 1 + (frame % 3) })
  }
  return aims
}
