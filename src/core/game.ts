import {Vector3 as V} from 'three'
import {PORT} from '../config/port'
import {AIM,BODY,INPUT,GUNS,clamp,type Gun,type Settings} from '../config/tuning'
import {Fighter,cast,damage,scatter,type Hit} from './combat'
import {hasSight} from './space'

export type Action='jump'|'crouch'|'reload'|'aim'|'fireL'|'fireR'|Gun
export type Intent={x:number;y:number;dx:number;dy:number;fire:boolean;actions:Action[]}
export function blank():Intent{return {x:0,y:0,dx:0,dy:0,fire:false,actions:[]}}
export type Shot={who:Fighter;start:V;hit:Hit;amount:number;killed:boolean}
export function score(){return {kills:0,shots:0,hits:0,damage:0,heads:0}}
export class Game{
  player=new Fighter(0,'你'); targets:Fighter[]=[];time=0;stats=score();crouch=false
  onShot=(_s:Shot)=>{};onReload=(_f:Fighter)=>{}
  constructor(public settings:Settings){this.train()}
  train(){
    this.time=0;this.stats=score();this.crouch=false
    const p=this.player;p.spawn(...PORT.player,0);p.arm([...GUNS]);p.gun='rifle'
    this.targets=PORT.targets.map(([x,z],i)=>{const b=new Fighter(i+1,`靶 ${i+1}`);b.spawn(x,z,Math.PI,i===7?2.8:0);return b})
  }
  sees(a:V,b:V){return hasSight(a,b)}
  assist(){
    const p=this.player,s=this.settings
    if(!s.assist&&!s.auto)return 1
    const o=p.origin(),d=p.direction();let slow=1
    if(s.assist){
      const target=new V()
      for(const b of this.targets){
        if(!b.alive)continue
        target.copy(b.pos);target.y+=b.eye*.83
        const range=o.distanceTo(target),dot=d.dot(target.clone().sub(o))/range
        if(dot>Math.cos(AIM.assistRadius+.28/range)&&this.sees(o,target)){slow=AIM.slow;break}
      }
    }
    return slow
  }
  shoot(f:Fighter,targets:Fighter[]){
    const d=scatter(f,new V()),o=f.origin()
    const reload=f.reload
    if(!f.fire()){if(!reload&&f.reload)this.onReload(f);return}
    const hit=cast(o,d,targets,f.gun==='knife'?AIM.knifeReach:AIM.range)
    const b=targets.find(t=>t.id===hit.id),amount=b?damage(f.gun,b,hit.part,d):0
    if(f===this.player){this.stats.shots++;if(b){this.stats.hits++;this.stats.damage+=amount;if(hit.part==='head')this.stats.heads++}}
    this.onShot({who:f,start:o,hit,amount,killed:false})
  }
  step(dt:number,input:Intent){
    this.time+=dt
    this.targets.forEach((b,i)=>{const [x,,amp,freq]=PORT.targets[i];b.pos.x=x+amp*Math.sin(this.time*freq)})
    const p=this.player,s=this.settings;let jump=false,tap=false
    for(const act of input.actions){
      switch(act){
        case 'jump':jump=true;this.crouch=false;break
        case 'crouch':this.crouch=!this.crouch;break
        case 'aim':p.aim();break
        case 'reload':if(p.load())this.onReload(p);break
        case 'fireL':case 'fireR':tap=true;break
        default:p.switchTo(act)
      }
    }
    input.actions.length=0
    if(input.dx||input.dy){
      const sens=(p.scope?s.zoom*p.fov/AIM.fov:s.hip)*this.assist()
      p.yaw+=input.dx*sens;p.pitch=clamp(p.pitch-input.dy*sens,-INPUT.pitchLimit,INPUT.pitchLimit);input.dx=input.dy=0
    }
    const speed=BODY.speed*p.spec.speed*(this.crouch?BODY.crouch:p.scope?.65:1)
    const c=Math.cos(p.yaw),si=Math.sin(p.yaw)
    p.step(dt,(input.x*c+input.y*si)*speed,(input.x*si-input.y*c)*speed,jump,this.crouch)
    p.tick(dt,true)
    if(s.auto){
      const o=p.origin(),hit=cast(o,p.direction(),this.targets,p.gun==='knife'?AIM.knifeReach:AIM.range)
      if(hit.id>=0&&this.sees(o,hit.point)){p.readyAim=p.aimId===hit.id?p.readyAim+dt:dt;p.aimId=hit.id}else p.readyAim=0
    }else p.readyAim=0
    if(tap||input.fire||p.readyAim>=AIM.autoDelay)this.shoot(p,this.targets)
  }
}
