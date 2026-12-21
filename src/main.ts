import './style.css'
import './ui/match.css'
import { Game } from './core/game'
import { Sound } from './audio/sound'
import { Feedback } from './ui/feedback'
import { PERF } from './config/tuning'
import { Controls } from './input/pointer'
import { BRAINS, DIFFICULTIES, type Difficulty } from './config/bots'
import { RULES, duration } from './config/rules'
import { Match, clock } from './match/match'
import { MatchScreens } from './ui/matchScreens'
import { View } from './world/view'
import { $, Hud } from './ui/hud'
import { brand, icon } from './ui/icons'
import { Preferences, readSettings } from './ui/settings'
import { arena, arenas, selectArena, type ArenaId } from './config/arenas'
import './ui/arenas.css'

function boot() {
  // Leave the public hosting badge its own space. Other deployments keep the original layout.
  if (location.hostname.endsWith('.deed.page')) document.documentElement.classList.add('hosted')
  const mapKey = 'zero-assault-map'
  const requested = new URLSearchParams(location.search).get('map')
  let saved: string | null = null
  try {
    saved = localStorage.getItem(mapKey)
  } catch {}
  selectArena((requested ?? saved) === 'canyon' ? 'canyon' : 'port')
  const settings = readSettings(),
    game = new Game(settings),
    hud = new Hud(settings),
    controls = new Controls(hud.root, $('#stick'), settings)
  const view = new View($<HTMLCanvasElement>('#world'), settings),
    overlay = $('#overlay')
  const audio = new Sound(settings, game.player),
    feedback = new Feedback(game, audio)
  const match = new Match(game),
    screens = new MatchScreens(
      match,
      home,
      startMatch,
      () => pause(),
      () => go(),
    )
  const pref = new Preferences(settings, controls, hud, () => {
    audio.refresh()
    if (view.renderer.getPixelRatio() !== Math.min(PERF.ratios[settings.quality], devicePixelRatio)) {
      view.resize()
      paint()
    }
  })
  let mode: 'home' | 'active' | 'paused' | 'report' = 'home',
    last = 0,
    frames = 0,
    fps = 0,
    sample = 0,
    lag = 0
  let level: Difficulty = 'medium',
    count = 3,
    shopOpen = false
  const portrait = matchMedia('(orientation:portrait)')
  function paint() {
    view.render(game, 0, mode === 'home')
    hud.draw(game, fps, match)
  }
  function freeze() {
    game.utility.cancel()
    game.resetLook()
    pref.feel.training(false)
    $('#toast').hidden = true
    controls.active = false
    controls.reset()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  function mapButtons() {
    return `<div class="mapSwitch" aria-label="选择地图">${Object.values(arenas)
      .map(
        (a, i) =>
          `<button class="${arena === a ? 'selected' : ''}" aria-pressed="${arena === a}" data-map="${a.id}"><i>0${i + 1}</i>${a.name}${a.id === 'canyon' ? '<small>NEW</small>' : ''}</button>`,
      )
      .join('')}</div>`
  }
  function wireMaps(refresh: () => void) {
    overlay.querySelectorAll<HTMLElement>('[data-map]').forEach(
      (el) =>
        (el.onclick = () => {
          const id = el.dataset.map as ArenaId
          if (id === arena.id) return
          selectArena(id)
          game.train()
          resetField()
          try {
            localStorage.setItem(mapKey, id)
          } catch {}
          try {
            const url = new URL(location.href)
            if (url.searchParams.has('map')) {
              url.searchParams.set('map', id)
              history.replaceState(null, '', url)
            }
          } catch {}
          refresh()
          if (refresh !== home) paint()
        }),
    )
  }
  function home() {
    freeze()
    audio.pause()
    mode = 'home'
    match.phase = 'idle'
    shopOpen = false
    hud.show(false)
    overlay.hidden = false
    overlay.className = 'home'
    $('#toast').hidden = true
    overlay.innerHTML = `<div class="safe homeIn"><div class="mast">${brand} ZERO ASSAULT</div><div class="hero"><h1>零点突击</h1><span class="micro">${arena.tag} &nbsp; / &nbsp; ${arena.code}</span></div>${mapButtons()}<div class="actions"><button id="match" class="primary">${icon('play')} 开始对战 ${icon('arrow')}</button><button id="train" class="secondary">${icon('aim')} 训练场</button><button id="prefs" class="secondary">${icon('settings')} 设置</button></div><div class="location">${icon('pin')}${arena.name} <small>${arena.code} &nbsp; / &nbsp; ${arena.time}</small></div></div>`
    wireMaps(home)
    $('#train').onclick = () => {
      audio.unlock()
      game.train()
      resetField()
      go()
      hud.toast('左侧移动 · 右侧转向 · 按住开火键可拖动瞄准')
    }
    $('#match').onclick = setup
    $('#prefs').onclick = () => pref.show(home)
    paint()
  }
  function setup() {
    overlay.className = 'shade'
    overlay.hidden = false
    overlay.innerHTML = `<section class="sheet setup"><header><button class="minimal" id="back">${icon('back')}</button><h2>对局设置</h2><small>先赢 ${RULES.goal} 回合 / ${clock(duration(count))}</small></header>
    ${mapButtons()}<label>对手难度</label><div class="options">${DIFFICULTIES.map((d) => `<button data-level="${d}" class="${level === d ? 'selected' : ''}">${BRAINS[d].name}</button>`).join('')}</div>
    <label>对手人数</label><div class="options">${[1, 2, 3, 4, 5].map((n) => `<button data-count="${n}" class="${count === n ? 'selected' : ''}">${n}</button>`).join('')}</div>
    <p>${level === 'easy' ? '较慢反应，单人轮流开火' : level === 'medium' ? '听声搜索，利用掩体，双人交叉火力' : '共享敌情，侧翼包抄，最多三人同时开火'}</p><button class="primary" id="deploy">开始游戏 ${icon('arrow')}</button></section>`
    wireMaps(setup)
    $('#back').onclick = home
    $('#deploy').onclick = startMatch
    overlay.querySelectorAll<HTMLElement>('[data-level]').forEach(
      (el) =>
        (el.onclick = () => {
          level = el.dataset.level as Difficulty
          setup()
        }),
    )
    overlay.querySelectorAll<HTMLElement>('[data-count]').forEach(
      (el) =>
        (el.onclick = () => {
          count = +el.dataset.count!
          setup()
        }),
    )
  }
  function resetField() {
    view.marks.clear()
    view.effects.clear()
    feedback.reset()
    hud.lastHit = -99
    $('#toast').hidden = true
  }
  function startMatch() {
    audio.unlock()
    match.start(level, count)
  }
  function shop() {
    freeze()
    shopOpen = true
    hud.show(false)
    screens.shop()
  }
  match.onChange = (phase) => {
    if (phase === 'buy') {
      resetField()
      go()
      if (!portrait.matches && !document.hidden) shop()
    }
    if (phase === 'combat') {
      go()
      hud.toast('行动开始 · 全歼对手')
    }
    if (phase === 'settle') {
      audio.result(match.won)
      freeze()
      hud.show(false)
      screens.settle()
    }
    if (phase === 'report') {
      freeze()
      mode = 'report'
      hud.show(false)
      screens.report()
    }
  }
  function go() {
    mode = 'active'
    shopOpen = false
    overlay.hidden = true
    hud.show(true)
    pref.feel.training(game.training)
    game.player.origin(game.previousEye)
    controls.reset()
    controls.active = true
    last = performance.now()
    lag = 0
    sample = last
    frames = 0
    paint()
    if (portrait.matches || document.hidden) pause()
  }
  function pause(scoreboard = false) {
    if (mode === 'home' || mode === 'report' || controls.editing) return
    mode = 'paused'
    audio.pause()
    freeze()
    hud.show(false)
    overlay.hidden = false
    overlay.className = 'shade'
    const s = game.stats
    overlay.innerHTML = `<section class="sheet"><header><h2>${scoreboard ? '即时战绩' : '行动暂停'}</h2><small>${arena.name} / ${game.training ? '训练场' : BRAINS[level].name + ' · 1 对 ' + count}</small></header>
    ${game.training ? '' : `<div class="staff">第 ${match.round} 回合　${match.wins} : ${match.losses}　·　余额 $${match.money}　·　累计击杀 ${match.total.kills + (match.phase === 'settle' ? 0 : s.kills)}</div>`}
    <p>本轮击杀 ${s.kills}　射击 ${s.shots}　命中 ${s.hits}　爆头 ${s.heads}　伤害 ${s.damage}</p><div class="actions"><button class="primary" id="resume">${icon('play')} 继续行动</button><button class="sub" id="prefs">${icon('settings')} 设置</button><button class="sub" id="home">主菜单</button></div></section>`
    $('#resume').onclick = () => {
      audio.unlock()
      const buying = shopOpen
      go()
      if (buying) shop()
      else if (match.phase === 'settle') {
        freeze()
        hud.show(false)
        screens.settle()
      }
    }
    $('#home').onclick = home
    $('#prefs').onclick = () => pref.show(() => pause(scoreboard))
  }
  controls.onMenu = (a) => {
    if (a === 'pause' || a === 'scores') pause(a === 'scores')
    else if (a === 'shop' && match.phase === 'buy') shop()
    else if (game.training || match.phase === 'combat') game.throwable(a)
  }
  game.onShot = (s) => {
    view.shot(game, s)
    hud.shot(game, s)
    audio.shot(s.who)
  }
  game.onReload = (b) => audio.reload(b)
  game.onSound = (s) => {
    if (s.type === 'run') audio.step(s.id === 0 ? game.player.pos : s.pos)
  }
  game.onBlast = (kind, pos) => {
    audio.blast(kind, pos)
    view.effects.blast(kind, pos)
  }
  function interrupt() {
    if (mode === 'active') pause()
    else controls.reset()
  }
  window.addEventListener('blur', interrupt)
  window.addEventListener('pagehide', interrupt)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt()
  })
  window.addEventListener('resize', () => {
    if (portrait.matches) interrupt()
    paint()
  })
  portrait.addEventListener('change', (e) => {
    if (e.matches) interrupt()
  })
  view.renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    interrupt()
    hud.toast('图形上下文中断，已暂停')
  })
  view.renderer.domElement.addEventListener('webglcontextrestored', paint)
  function loop(t: number) {
    requestAnimationFrame(loop)
    if (mode !== 'active' || document.hidden || portrait.matches) return
    const elapsed = Math.max(0, t - last) / 1000,
      dt = Math.min(PERF.maxDt, elapsed)
    last = t
    // Frozen phases are timer driven: don't render an identical 3D frame behind the shop.
    if (!game.training && (match.phase === 'buy' || match.phase === 'settle')) {
      match.step(elapsed, controls.state)
      screens.tick()
      if (!shopOpen && match.phase === 'buy') hud.draw(game, fps, match)
      return
    }
    if (!game.endAt) game.look(elapsed, controls.state)
    lag += dt
    while (lag >= PERF.step && mode === 'active') {
      if (game.training) game.step(PERF.step, controls.state, true)
      else match.step(PERF.step, controls.state, true)
      lag -= PERF.step
      if (!game.training && match.phase !== 'combat') break
    }
    if (t - sample >= 600) {
      fps = Math.round((frames * 1000) / (t - sample))
      frames = 0
      sample = t
    }
    frames++
    view.adapt(elapsed)
    view.render(game, dt, false, lag / PERF.step)
    hud.draw(game, fps, match)
    if (game.training) pref.feel.update(game, fps)
    feedback.draw()
  }
  if (import.meta.env.DEV)
    Object.assign(window, { qa: { game, match, controls, view, hud, audio, feedback, mode: () => mode } })
  home()
  requestAnimationFrame(loop)
}
try {
  boot()
} catch (err) {
  console.error(err)
  $('#error').hidden = false
  $('#error').textContent = '图形初始化失败，请启用 WebGL 2 并更新浏览器：' + String(err)
}
