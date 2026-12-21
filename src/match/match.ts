import { RULES as R, STOCK, duration, thresholds, type Item } from '../config/rules'
import { type Game, type Intent, score } from '../core/game'
import { type Gun } from '../config/tuning'
import { type Grenade } from '../config/utility'
const grenade = (k: Item): k is Grenade => k === 'frag' || k === 'flash' || k === 'smoke'
import { type Difficulty } from '../config/bots'
export type Phase = 'idle' | 'buy' | 'combat' | 'settle' | 'report'
export type Result = '全歼对手' | '行动超时' | '阵亡'
export const clock = (t: number) => {
  const s = Math.max(0, Math.ceil(t))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
export class Match {
  phase: Phase = 'idle'
  money = R.start
  wins = 0
  losses = 0
  remaining = 0
  round = 0
  total = score()
  paidKills = 0
  reason: Result = '全歼对手'
  history: boolean[] = []
  onChange = (_p: Phase) => {}
  get won() {
    return this.reason === '全歼对手'
  }
  get over() {
    return this.wins >= R.goal || this.losses >= R.goal
  }
  constructor(public game: Game) {}
  setPhase(next: Phase, duration = 0) {
    this.phase = next
    this.remaining = duration
    this.onChange(next)
  }
  start(level: Difficulty, count: number) {
    this.wins = this.losses = this.round = 0
    this.money = R.start
    this.total = score()
    this.history = []
    this.game.difficulty = level
    this.game.count = count
    this.prepare()
  }
  prepare() {
    const g = this.game,
      p = g.player,
      keep = this.round > 0 && p.alive,
      owned = keep ? [...p.owned] : (['pistol', 'knife'] as Gun[]),
      armor = keep && p.armor,
      helmet = keep && p.helmet
    const kept = keep ? [...g.utility.inventory] : []
    this.round++
    this.paidKills = 0
    g.duel(g.difficulty, g.count, this.round)
    for (const type of kept) g.utility.inventory.add(type)
    if (kept.length) g.utility.selected = kept[0]
    p.arm(owned)
    p.armor = armor
    p.helmet = helmet
    p.gun = owned.find((k) => k !== 'knife' && k !== 'pistol') ?? 'pistol'
    this.setPhase('buy', R.buy)
  }
  has(k: Item) {
    const p = this.game.player
    return grenade(k)
      ? this.game.utility.inventory.has(k)
      : k === 'armor' || k === 'helmet'
        ? p[k]
        : p.owned.includes(k)
  }
  buy(k: Item) {
    if (this.phase !== 'buy' || this.has(k) || this.money < STOCK[k].cost) return false
    const p = this.game.player
    if (grenade(k)) {
      this.game.utility.inventory.add(k)
      this.game.utility.selected = k
    } else if (k === 'armor' || k === 'helmet') p[k] = true
    else {
      p.owned = ['pistol', k, 'knife']
      p.refill(k)
      p.switchTo(k)
      p.equip = 0
    }
    this.money -= STOCK[k].cost
    return true
  }
  credit(n: number) {
    this.money = Math.min(R.cap, this.money + n)
  }
  registerKills() {
    const earned = this.game.stats.kills - this.paidKills
    if (earned > 0) {
      this.credit(earned * R.frag)
      this.paidKills += earned
    }
  }
  finish(result: Result) {
    if (this.phase !== 'combat') return
    this.registerKills()
    this.reason = result
    this.history.push(this.won)
    if (this.won) this.wins++
    else this.losses++
    this.credit(this.won ? R.win : R.loss)
    for (const k of Object.keys(this.total) as (keyof typeof this.total)[]) this.total[k] += this.game.stats[k]
    this.setPhase('settle', R.intermission)
  }
  next() {
    if (this.phase !== 'settle') return
    if (this.over) this.setPhase('report')
    else this.prepare()
  }
  get report() {
    const t = this.total,
      accuracy = t.hits / (t.shots || 1),
      heads = t.heads / (t.hits || 1)
    const points =
      (40 * this.wins) / R.goal +
      (35 * t.kills) / (this.round * this.game.count || 1) +
      15 * Math.min(1, accuracy * 2) +
      10 * Math.min(1, heads * 3)
    return {
      accuracy: Math.round(accuracy * 100),
      heads: Math.round(heads * 100),
      grade: thresholds.find(([n]) => points >= n)?.[1] ?? 'D',
    }
  }
  step(dt: number, input: Intent, frameLook = false) {
    const g = this.game
    if (this.phase === 'idle' || this.phase === 'report') return
    this.remaining = Math.max(0, this.remaining - dt)
    if (this.remaining < 1e-6) this.remaining = 0
    if (this.phase === 'buy') {
      // No simulation or buffered touches while either side is frozen.
      input.actions.length = 0
      input.dx = input.dy = 0
      if (this.remaining === 0) this.setPhase('combat', duration(g.count))
      return
    }
    if (this.phase === 'settle') {
      if (!this.remaining) this.next()
      return
    }
    if (this.remaining === 0 && g.player.alive && g.targets.some((b) => b.alive)) {
      this.finish('行动超时')
      return
    }
    g.step(dt, input, frameLook)
    this.registerKills()
    if (g.finished) this.finish(g.player.alive ? '全歼对手' : '阵亡')
  }
}
