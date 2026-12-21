import { BRAINS } from '../config/bots'
import { arena } from '../config/arenas'
import { STOCK, RULES, type Item } from '../config/rules'
import { clock, type Match } from '../match/match'
import { $, text } from './hud'
import { icon } from './icons'

export class MatchScreens {
  overlay = $('#overlay')
  counter?: HTMLElement
  constructor(
    public m: Match,
    public home: () => void,
    public retry: () => void,
    public pause: () => void,
    public closeShop: () => void,
  ) {}
  show(html: string, kind: string) {
    const o = this.overlay
    o.hidden = false
    o.className = `shade ${kind}`
    o.innerHTML = html
    this.counter = o.querySelector('#counter') ?? undefined
  }
  tick() {
    if (this.counter) text(this.counter, clock(this.m.remaining))
  }
  shop() {
    const m = this.m
    this.show(
      `<section class="sheet supply"><header><button class="minimal" id="pauseBuy">${icon('pause')}</button><h2>装备补给</h2><span>${arena.name} · 第 ${m.round} 回合</span><b class="cash">$${m.money}</b><span id="counter">${clock(m.remaining)}</span></header>
      <div class="stock">${(Object.keys(STOCK) as Item[])
        .map((k) => {
          const item = STOCK[k],
            has = m.has(k),
            disabled = m.money < item.cost || has
          return `<button class="goods ${has ? 'owned' : ''}" data-item="${k}" ${disabled ? 'disabled' : ''}>${icon(item.icon)}<span>${item.name}<small>${item.sub}</small></span><b>${has ? '已装备' : '$' + item.cost}</b></button>`
        })
        .join(
          '',
        )}</div><footer><span>主武器限一把 · 倒计时结束后交战</span><button class="primary" id="ready">返回战场 ${icon('arrow')}</button></footer></section>`,
      'buyScreen',
    )
    this.overlay.querySelectorAll<HTMLElement>('[data-item]').forEach(
      (el) =>
        (el.onclick = () => {
          if (m.buy(el.dataset.item as Item)) this.shop()
        }),
    )
    $('#pauseBuy').onclick = this.pause
    $('#ready').onclick = this.closeShop
  }
  settle() {
    const m = this.m,
      s = m.game.stats
    this.show(
      `<section class="sheet outcome ${m.won ? '' : 'defeat'}"><div class="micro">ROUND &nbsp; ${String(m.round).padStart(2, '0')} &nbsp; / &nbsp; ${m.reason}</div><header><h2>${m.won ? '回合胜利' : '回合失利'}</h2><strong>${m.wins} <span>:</span> ${m.losses}</strong></header><div class="timeline">${this.pips()}</div>
      <p>击杀 ${s.kills}　·　伤害 ${s.damage}　·　回合奖励 <em>+$${m.won ? RULES.win : RULES.loss}</em>　击杀奖励 <em>+$${s.kills * RULES.frag}</em></p><button class="primary" id="next">${m.over ? '查看战报' : '下一回合'} <b id="counter">${clock(m.remaining)}</b> ${icon('arrow')}</button></section>`,
      'roundScreen',
    )
    $('#next').onclick = () => m.next()
  }
  pips() {
    return Array.from(
      { length: RULES.goal * 2 - 1 },
      (_, i) => `<i class="${this.m.history[i] === undefined ? '' : this.m.history[i] ? 'victory' : 'loss'}"></i>`,
    ).join('')
  }
  report() {
    const m = this.m,
      { grade, accuracy, heads } = m.report,
      win = m.wins > m.losses
    this.show(
      `<section class="sheet report ${win ? '' : 'defeat'}"><div class="micro">AFTER ACTION &nbsp; / &nbsp; ${arena.name} · ${BRAINS[m.game.difficulty].name} · 1 对 ${m.game.count}</div><header><h2>${win ? '行动胜利' : '行动失利'}</h2><strong>${m.wins} <span>:</span> ${m.losses}</strong><b class="grade">${grade}</b></header>
    <div class="timeline">${this.pips()}</div><div class="metrics">${[
      ['击杀', m.total.kills],
      ['有效伤害', m.total.damage],
      ['命中率', accuracy + '%'],
      ['爆头率', heads + '%'],
    ]
      .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
      .join('')}</div>
    <footer><button class="secondary" id="home">${icon('back')} 主菜单</button><button class="primary" id="again">再来一局 ${icon('arrow')}</button></footer></section>`,
      'reportScreen',
    )
    $('#home').onclick = this.home
    $('#again').onclick = this.retry
  }
}
