export const DIFFICULTIES=['easy','medium','hard'] as const
export type Difficulty=typeof DIFFICULTIES[number]
export const BRAINS={
  easy:{name:'简单',delay:1.1,compensate:.08,aimError:3.55,cap:1,head:.025,cover:.07,pace:.61,turn:2.9,burst:2,rest:.52,share:false,flank:false},
  medium:{name:'中等',delay:.7,compensate:.38,aimError:1.8,cap:2,head:.12,cover:.53,pace:.76,turn:4.2,burst:3,rest:.35,share:false,flank:false},
  hard:{name:'困难',delay:.4,compensate:.83,aimError:.79,cap:3,head:.28,cover:.87,pace:.87,turn:6.8,burst:5,rest:.26,share:true,flank:true}
}
export const SENSE={fov:100,range:40,shot:40,run:15,lowHp:32,sample:1/12,contact:5.5,search:2.6,stuck:2,stuckRadius:.5,snap:.34,hearingMark:2.1,sightMark:.32,report:.7,preAim:9,walkNoise:.35,fireWindow:.19}
export const callsigns=['赤潮','引线','砂砾','夜鸮','铜锈']
export const circuits=[
  [[-7,-25],[-6,-11],[-1,1],[0,18],[0,26]],
  [[-12,-19],[-13,-6],[-13,6],[-13,20],[-4,25]],
  [[10,-21],[14,-12],[13,6],[14,20],[5,25]],
  [[-12,-13],[-7,-8],[-4,-1],[-6,13],[3,25]],
  [[10,-22],[12,-8],[6.8,-7],[3,8],[2,20]]
]
export const profiles=(round:number,difficulty:Difficulty,i:number)=>round===1?'pistol':round<=3?'smg':difficulty==='hard'&&i===0?'sniper':'rifle'
