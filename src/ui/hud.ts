import { GUNS, PERF, RAD, specs, type Settings } from '../config/tuning'
import { arena } from '../config/arenas'
import { GEAR, FEEDBACK } from '../config/utility'
import { type Game, type Shot } from '../core/game'
import { icon } from './icons'
import { apply } from '../input/pointer'
import { Radar } from './radar'
import { clock, type Match } from '../match/match'
export const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!
export function text(el: HTMLElement, v: string | number) {
  if (el.textContent !== String(v)) el.textContent = String(v)
}
const buttons = [
  ['fireL', '开火'],
  ['fireR', '开火'],
  ['aim', '开镜'],
  ['reload', '换弹'],
  ['jump', '跳跃'],
  ['crouch', '蹲下'],
  ['pause', '暂停'],
  ['scores', '战绩'],
  ['shop', '购买'],
  ['throw', '投掷'],
  ['cycle', '切换'],
]
export class Hud {
  root = $('#hud')
  fx = $('#fx')
  cross = $('#cross')
  scope = $('#scope')
  readout = $('#readout')
  marker = $('#marker')
  radar: Radar
  tag: HTMLElement
  hp: HTMLElement
  clip: HTMLElement
  reserve: HTMLElement
  name: HTMLElement
  stats: HTMLElement
  debug: HTMLElement
  zone: HTMLElement
  aim: HTMLElement
  duck: HTMLElement
  slots: HTMLElement[]
  lastHit = -99
  toastTimer = 0
  key = ''
  lastSpread = -1
  constructor(public s: Settings) {
    this.root.innerHTML = `<canvas id="radar"></canvas><div class="zone">${icon('pin')}<span id="zone"></span></div>
      <div class="tally"><em>训练场</em><span id="stats"></span></div><small id="fps"></small>
      <div class="status">${icon('plus')}<b id="hp">100</b><span class="divider"></span><span id="condition">HP</span></div>
      <div class="ammo"><b id="clip"></b><span id="reserve"></span><small id="gunname"></small></div>
      <div class="belt">${GUNS.map((g, i) => `<button data-act="${g}" class="slot"><small>0${i + 1}</small>${icon(g)}<span>${specs[g].label}</span></button>`).join('')}</div>
      ${buttons.map(([act, label]) => `<button data-act="${act}" aria-label="${label}" class="act ${act}">${icon(act.startsWith('fire') ? 'fire' : act)}<small>${label}</small></button>`).join('')}`
    this.tag = $('.tally em')
    this.radar = new Radar($<HTMLCanvasElement>('#radar'))
    this.slots = [...this.root.querySelectorAll<HTMLElement>('.slot')]
    this.hp = $('#hp')
    this.clip = $('#clip')
    this.reserve = $('#reserve')
    this.name = $('#gunname')
    this.stats = $('#stats')
    this.debug = $('#fps')
    this.zone = $('#zone')
    this.duck = $('.crouch')
    this.aim = $('.aim')
    this.layout()
  }
  layout() {
    this.root.querySelectorAll<HTMLElement>('.act').forEach((el) => apply(el, this.s))
  }
  show(show: boolean) {
    this.root.hidden = this.fx.hidden = !show
  }
  toast(msg: string) {
    const t = $('#toast')
    text(t, msg)
    t.hidden = false
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => (t.hidden = true), 1800)
  }
  shot(game: Game, s: Shot) {
    if (s.hit.id < 0 || s.who !== game.player) return
    this.lastHit = game.time
    this.marker.classList.toggle('head', s.hit.part === 'head')
    text(
      this.readout,
      `${s.killed ? '击杀 · ' : ''}${s.hit.part === 'head' ? '爆头 · ' : ''}${s.amount}  /  ${s.hit.distance.toFixed(1)} m`,
    )
  }
  kit = ''
  buy!: HTMLElement
  condition!: HTMLElement
  throwKey = ''
  grenade!: HTMLElement
  cycle!: HTMLElement
  draw(game: Game, fps: number, match?: Match) {
    const p = game.player,
      stat = game.stats,
      scoped = p.gun === 'sniper' && p.ads > 0.8
    this.scope.hidden = !scoped
    this.cross.hidden = scoped || p.gun === 'knife'
    const gap = Math.min(
      48,
      Math.round(4 + (Math.tan(p.spread) * innerHeight) / (2 * Math.tan((p.fov * RAD) / 2))),
    )
    if (gap !== this.lastSpread) {
      this.cross.style.setProperty('--gap', gap + 'px')
      this.lastSpread = gap
    }
    this.aim.classList.toggle('on', !!p.scope)
    this.duck.classList.toggle('on', p.duck)
    text(this.hp, Math.ceil(p.hp))
    text(this.clip, p.gun === 'knife' ? '—' : p.mag.clip)
    text(this.reserve, p.gun === 'knife' ? '' : game.training ? '/ ∞' : '/ ' + p.mag.reserve)
    text(this.name, p.spec.name)
    this.radar.draw(game)
    this.buy ??= $('.shop')
    this.condition ??= $('#condition')
    this.buy.hidden = game.training || match?.phase !== 'buy'
    this.tag.parentElement!.classList.toggle('live', !game.training)
    this.tag.parentElement!.classList.toggle('urgent', !game.training && !!match && match.remaining < 10)
    this.hp.parentElement!.classList.toggle('critical', p.hp < FEEDBACK.critical)
    const u = game.utility
    this.grenade ??= $('.throw')
    this.cycle ??= $('.cycle')
    this.grenade.hidden = !u.inventory.size
    this.cycle.hidden = u.inventory.size < 2
    if (u.selected !== this.throwKey) {
      this.throwKey = u.selected
      this.grenade.innerHTML = icon(GEAR[u.selected].icon) + `<small>${GEAR[u.selected].name}</small>`
    }
    if (game.training || !match) {
      text(this.tag, '训练场')
      text(this.stats, `${stat.hits} 命中  ·  ${Math.round((100 * stat.hits) / (stat.shots || 1))}%`)
    } else {
      text(this.tag, `${match.wins} : ${match.losses}`)
      text(
        this.stats,
        `${clock(match.remaining)}   ${match.phase === 'buy' ? '购买' : '敌 ' + game.targets.filter((b) => b.alive).length}   $${match.money}`,
      )
    }
    const kit = String(p.armor) + p.helmet
    if (this.kit !== kit) {
      this.kit = kit
      this.condition.innerHTML = (p.armor ? icon('armor') : '') + (p.helmet ? icon('helmet') : '') || 'HP'
    }
    text(this.zone, arena.zones[p.pos.x < -arena.split ? 0 : p.pos.x > arena.split ? 2 : 1])
    this.debug.hidden = !this.s.debug
    if (this.s.debug) text(this.debug, `${fps} FPS`)
    const key = p.gun + p.owned.join()
    if (this.key !== key) {
      this.key = key
      this.slots.forEach((el, i) => {
        el.classList.toggle('selected', p.gun === GUNS[i])
        el.hidden = !p.owned.includes(GUNS[i])
      })
    }
    this.marker.hidden = game.time - this.lastHit > PERF.hitLife
    if (p.reload) {
      this.readout.hidden = false
      text(this.readout, `换弹  ${p.reload.toFixed(1)} s`)
    } else this.readout.hidden = game.time - this.lastHit > 0.85
  }
}
