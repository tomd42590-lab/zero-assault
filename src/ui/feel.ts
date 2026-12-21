import './feel.css'
import { FEEL, PRESETS, RAD, defaults, type Settings, type FeelKey } from '../config/tuning'
import { type Game } from '../core/game'
import { type Controls } from '../input/pointer'
import { $, text } from './hud'
import { icon } from './icons'

const keys = Object.keys(FEEL) as FeelKey[]
const presets = Object.keys(PRESETS) as (keyof typeof PRESETS)[]
export class FeelPanel {
  private dock = document.createElement('section')
  private cursor = 0
  private last = 0
  private output: HTMLElement
  private snapshot: Partial<Record<FeelKey, number>> = {}
  private range: HTMLInputElement
  private value: HTMLElement
  private label: HTMLElement
  constructor(
    private s: Settings,
    private controls: Controls,
    private save: () => void,
  ) {
    const dock = this.dock
    dock.className = 'calibration'
    dock.hidden = true
    document.body.appendChild(dock)
    dock.innerHTML = `<button id="calOpen">${icon('settings')}动作调试</button><div class="liveFeel" hidden>
      <div><button id="calPrev" aria-label="上一项">‹</button><b></b><output></output><button id="calNext" aria-label="下一项">›</button><button id="calClose">完成</button></div>
      <input type="range"><div class="readings"></div></div>`
    this.output = $('.readings')
    this.range = $<HTMLInputElement>('.liveFeel input')
    this.label = $('.liveFeel b')
    this.value = $('.liveFeel output')
    $('#calOpen').onclick = () => {
      this.expand(true)
      this.select(0)
    }
    $('#calClose').onclick = () => this.expand(false)
    $('#calNext').onclick = () => this.select(1)
    $('#calPrev').onclick = () => this.select(-1)
    this.range.oninput = () => {
      this.s[keys[this.cursor]] = +this.range.value / 100
      text(this.value, this.range.value + '%')
    }
    this.range.onchange = () => this.save()
  }
  private expand(open: boolean) {
    $('#calOpen').hidden = open
    $('.liveFeel').hidden = !open
    this.dock.classList.toggle('expanded', open)
    if (!open) this.save()
  }
  private select(delta: number) {
    this.cursor = (this.cursor + delta + keys.length) % keys.length
    const k = keys[this.cursor],
      [label, lo, hi] = FEEL[k]
    text(this.label, label)
    this.range.min = String(lo)
    this.range.max = String(hi)
    this.range.value = String(Math.round(this.s[k] * 100))
    text(this.value, this.range.value + '%')
    this.range.setAttribute('aria-label', label)
  }
  training(active: boolean) {
    if (!active && !this.dock.hidden) this.expand(false)
    this.dock.hidden = !active
  }
  update(game: Game, fps: number) {
    if (this.dock.hidden || !this.dock.classList.contains('expanded')) return
    if (game.time - this.last < 0.08 && this.last <= game.time) return
    this.last = game.time
    const p = game.player,
      { x, y } = this.controls.state
    text(
      this.output,
      `推杆 ${Math.round(Math.hypot(x, y) * 100)}%　${p.speed.toFixed(1)} m/s　${Math.round(game.turnRate / RAD)}°/s　${fps} FPS`,
    )
  }
  show(back: () => void) {
    this.snapshot = Object.fromEntries(keys.map((k) => [k, this.s[k]]))
    const p = $('#overlay')
    p.className = 'shade'
    p.innerHTML = `<section class="sheet feelSheet"><header><button class="minimal" id="feelBack">${icon('back')}</button><h2>动作灵敏度</h2><small>自动保存 · 训练场可边走边调</small></header>
      <div class="options feelModes">${presets.map((name) => `<button data-preset="${name}">${name}</button>`).join('')}</div>
      <div class="feelGrid">${keys
        .map((k) => {
          const [name, min, max] = FEEL[k]
          return `<label>${name}<output></output><input data-feel="${k}" type="range" min="${min}" max="${max}"></label>`
        })
        .join('')}</div>
      <div class="feelActions"><small>平滑越低越跟手 · 起停响应不改变最高跑速</small><button id="feelRevert">撤销本次</button><button id="feelReset">恢复默认</button></div></section>`
    $('#feelBack').onclick = back
    const refresh = () => {
      for (const k of keys) {
        const slider = $<HTMLInputElement>(`[data-feel="${k}"]`)
        slider.value = String(Math.round(this.s[k] * 100))
        text(slider.previousElementSibling as HTMLElement, slider.value + '%')
      }
      for (const name of presets)
        $(`[data-preset="${name}"]`).classList.toggle(
          'selected',
          keys.every((k) => Math.abs(PRESETS[name][k] - this.s[k]) < 0.001),
        )
    }
    for (const k of keys) {
      const slider = $<HTMLInputElement>(`[data-feel="${k}"]`)
      slider.oninput = () => {
        this.s[k] = +slider.value / 100
        refresh()
      }
      slider.onchange = this.save
    }
    const put = (values: Partial<Record<FeelKey, number>>) => {
      for (const k of keys) this.s[k] = values[k] ?? defaults[k]
      refresh()
      this.save()
    }
    for (const name of presets) $(`[data-preset="${name}"]`).onclick = () => put(PRESETS[name])
    $('#feelReset').onclick = () => put(defaults)
    $('#feelRevert').onclick = () => put(this.snapshot)
    refresh()
  }
}
