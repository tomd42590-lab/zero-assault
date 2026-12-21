import { apply, type Controls } from '../input/pointer'
import { defaults, type Settings } from '../config/tuning'
import { $, type Hud } from './hud'
import { icon } from './icons'
import { FeelPanel } from './feel'
const key = 'zero-assault-v1'
export function readSettings(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }
  } catch {
    return { ...defaults }
  }
}
export class Preferences {
  panel = $('#overlay')
  selected?: HTMLElement
  feel: FeelPanel
  constructor(
    public s: Settings,
    public controls: Controls,
    public hud: Hud,
    public refresh: () => void,
  ) {
    this.feel = new FeelPanel(s, controls, () => this.save())
    controls.editButton = (el) => this.select(el)
    controls.save = () => this.save()
  }
  save() {
    try {
      localStorage.setItem(key, JSON.stringify(this.s))
    } catch {
      this.hud.toast('当前浏览器不允许保存设置')
    }
  }
  show(back: () => void) {
    const s = this.s,
      p = this.panel,
      c = this.controls
    c.active = c.editing = false
    c.reset()
    this.hud.show(false)
    p.hidden = false
    p.className = 'shade'
    const ranges = { hip: '腰射灵敏度', zoom: '开镜灵敏度', volume: '音量' } as const
    const flags = {
      assist: '辅助瞄准',
      auto: '自动开火',
      gyro: '陀螺仪',
      vibrate: '震动反馈',
      debug: '调试显示',
    } as const
    p.innerHTML = `<section class="sheet preferences"><header><button class="minimal" id="back">${icon('back')}</button><h2>操作设置</h2><small>自动保存</small></header><div class="prefs"><div>
    ${(Object.keys(ranges) as (keyof typeof ranges)[]).map((k) => `<label>${ranges[k]}<output>${Math.round(s[k] * 100)}%</output></label><input id="${k}" type="range" min="${k === 'volume' ? 0 : 10}" max="${k === 'volume' ? 100 : 240}" value="${s[k] * 100}">`).join('')}
    <label>渲染画质</label><div class="options">${['低', '中', '高'].map((l, i) => `<button data-q="${i}" class="${s.quality === i ? 'selected' : ''}">${l}</button>`).join('')}</div></div>
    <div>${(Object.keys(flags) as (keyof typeof flags)[]).map((k) => `<button id="${k}" class="toggle ${s[k] ? 'selected' : ''}">${flags[k]}<i></i></button>`).join('')}<div class="feelLinks"><button id="feel" class="sub">动作调试</button><button id="edit" class="sub">按键布局</button></div></div></div></section>`
    $('#feel').onclick = () => this.feel.show(() => this.show(back))
    $('#back').onclick = back
    $('#edit').onclick = () => this.edit(() => this.show(back))
    for (const k of Object.keys(ranges) as (keyof typeof ranges)[]) {
      const el = $<HTMLInputElement>('#' + k)
      el.oninput = () => {
        s[k] = +el.value / 100
        el.previousElementSibling!.querySelector('output')!.textContent = el.value + '%'
        this.save()
        this.refresh()
      }
    }
    for (const k of Object.keys(flags) as (keyof typeof flags)[]) {
      const el = $('#' + k)
      el.onclick = async () => {
        if (k === 'gyro' && !s.gyro && !(await c.enableGyro())) {
          this.hud.toast('请使用 HTTPS 和支持运动传感器的浏览器，并允许访问')
          return
        }
        s[k] = !s[k]
        el.classList.toggle('selected', s[k])
        this.save()
      }
    }
    p.querySelectorAll<HTMLElement>('[data-q]').forEach(
      (el) =>
        (el.onclick = () => {
          s.quality = +el.dataset.q!
          this.refresh()
          this.save()
          this.show(back)
        }),
    )
  }
  edit(back: () => void) {
    const p = this.panel
    this.hud.show(true)
    this.controls.editing = true
    this.hud.root.classList.add('editing')
    p.className = 'editor'
    p.innerHTML = `<div class="editorBox"><b id="pick">拖动按键</b><label>大小<input type="range" id="size" min="65" max="170"></label><label>透明度<input type="range" id="alpha" min="18" max="100"></label><button id="reset">恢复</button><button id="done" class="primary">完成</button></div>`
    $('#reset').onclick = () => {
      this.s.layout = {}
      this.hud.layout()
      this.select($('.fireR'))
      this.save()
    }
    $('#done').onclick = () => {
      this.selected?.classList.remove('picked')
      this.hud.root.classList.remove('editing')
      this.controls.editing = false
      this.save()
      back()
    }
    this.select($('.fireR'))
  }
  select(el: HTMLElement) {
    this.selected?.classList.remove('picked')
    this.selected = el
    el.classList.add('picked')
    const prop = el.dataset.act!,
      box = this.hud.root.getBoundingClientRect(),
      pos = el.getBoundingClientRect()
    $('.editorBox').style.top = pos.y < innerHeight * 0.32 ? '60%' : '12%'
    const a = (this.s.layout[prop] ??= {
      x: (pos.x + pos.width / 2 - box.x) / box.width,
      y: (pos.y + pos.height / 2 - box.y) / box.height,
      scale: 1,
      opacity: 0.83,
    })
    $('#pick').textContent = el.getAttribute('aria-label')
    const size = $<HTMLInputElement>('#size'),
      alpha = $<HTMLInputElement>('#alpha')
    size.value = String(a.scale * 100)
    alpha.value = String(a.opacity * 100)
    size.oninput = alpha.oninput = () => {
      a.scale = +size.value / 100
      a.opacity = +alpha.value / 100
      apply(el, this.s)
      this.save()
    }
  }
}
