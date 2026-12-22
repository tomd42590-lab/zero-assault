import { api } from './api'
import { innerWidth as W, innerHeight as H, refreshSize, screenForThree } from './bridge'
import { Game } from '../core/game'
import { View } from '../world/view'
import { Sound } from '../audio/sound'
import { bearing } from '../core/space'
import { Match } from '../match/match'
import { FEEDBACK } from '../config/utility'
import { arena, selectArena } from '../config/arenas'
import { PERF, defaults, type Settings } from '../config/tuning'
import { TouchPad } from './input'
import { Panel, type Page } from './panel'

const key = 'za-wx-01'
let failed = false
function fail(error: unknown) {
  if (failed) return
  failed = true
  const reason = error instanceof Error ? error.message : String(error)
  console.error('[ZeroAssault] 启动或绘制失败', error)
  api.showModal?.({
    title: '零点突击 · 调试提示',
    content: reason.slice(0, 200) + '。请检查基础库、WebGL 2 及控制台首条红色报错。',
    showCancel: false,
  })
}
function boot() {
  refreshSize()
  const settings: Settings = { ...defaults, layout: {}, debug: true }
  try {
    const prev = api.getStorageSync(key) as { map?: string; settings?: Partial<Settings> }
    if (prev?.map === 'canyon') selectArena('canyon')
    if (prev?.settings) Object.assign(settings, prev.settings)
  } catch {
    console.warn('[ZeroAssault] 使用默认设置')
  }
  const game = new Game(settings),
    match = new Match(game),
    input = new TouchPad(api, settings)
  const view = new View(screenForThree(), settings),
    audio = new Sound(settings, game.player),
    hud = new Panel(game, match, input)
  const player = game.player
  let last = 0,
    lag = 0,
    hidden = false,
    dirty = true,
    sample = 0,
    frames = 0,
    heartbeat = 0,
    displaySecond = -1
  const reset = () => {
    input.reset()
    game.resetLook()
    game.utility.cancel()
    lag = 0
    last = 0
    dirty = true
    player.origin(game.previousEye)
  }
  const change = (page: Page) => {
    reset()
    hud.page = page
    displaySecond = -1
    if (page === 'home') {
      match.phase = 'idle'
      audio.pause()
    } else if (page === 'paused' || page === 'settings') audio.pause()
    else if (page === 'playing' || page === 'buy') audio.unlock()
  }
  const resetField = () => {
    hud.clear()
    view.effects.clear()
    view.marks.clear()
    heartbeat = 0
    player.origin(game.previousEye)
  }
  hud.change = change
  hud.start = (practice) => {
    audio.unlock()
    if (practice) {
      match.phase = 'idle'
      game.train()
      resetField()
      change('playing')
    } else match.start(hud.level, hud.count)
  }
  hud.save = () => {
    try {
      api.setStorageSync(key, { settings: { ...settings }, map: arena.id })
    } catch {
      console.warn('[ZeroAssault] 未保存设置')
    }
    if (view.renderer.getPixelRatio() > view.ceiling || hud.page === 'settings') view.resize()
    if (hud.page === 'settings')
      try {
        audio.refresh()
      } catch {
        console.warn('[ZeroAssault] 音量调节不可用')
      }
  }
  match.onChange = (phase) => {
    if (phase === 'buy') {
      resetField()
      change('buy')
    } else if (phase === 'combat') change('playing')
    else if (phase === 'settle') {
      audio.result(match.won)
      change('result')
    } else if (phase === 'report') change('report')
  }
  input.throwEvent = (action) => game.throwable(action)
  game.onShot = (shot) => {
    view.shot(game, shot)
    audio.shot(shot.who)
  }
  game.onSound = (s) => {
    if (s.type === 'run') audio.step(s.id ? s.pos : player.pos)
  }
  game.onBlast = (k, p) => {
    view.effects.blast(k, p)
    audio.blast(k, p)
  }
  game.onReload = (b) => audio.reload(b)
  game.onDamage = (a, b, n, frag, head) => {
    if (a === player && b !== player) {
      audio.hit(head)
      hud.lastHead = head
      hud.hit = game.time
      hud.damage = n
      if (!b.alive) {
        hud.lastKill = game.time
        hud.message = FEEDBACK.names[game.stats.kills] || `击败 ${b.name}`
        if (game.stats.kills >= 2) audio.streak(game.stats.kills)
      }
    }
    if (b === player) {
      hud.lastDamage = game.time
      hud.direction = bearing(player.pos, a.pos)
      if (settings.vibrate)
        try {
          api.vibrateShort?.({ type: 'light', fail: () => {} })
        } catch {}
    }
  }
  const pause = () => {
    if (hud.page === 'playing' || hud.page === 'buy' || hud.page === 'result') {
      hud.pausedFrom = hud.page
      change('paused')
    } else reset()
  }
  const resize = () => {
    refreshSize()
    hud.resize()
    if (H >= W) pause()
    else reset()
  }
  api.onHide(() => {
    hidden = true
    audio.pause()
    pause()
  })
  api.onShow(() => {
    hidden = false
    resize()
  })
  api.onWindowResize?.(resize)
  api.setPreferredFramesPerSecond?.(60)
  const frame = () => {
    if (failed) return
    try {
      const now = Date.now(),
        elapsed = last ? Math.max(0, (now - last) / 1000) : 0
      last = now
      if (!hidden) {
        const dt = Math.min(PERF.maxDt, elapsed),
          active = hud.page === 'playing' && (game.training || match.phase === 'combat')
        const timed =
          hud.page === 'buy' || hud.page === 'result' || (hud.page === 'playing' && match.phase === 'buy')
        if (H < W && active) {
          if (!game.endAt) game.look(dt, input.state)
          lag += dt
          while (lag >= PERF.step && hud.page === 'playing') {
            lag -= PERF.step
            if (game.training) game.step(PERF.step, input.state, true)
            else match.step(PERF.step, input.state, true)
          }
          if (
            !game.training &&
            player.alive &&
            game.time >= heartbeat &&
            (player.hp < FEEDBACK.critical || game.targets.filter((b) => b.alive).length === 1)
          ) {
            audio.heartbeat()
            heartbeat = game.time + FEEDBACK.beat
          }
          frames++
          sample += elapsed
          if (sample >= 0.65) {
            hud.fps = Math.round(frames / sample)
            sample = frames = 0
          }
          view.adapt(dt)
          dirty = true
        } else if (H < W && timed) {
          match.step(elapsed, input.state)
          if (Math.ceil(match.remaining) !== displaySecond) {
            dirty = true
            displaySecond = Math.ceil(match.remaining)
          }
        }
        if (dirty) {
          const menu =
            hud.page === 'home' || hud.page === 'setup' || (hud.page === 'settings' && hud.before === 'home')
          view.render(game, active ? dt : 0, menu, active ? lag / PERF.step : 1)
          hud.draw(view.renderer)
          dirty = false
        }
      }
      requestAnimationFrame(frame)
    } catch (e) {
      fail(e)
    }
  }
  console.log('[ZeroAssault] WX 01 · WebGL 2', W, H, arena.name)
  frame()
}
try {
  boot()
} catch (e) {
  fail(e)
}
