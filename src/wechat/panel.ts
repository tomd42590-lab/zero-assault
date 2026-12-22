import * as T from 'three'
import { api } from './api'
import { innerWidth as W, innerHeight as H, inset, devicePixelRatio as dpr } from './bridge'
import { TouchPad, type Control } from './input'
import { arena, arenas, selectArena } from '../config/arenas'
import { BRAINS, DIFFICULTIES, type Difficulty } from '../config/bots'
import { STOCK, RULES, duration, type Item } from '../config/rules'
import { PRESETS, FEEL, clamp, type FeelKey, specs } from '../config/tuning'
import { GEAR, FEEDBACK } from '../config/utility'
import { clock, type Match } from '../match/match'
import type { Game } from '../core/game'

export type Page = 'home' | 'setup' | 'settings' | 'playing' | 'buy' | 'paused' | 'result' | 'report'
const acid = '#d1fc50',
  paper = '#f7fcff',
  dim = '#b9cbd2',
  hot = '#ff7c48',
  ink = '#0c1923',
  glass = 'rgba(6,18,29,.8)'
const configKeys = (Object.keys(FEEL) as FeelKey[]).filter((k) => k !== 'gyroGain')
export class Panel {
  readonly sheet = api.createCanvas()
  private ctx = this.sheet.getContext('2d')!
  private texture = new T.CanvasTexture(this.sheet)
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  page: Page = 'home'
  before: 'home' | 'paused' = 'home'
  level: Difficulty = 'medium'
  count = 3
  fps = 0
  lastDamage = -99
  direction = 0
  hit = -99
  lastKill = -99
  message = ''
  lastHead = false
  damage = 0
  private l = 0
  private r = 0
  private t = 0
  private b = 0
  private s = 1
  private focus = 0
  change = (_p: Page) => {}
  start = (_training: boolean) => {}
  save = () => {}
  pausedFrom: Page = 'playing'
  constructor(
    public g: Game,
    public m: Match,
    public input: TouchPad,
  ) {
    this.texture.colorSpace = T.SRGBColorSpace
    this.texture.generateMipmaps = false
    this.texture.minFilter = T.LinearFilter
    const plane = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    plane.position.z = -1
    this.scene.add(plane)
    this.resize()
  }
  resize() {
    const ratio = Math.min(1.5, dpr, 1536 / Math.max(W, H))
    const width = Math.round(W * ratio),
      height = Math.round(H * ratio)
    if (this.sheet.width !== width || this.sheet.height !== height) this.texture.dispose()
    this.sheet.width = width
    this.sheet.height = height
    this.ctx = this.sheet.getContext('2d')!
    if (this.ctx.setTransform) this.ctx.setTransform(width / W, 0, 0, height / H, 0, 0)
    else this.ctx.scale(width / W, height / H)
    this.l = inset.left + 10
    this.r = W - inset.right - 10
    this.t = inset.top + 8
    this.b = H - inset.bottom - 8
    this.s = Math.min((this.b - this.t) / 348, (this.r - this.l) / 640, 1.8)
    this.input.width = W
    this.input.height = H
    this.input.radius = 45 * this.s
  }
  clear() {
    this.hit = this.lastDamage = this.lastKill = -99
    this.message = ''
  }
  private rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, w, h)
  }
  private line(x: number, y: number, u: number, v: number, color: string, width = 1.5) {
    const c = this.ctx
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.stroke()
  }
  private text(
    label: string,
    x: number,
    y: number,
    px: number,
    color = paper,
    align: CanvasTextAlign = 'left',
    bold = true,
  ) {
    const c = this.ctx
    c.textBaseline = 'middle'
    c.textAlign = align
    c.fillStyle = color
    c.font = `${bold ? 'bold ' : ''}${Math.max(9, Math.round(px * this.s))}px sans-serif`
    c.fillText(label, x, y)
  }
  private btn(
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    press: () => void,
    on = false,
    size = 14,
    enabled = true,
  ) {
    this.rect(x, y, w, h, on ? acid : enabled ? 'rgba(36,57,72,.95)' : 'rgba(27,40,50,.87)')
    this.rect(x, y + h - 1, w, 1, on ? acid : '#536572')
    this.text(label, x + w / 2, y + h / 2, size, on ? ink : enabled ? paper : '#82919a', 'center')
    this.input.buttons.push({ x, y, w, h, press: enabled ? press : () => {}, role: 'noop' })
  }
  private dot(x: number, y: number, r: number, color: string, border?: string) {
    const c = this.ctx
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
    if (border) {
      c.lineWidth = 1.3 * this.s
      c.strokeStyle = border
      c.stroke()
    }
  }
  private maps(x: number, y: number, w: number) {
    const s = this.s
    Object.values(arenas).forEach((a, i) =>
      this.btn(
        `0${i + 1}   ${a.name}`,
        x + i * (w / 2 + 3 * s),
        y,
        w / 2 - 3 * s,
        34 * s,
        () => {
          selectArena(a.id)
          this.g.train()
          this.save()
          this.change(this.page)
        },
        a === arena,
        13,
      ),
    )
  }
  private home() {
    const s = this.s,
      x = this.l + 34 * s,
      y = (this.t + this.b) / 2 - 115 * s,
      c = this.ctx
    const shade = c.createLinearGradient?.(0, 0, W * 0.83, 0)
    shade?.addColorStop(0, 'rgba(3,14,23,.97)')
    shade?.addColorStop(0.59, 'rgba(5,21,34,.67)')
    shade?.addColorStop(1, 'rgba(6,19,32,0)')
    c.fillStyle = shade ?? 'rgba(3,14,23,.62)'
    c.fillRect(0, 0, W, H)
    this.rect(x, y, 28 * s, 5 * s, acid)
    this.text('Z E R O   /   A S S A U L T', x + 40 * s, y + 2 * s, 12, acid)
    this.text('零点突击', x, y + 57 * s, 67)
    this.text(`${arena.tag}    /    ${arena.code}    ·    ${arena.time}`, x + 2 * s, y + 106 * s, 12, dim)
    this.maps(x, y + 134 * s, 276 * s)
    this.btn('开始对战   ›', x, y + 182 * s, 138 * s, 45 * s, () => this.change('setup'), true, 17)
    this.btn('训练场', x + 146 * s, y + 182 * s, 94 * s, 45 * s, () => this.start(true))
    this.btn('设置', x + 248 * s, y + 182 * s, 75 * s, 45 * s, () => this.settings('home'))
    this.text('微信调试版   /   WX 01', this.r, this.b - 10 * s, 11, paper, 'right')
  }
  private settings(from: 'home' | 'paused') {
    this.before = from
    this.change('settings')
  }
  private menu() {
    const s = this.s,
      m = this.m,
      g = this.g,
      settings = g.settings,
      w = 510 * s,
      h = 294 * s,
      x = (this.l + this.r - w) / 2,
      y = (this.t + this.b - h) / 2
    const heading = {
      setup: '对局设置',
      buy: '装备补给',
      paused: '行动暂停',
      settings: '动作调试',
      result: m.won ? '回合胜利' : '回合失利',
      report: '赛后战报',
      home: '',
      playing: '',
    }[this.page]
    this.rect(0, 0, W, H, 'rgba(4,13,22,.57)')
    this.rect(x - 18 * s, y - 12 * s, w + 36 * s, h + 24 * s, 'rgba(9,25,37,.96)')
    this.rect(x - 18 * s, y - 12 * s, 46 * s, 3 * s, acid)
    const by = (dy: number) => y + dy * s
    const button = (
      label: string,
      dx: number,
      dy: number,
      dw: number,
      press: () => void,
      on = false,
      size = 14,
      height = 37,
      enabled = true,
    ) => this.btn(label, x + dx * s, by(dy), dw * s, height * s, press, on, size, enabled)
    this.text(heading, x, by(21), 24)
    this.text(
      this.page === 'buy' ? `$${m.money}     ${clock(m.remaining)}` : arena.name,
      x + w,
      by(21),
      15,
      acid,
      'right',
    )
    if (this.page === 'setup') {
      this.maps(x, by(48), w)
      DIFFICULTIES.forEach((d, i) =>
        button(
          BRAINS[d].name,
          i * 172,
          94,
          166,
          () => {
            this.level = d
            this.change('setup')
          },
          d === this.level,
        ),
      )
      this.text('对手人数', x, by(153), 13, dim)
      for (let i = 1; i <= 5; i++)
        button(
          String(i),
          (i - 1) * 103,
          170,
          97,
          () => {
            this.count = i
            this.change('setup')
          },
          this.count === i,
        )
      this.text(
        `先赢 ${RULES.goal} 回合    /    购买期 ${RULES.buy} 秒    /    作战 ${clock(duration(this.count))}`,
        x,
        by(228),
        13,
        dim,
      )
      button('返回', 0, 250, 131, () => this.change('home'))
      button('开始游戏   ›', 139, 250, 371, () => this.start(false), true, 16)
    } else if (this.page === 'buy') {
      const items = Object.keys(STOCK) as Item[]
      items.forEach((k, i) => {
        const a = STOCK[k],
          has = m.has(k)
        button(
          `${a.name}  ${has ? '已装备' : '$' + a.cost}`,
          (i % 2) * 259,
          48 + Math.floor(i / 2) * 47,
          251,
          () => {
            m.buy(k)
            this.change('buy')
          },
          has,
          14,
          39,
          !has && m.money >= a.cost,
        )
      })
      button('暂停', 0, 247, 92, () => {
        this.pausedFrom = 'buy'
        this.change('paused')
      })
      this.text('倒计时结束后开战', x + 109 * s, by(266), 12, dim)
      button('返回战场', 330, 247, 180, () => this.change('playing'), true)
    } else if (this.page === 'settings') {
      const touch = (fn: () => void) => () => {
        fn()
        this.save()
        this.change('settings')
      }
      ;(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).forEach((name, i) =>
        button(
          name,
          i * 172,
          45,
          166,
          touch(() => Object.assign(settings, PRESETS[name])),
          configKeys.every((k) => settings[k] === PRESETS[name][k]),
        ),
      )
      const k = configKeys[this.focus],
        [label, lo, hi] = FEEL[k]
      button(
        '‹',
        0,
        94,
        48,
        touch(() => (this.focus = (this.focus + configKeys.length - 1) % configKeys.length)),
        false,
        23,
      )
      this.text(`${label}    ${Math.round(settings[k] * 100)}%`, x + 128 * s, by(112), 14, paper, 'center')
      button(
        '›',
        208,
        94,
        48,
        touch(() => (this.focus = (this.focus + 1) % configKeys.length)),
        false,
        23,
      )
      for (const [i, d] of [-5, 5].entries())
        button(
          d < 0 ? '−5%' : '+5%',
          272 + i * 122,
          94,
          116,
          touch(() => (settings[k] = clamp(Math.round(settings[k] * 100) + d, lo, hi) / 100)),
        )
      button(
        '辅助瞄准',
        0,
        144,
        122,
        touch(() => (settings.assist = !settings.assist)),
        settings.assist,
      )
      button(
        '自动开火',
        129,
        144,
        122,
        touch(() => (settings.auto = !settings.auto)),
        settings.auto,
      )
      button(
        '音效',
        258,
        144,
        122,
        touch(() => (settings.volume = settings.volume ? 0 : 0.6)),
        !!settings.volume,
      )
      button(
        '帧率',
        387,
        144,
        123,
        touch(() => (settings.debug = !settings.debug)),
        settings.debug,
      )
      ;['低', '中', '高'].forEach((name, i) =>
        button(
          '画质 · ' + name,
          i * 172,
          193,
          166,
          touch(() => (settings.quality = i)),
          settings.quality === i,
        ),
      )
      button('完成并保存', 0, 248, 510, () => this.change(this.before), true)
    } else if (this.page === 'paused') {
      this.text(
        g.training
          ? '训练场'
          : `第 ${m.round} 回合    ${m.wins} : ${m.losses}    ·    ${BRAINS[this.level].name} 1 对 ${this.count}`,
        x,
        by(77),
        21,
        acid,
      )
      this.text(
        `命中 ${g.stats.hits}    射击 ${g.stats.shots}    伤害 ${g.stats.damage}    击败 ${g.stats.kills}`,
        x,
        by(128),
        16,
      )
      button('继续游戏', 0, 180, 510, () => this.change(this.pausedFrom), true, 17, 46)
      button('设置', 0, 246, 251, () => this.settings('paused'))
      button('主菜单', 259, 246, 251, () => this.change('home'))
    } else {
      const final = this.page === 'report',
        r = m.report
      this.text(`${m.wins}  :  ${m.losses}`, x, by(90), 52, acid)
      this.text(final ? `评级 ${r.grade}` : m.reason, x + w, by(90), 28, paper, 'right')
      const t = final ? m.total : g.stats
      this.text(
        `击败 ${t.kills}    有效伤害 ${t.damage}    命中率 ${Math.round((100 * t.hits) / (t.shots || 1))}%    爆头率 ${Math.round((100 * t.heads) / (t.hits || 1))}%`,
        x,
        by(163),
        15,
      )
      if (!final)
        this.text(
          `回合奖励 +$${m.won ? RULES.win : RULES.loss}    击败奖励 +$${t.kills * RULES.frag}`,
          x,
          by(202),
          14,
          dim,
        )
      button('主菜单', 0, 245, 162, () => this.change('home'))
      button(
        final ? '再来一局' : `${m.over ? '查看战报' : '下一回合'}    ${clock(m.remaining)}`,
        170,
        245,
        340,
        () => (final ? this.start(false) : m.next()),
        true,
      )
    }
  }
  private radar() {
    const { g, l, t, s } = this,
      scale = 1.2 * s,
      x = l + 39 * s,
      y = t + 39 * s
    this.rect(l, t, 78 * s, 78 * s, glass)
    for (const b of arena.blocks) {
      if (b.y) continue
      this.rect(
        x + (b.x - b.w / 2) * scale,
        y + (b.z - b.d / 2) * scale,
        b.w * scale,
        b.d * scale,
        b.kind === 'ramp' ? '#49887f' : '#687c89',
      )
    }
    const p = g.player,
      px = x + p.pos.x * scale,
      py = y + p.pos.z * scale
    this.dot(px, py, 2.3 * s, acid)
    this.line(px, py, px + Math.sin(p.yaw) * 6 * s, py - Math.cos(p.yaw) * 6 * s, acid, 2 * s)
    for (const mark of g.contacts.values())
      if (mark.until >= g.time)
        this.dot(
          x + mark.pos.x * scale,
          y + mark.pos.z * scale,
          2.4 * s,
          mark.seen ? hot : ink,
          mark.seen ? undefined : '#ffce61',
        )
  }
  private field() {
    const { g, m, input, l, t, r, b, s, ctx: c } = this,
      p = g.player,
      mid = W / 2,
      cy = H / 2,
      w = r - l,
      h = b - t,
      canPlay = g.training || m.phase === 'combat'
    input.playing = canPlay && p.alive && !g.endAt
    const scoped = p.gun === 'sniper' && p.ads > 0.8
    if (scoped) {
      const radius = H * 0.447
      c.strokeStyle = '#05080b'
      c.lineWidth = W * 2
      c.beginPath()
      c.arc(mid, cy, radius + W, 0, Math.PI * 2)
      c.stroke()
      this.line(mid - radius, cy, mid + radius, cy, ink, s)
      this.line(mid, cy - radius, mid, cy + radius, ink, s)
    }
    if (!scoped && p.gun !== 'knife') {
      const gap = 4 * s + Math.min(32 * s, (Math.tan(p.spread) * H) / (2 * Math.tan((p.fov * Math.PI) / 360)))
      for (const side of [-1, 1]) {
        this.line(mid + gap * side, cy, mid + (gap + 6 * s) * side, cy, acid, 2 * s)
        this.line(mid, cy + gap * side, mid, cy + (gap + 6 * s) * side, acid, 2 * s)
      }
    }
    this.dot(mid, cy, 1.5 * s, scoped ? hot : acid)
    if (g.time - this.hit < 0.22)
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          this.line(
            mid + 7 * s * i,
            cy + 7 * s * j,
            mid + 13 * s * i,
            cy + 13 * s * j,
            this.lastHead ? hot : paper,
            2 * s,
          )
    if (g.time - this.hit < 0.65 || p.reload) {
      this.rect(mid - 52 * s, cy + 23 * s, 104 * s, 21 * s, glass)
      this.text(
        p.reload ? `换弹 ${p.reload.toFixed(1)}s` : `${this.lastHead ? '精准命中' : '命中'} · ${this.damage}`,
        mid,
        cy + 34 * s,
        12,
        paper,
        'center',
      )
    }
    if (g.time - this.lastDamage < FEEDBACK.hit) {
      const a = this.direction - p.yaw - Math.PI / 2
      c.beginPath()
      c.arc(mid, cy, 62 * s, a - 0.55, a + 0.55)
      c.strokeStyle = hot
      c.lineWidth = 5 * s
      c.stroke()
    }
    if (g.time - this.lastKill < FEEDBACK.streak) this.text(this.message, mid, t + 78 * s, 22, acid, 'center')
    if (g.utility.clouds.some((q) => q.pos.distanceToSquared(p.origin()) < q.radius * q.radius))
      this.rect(0, 0, W, H, '#8f999e')
    if (g.utility.blind[0]) this.rect(0, 0, W, H, `rgba(255,251,240,${clamp(g.utility.blind[0] * 1.8)})`)
    if (!g.training) this.radar()
    const zone = arena.zones[p.pos.x < -arena.split ? 0 : p.pos.x > arena.split ? 2 : 1],
      zx = l + (g.training ? 0 : 82 * s)
    this.rect(zx, t, 95 * s, 26 * s, glass)
    this.text(zone, zx + 47 * s, t + 13 * s, 13, paper, 'center')
    if (g.settings.debug) {
      this.rect(zx, t + 28 * s, 95 * s, 22 * s, glass)
      this.text(this.fps ? `${this.fps} FPS` : '— FPS', zx + 47 * s, t + 39 * s, 12, acid, 'center')
    }
    const line = g.training
      ? `训练场    ${g.stats.hits} 命中   ${Math.round((100 * g.stats.hits) / (g.stats.shots || 1))}%`
      : `${m.wins} : ${m.losses}    ${clock(m.remaining)}    ${canPlay ? '敌 ' + g.targets.filter((a) => a.alive).length : '补给'}    $${m.money}`
    this.rect(mid - 110 * s, t, 220 * s, 30 * s, glass)
    this.text(line, mid, t + 15 * s, 14, acid, 'center')
    this.btn(
      '暂停',
      Math.min(r, W - inset.capsule - 7) - 58 * s,
      t,
      58 * s,
      32 * s,
      () => {
        this.pausedFrom = 'playing'
        this.change('paused')
      },
      false,
      13,
    )
    const key = (
      role: Control,
      name: string,
      fx: number,
      fy: number,
      radius: number,
      on = false,
      press?: () => void,
    ) => {
      const x = l + w * fx,
        y = t + h * fy,
        rad = radius * s,
        highlight = on || input.active(role)
      this.dot(x, y, rad, highlight ? 'rgba(63,81,28,.78)' : 'rgba(5,16,24,.48)', highlight ? acid : '#deebee')
      this.text(name, x, y, radius > 29 ? 16 : 12, highlight ? acid : paper, 'center')
      input.buttons.push({ x: x - rad, y: y - rad, w: rad * 2, h: rad * 2, role, press })
    }
    if (!canPlay) key('noop', '补给', 0.1, 0.47, 28, true, () => this.change('buy'))
    else {
      key('fireL', '开火', 0.105, 0.36, 32)
      key('fireR', '开火', 0.835, 0.575, 34)
      key('aim', p.scope === 2 ? '二级' : '开镜', 0.927, 0.315, 24, !!p.scope)
      key('jump', '跳跃', 0.951, 0.56, 23)
      key('crouch', '蹲下', 0.918, 0.775, 23, p.duck)
      key('reload', '换弹', 0.741, 0.774, 24, !!p.reload)
      if (g.utility.inventory.size) key('throw', GEAR[g.utility.selected].name, 0.782, 0.315, 25, g.utility.aiming)
      if (g.utility.inventory.size > 1) key('noop', '切换', 0.69, 0.315, 20, false, () => g.throwable('cycle'))
    }
    if (input.stick) {
      const j = input.stick,
        rad = input.radius
      this.dot(j.x, j.y, rad, 'rgba(21,31,44,.36)', paper)
      this.dot(j.x + j.dx * rad * 0.72, j.y + j.dy * rad * 0.72, rad * 0.4, 'rgba(238,252,255,.8)')
    }
    this.rect(l, b - 37 * s, 116 * s, 37 * s, glass)
    this.text(`+ ${Math.ceil(p.hp)}`, l + 8 * s, b - 18 * s, 19, p.hp < 30 ? hot : acid)
    this.text(`${p.armor ? '甲' : ''}${p.helmet ? '盔' : ''}`, l + 108 * s, b - 18 * s, 12, dim, 'right')
    const cell = Math.min(61 * s, (w - 262 * s) / 5)
    p.owned.forEach((k, i) => {
      const x = (l + r) / 2 + (i - p.owned.length / 2) * cell,
        active = k === p.gun
      this.rect(x, b - 37 * s, cell - 2 * s, 37 * s, glass)
      this.rect(x, b - 2 * s, cell - 2 * s, 2 * s, active ? acid : dim)
      this.text(specs[k].label, x + cell / 2, b - 19 * s, 13, active ? acid : paper, 'center')
      input.buttons.push({ role: k, x, y: b - 37 * s, w: cell, h: 37 * s })
    })
    this.rect(r - 125 * s, b - 37 * s, 125 * s, 37 * s, glass)
    this.text(
      p.gun === 'knife' ? '短刀' : `${p.mag.clip} / ${g.training ? '∞' : p.mag.reserve}`,
      r - 62 * s,
      b - 18 * s,
      19,
      acid,
      'center',
    )
  }
  draw(renderer: T.WebGLRenderer) {
    this.input.buttons = []
    this.input.playing = false
    this.ctx.clearRect(0, 0, W, H)
    if (H >= W) {
      this.rect(0, 0, W, H, ink)
      this.text('请横握手机', W / 2, H / 2, 34, acid, 'center')
    } else if (this.page === 'home') this.home()
    else if (this.page === 'playing') this.field()
    else this.menu()
    this.texture.needsUpdate = true
    renderer.render(this.scene, this.camera)
  }
}
