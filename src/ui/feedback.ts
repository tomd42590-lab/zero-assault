import type { Game } from '../core/game'
import { bearing } from '../core/space'
import type { Sound } from '../audio/sound'
import { FEEDBACK as F } from '../config/utility'
import { clamp } from '../config/tuning'
import { $, text } from './hud'
import { icon } from './icons'

export class Feedback {
  root = document.createElement('div')
  incoming: HTMLElement
  feed: HTMLElement
  veil: HTMLElement
  callout: HTMLElement
  lastDamage = -99
  direction = 0
  beatAt = 0
  lastStreak = -99
  constructor(
    public g: Game,
    public audio: Sound,
  ) {
    this.root.className = 'feedback'
    this.root.innerHTML =
      '<div class="incoming" hidden></div><div class="killFeed"></div><div class="callout" hidden></div><div class="veil" hidden></div>'
    $('#fx').appendChild(this.root)
    this.incoming = $('.incoming')
    this.callout = $('.callout')
    this.feed = $('.killFeed')
    this.veil = $('.veil')
    g.onDamage = (attacker, victim, n, frag, head) => {
      const player = g.player,
        kill = !victim.alive
      if (attacker === player && victim !== player) {
        audio.hit(head)
        if (kill && g.stats.kills >= 2) {
          text(this.callout, `${F.names[g.stats.kills]}  ×${g.stats.kills}`)
          this.lastStreak = g.time
          audio.streak(g.stats.kills)
        }
        if (kill) this.rumble(F.kill)
      }
      if (victim === player) {
        this.lastDamage = g.time
        this.direction = bearing(player.pos, attacker.pos)
        this.rumble(F.kick)
      }
      if (kill) {
        const entry = document.createElement('div')
        entry.dataset.until = String(g.time + F.feed)
        entry.innerHTML = `${attacker.name} ${icon(frag ? 'throw' : attacker.gun)} ${head ? '爆头 · ' : ''}${victim.name}`
        this.feed.appendChild(entry)
        if (this.feed.childElementCount > 4) this.feed.firstElementChild?.remove()
      }
    }
  }
  rumble(ms: number) {
    if (
      this.g.settings.vibrate &&
      typeof navigator.vibrate === 'function' &&
      document.visibilityState === 'visible'
    )
      try {
        navigator.vibrate(ms)
      } catch {}
  }
  reset() {
    this.lastDamage = this.lastStreak = -99
    this.beatAt = 0
    this.feed.replaceChildren()
    this.root.classList.remove('focus', 'low')
    this.veil.hidden = this.callout.hidden = this.incoming.hidden = true
  }
  draw() {
    const g = this.g,
      t = g.time,
      p = g.player,
      low = p.hp < F.critical,
      focus = !g.training && p.alive && (low || g.targets.filter((b) => b.alive).length === 1)
    this.root.classList.toggle('focus', focus)
    this.root.classList.toggle('low', low)
    if (focus && t >= this.beatAt) {
      this.audio.heartbeat()
      this.beatAt = t + F.beat * (low ? 0.73 : 1)
    }
    this.incoming.hidden = t - this.lastDamage > F.hit
    if (!this.incoming.hidden) {
      this.incoming.style.setProperty('--yaw', `${this.direction - p.yaw}rad`)
      this.incoming.style.opacity = String(1 - (t - this.lastDamage) / F.hit)
    }
    this.callout.hidden = t - this.lastStreak > F.streak
    const item = this.feed.firstElementChild as HTMLElement | null
    if (item && Number(item.dataset.until) < t) item.remove()
    const u = g.utility,
      blind = u.blind[0],
      eye = u.clouds.length ? p.origin() : p.pos,
      fog = u.clouds.some((c) => c.pos.distanceToSquared(eye) < c.radius * c.radius)
    this.veil.hidden = !blind && !fog
    if (!this.veil.hidden) {
      this.veil.style.background = blind ? '#fffceb' : '#959ea3'
      this.veil.style.opacity = String(blind ? clamp(blind * 1.8) : 0.995)
    }
  }
}
