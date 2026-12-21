export const BODY={ hp:100,radius:.31,height:1.84,eye:1.62,duckHeight:1.22,duckEye:1.03,speed:5.65,walk:.46,crouch:.38,jump:5.4,gravity:15,step:.16,acceleration:35,brake:46,airControl:6,eyeRate:14 }
export const AIM={ fov:68,aimFov:48,zoom:[28,12],range:100,stop:.15,settle:.19,recenter:10,adsTime:.16,swap:.32,assistRadius:.065,slow:.62,autoDelay:.2,sway:.23,walk:1.45,run:3.6,air:6,duck:.58,aim:.52,coneGrowth:.065,head:4,torso:1,limb:.6,armor:.75,back:100,backArc:.45,knifeReach:2.15 }
export const INPUT={ stick:47,dead:.075,touch:2.18,mouse:.0024,gyro:.82,pitchLimit:1.46 }
export const PERF={ step:1/90,maxDt:.1,near:.038,far:420,ratios:[1,1.45,2],holes:[36,80,130],traces:20,traceLife:.083,hitLife:.22,flashLife:.09 }
export const GUNS=['pistol','smg','rifle','sniper','knife'] as const
export type Gun=typeof GUNS[number]
export interface Spec{ name:string; label:string; cost:number; damage:number; rpm:number; clip:number; reserve:number; reload:number; speed:number; scatter:number; kick:number; pattern:number[] }
// 前几个弹点向上，随后按每枪的固定增量左右摆动（角度制）。
export const specs:Record<Gun,Spec>={
  knife:{name:'短刀',label:'短刀',cost:0,damage:40,rpm:90,clip:0,reserve:0,reload:0,speed:1,scatter:0,kick:0,pattern:[0]},
  pistol:{name:'蜂鸟手枪',label:'蜂鸟',cost:0,damage:28,rpm:400,clip:12,reserve:48,reload:1.6,speed:.95,scatter:.22,kick:.94,pattern:[0,0,.15,.27,-.32,-.43,-.21,.42,.51]},
  smg:{name:'蝰蛇冲锋枪',label:'蝰蛇',cost:1200,damage:26,rpm:800,clip:30,reserve:90,reload:2,speed:.92,scatter:.34,kick:.52,pattern:[0,0,0,-.16,-.3,-.26,.37,.52,.43,.28,-.42,-.54,-.36]},
  rifle:{name:'游隼步枪',label:'游隼',cost:2700,damage:35,rpm:600,clip:30,reserve:90,reload:2.4,speed:.88,scatter:.16,kick:.82,pattern:[0,0,.08,.18,.29,.41,-.51,-.57,-.64,-.4,.42,.65,.49]},
  sniper:{name:'长夜狙击枪',label:'长夜',cost:4500,damage:140,rpm:40,clip:5,reserve:20,reload:3.2,speed:.80,scatter:2.8,kick:3.7,pattern:[0,.1,-.2]}
}
export type Placement={x:number;y:number;scale:number;opacity:number}
export const defaults={hip:1,zoom:.72,volume:.6,quality:1,assist:true,auto:false,gyro:false,vibrate:true,debug:false,layout:{} as Record<string,Placement>}
export type Settings=typeof defaults
export const clamp=(n:number,min=0,max=1)=>Math.min(max,Math.max(min,n))
export const RAD=Math.PI/180
