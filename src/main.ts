import './style.css'
import { Game } from './core/game'
import { PERF } from './config/tuning'
import { Controls } from './input/pointer'
import { BRAINS, DIFFICULTIES, type Difficulty } from './config/bots'
import { View } from './world/view'
import { $,Hud } from './ui/hud'
import { brand,icon } from './ui/icons'
import { Preferences,readSettings } from './ui/settings'

function boot(){
  const settings=readSettings(),game=new Game(settings),hud=new Hud(settings),controls=new Controls(hud.root,$('#stick'),settings)
  const view=new View($<HTMLCanvasElement>('#world'),settings),overlay=$('#overlay')
  const pref=new Preferences(settings,controls,hud,()=>{if(view.renderer.getPixelRatio()!==Math.min(PERF.ratios[settings.quality],devicePixelRatio)){view.resize();paint()}})
  let mode:'home'|'active'|'paused'='home',last=0,frames=0,fps=0,sample=0,lag=0
  const portrait=matchMedia('(orientation:portrait)')
  function paint(){view.render(game,0,mode==='home');hud.draw(game,fps)}
  function freeze(){controls.active=false;controls.reset();if(document.pointerLockElement)document.exitPointerLock()}
  function home(){
    freeze();mode='home';hud.show(false);overlay.hidden=false;overlay.className='home'
    overlay.innerHTML=`<div class="safe homeIn"><div class="mast">${brand} ZERO ASSAULT</div><div class="hero"><h1>零点突击</h1><span class="micro">HARBOR OPERATIONS &nbsp; / &nbsp; 06</span></div><div class="actions"><button id="match" class="primary">${icon('play')} 开始对战 ${icon('arrow')}</button><button id="train" class="secondary">${icon('aim')} 训练场</button><button id="prefs" class="secondary">${icon('settings')} 设置</button></div><div class="location">${icon('pin')}废弃港口 <small>PORT 06 &nbsp; / &nbsp; 18:42</small></div></div>`
    $('#train').onclick=()=>{game.train();view.marks.clear();hud.lastHit=-99;go();hud.toast('左侧移动 · 右侧转向 · 按住开火键可拖动瞄准')}
    $('#match').onclick=setup;$('#prefs').onclick=()=>pref.show(home);paint()
  }
  let level:Difficulty='medium',count=3
  function setup(){
    overlay.className='shade';overlay.hidden=false
    overlay.innerHTML=`<section class="sheet setup"><header><button class="minimal" id="back">${icon('back')}</button><h2>对局设置</h2><small>废弃港口</small></header>
    <label>对手难度</label><div class="options">${DIFFICULTIES.map(d=>`<button data-level="${d}" class="${level===d?'selected':''}">${BRAINS[d].name}</button>`).join('')}</div>
    <label>对手人数</label><div class="options">${[1,2,3,4,5].map(n=>`<button data-count="${n}" class="${count===n?'selected':''}">${n}</button>`).join('')}</div>
    <p>${level==='easy'?'较慢反应，单人轮流开火':level==='medium'?'听声搜索，利用掩体，双人交叉火力':'共享敌情，侧翼包抄，最多三人同时开火'}</p><button class="primary" id="deploy">开始游戏 ${icon('arrow')}</button></section>`
    $('#back').onclick=home;$('#deploy').onclick=()=>{game.duel(level,count);view.marks.clear();hud.lastHit=-99;go()}
    overlay.querySelectorAll<HTMLElement>('[data-level]').forEach(el=>el.onclick=()=>{level=el.dataset.level as Difficulty;setup()})
    overlay.querySelectorAll<HTMLElement>('[data-count]').forEach(el=>el.onclick=()=>{count=+el.dataset.count!;setup()})
  }
  game.onEnd=win=>{
    freeze();mode='home';hud.show(false);overlay.hidden=false;overlay.className='shade'
    overlay.innerHTML=`<section class="sheet setup"><h2>${win?'任务完成':'行动失败'}</h2><p>击杀 ${game.stats.kills}　伤害 ${game.stats.damage}</p><div class="actions"><button id="again" class="primary">再来一局</button><button class="sub" id="home">主菜单</button></div></section>`
    $('#again').onclick=setup;$('#home').onclick=home
  }
  function go(){
    mode='active';overlay.hidden=true;hud.show(true);controls.reset();controls.active=true;last=performance.now();lag=0;paint()
    if(portrait.matches||document.hidden)pause()
  }
  function pause(scoreboard=false){
    if(mode==='home'||controls.editing)return
    mode='paused';freeze();hud.show(false);overlay.hidden=false;overlay.className='shade'
    const s=game.stats
    overlay.innerHTML=`<section class="sheet"><header><h2>${scoreboard?'训练数据':'行动暂停'}</h2><small>废弃港口 / ${game.training?'训练场':BRAINS[level].name+' · 1 对 '+count}</small></header><p>射击 ${s.shots} &nbsp; · &nbsp; 命中 ${s.hits} &nbsp; · &nbsp; 爆头 ${s.heads} &nbsp; · &nbsp; 伤害 ${s.damage}</p><div class="actions"><button class="primary" id="resume">${icon('play')} 继续行动</button><button class="sub" id="prefs">${icon('settings')} 设置</button><button class="sub" id="home">主菜单</button></div></section>`
    $('#resume').onclick=go;$('#home').onclick=home;$('#prefs').onclick=()=>pref.show(()=>pause(scoreboard))
  }
  controls.onMenu=a=>{if(a==='pause'||a==='scores')pause(a==='scores')}
  game.onShot=s=>{view.shot(game,s);hud.shot(game,s)}
  function interrupt(){if(mode==='active')pause();else controls.reset()}
  window.addEventListener('blur',interrupt);window.addEventListener('pagehide',interrupt)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
  window.addEventListener('resize',()=>{if(portrait.matches)interrupt();if(mode!=='active')paint()})
  portrait.addEventListener('change',e=>{if(e.matches)interrupt()})
  view.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();interrupt();hud.toast('图形上下文中断，已暂停')})
  view.renderer.domElement.addEventListener('webglcontextrestored',paint)
  function loop(t:number){
    requestAnimationFrame(loop)
    if(mode!=='active'||document.hidden||portrait.matches)return
    const dt=Math.min(PERF.maxDt,Math.max(0,t-last)/1000);last=t;lag+=dt
    while(lag>=PERF.step&&mode==='active'){game.step(PERF.step,controls.state);lag-=PERF.step}
    if(t-sample>=600){fps=Math.round(frames*1000/(t-sample));frames=0;sample=t}frames++
    view.render(game,dt);hud.draw(game,fps)
  }
  if(import.meta.env.DEV)Object.assign(window,{qa:{game,controls,view,hud,mode:()=>mode}})
  home();requestAnimationFrame(loop)
}
try{boot()}catch(err){console.error(err);$('#error').hidden=false;$('#error').textContent='图形初始化失败，请启用 WebGL 2 并更新浏览器：'+String(err)}
