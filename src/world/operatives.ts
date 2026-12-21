import * as T from 'three'
import { AIM, BODY, GUNS, specs, type Gun } from '../config/tuning'
import type { Fighter } from '../core/combat'

// Local metres, +Y up, -Z forward. All members of the squad share one pool of
// instanced rigid parts. Even both sides of a pair of limbs use the same batch.
const black = 0x111824, graphite = 0x233043, cloth = 0x384a60, slate = 0x61768b
const red = 0xd62f24, hot = 0xff5024, flame = 0xff832e, bone = 0xffefd2
const lens = 0x103950, glass = 0x30bccc, ice = 0xa1ffff
const codes = [0xfff1ca,0x40ffee,0xffcf24,0x96b2ff,0xb4ff58]
const smooth = T.MathUtils.smoothstep, mix = T.MathUtils.lerp
const down = new T.Vector3(0,-1,0)
const teamSize = 5

type Point = [number,number,number]

/** Coalesce flat facets with per-face paint instead of groups or material slots. */
class Builder {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private rgb = new T.Color()

  face(color: number, points: Point[], shade = 1) {
    const first = this.positions.length/3
    const c = this.rgb.setHex(color).multiplyScalar(shade)
    for (const pt of points) {
      this.positions.push(...pt)
      this.colors.push(c.r,c.g,c.b)
    }
    for (let i = 2; i < points.length; i++) this.indices.push(first,first+i-1,first+i)
  }

  // Octagonal cross sections with independent top taper and shear; zero bevel
  // gives simple four-sided hardware. Rings wind CCW looking down from +Y.
  block(color: number, x: number, y: number, z: number, w: number, h: number, d: number,
        bevel = 0, taper = 1, dx = 0, dz = 0, trim = color) {
    const a = w/2, b = d/2, k = Math.min(a*.96,b*.96,bevel)
    const path = k ? [[-a+k,b],[a-k,b],[a,b-k],[a,-b+k],[a-k,-b],[-a+k,-b],[-a,-b+k],[-a,b-k]]
      : [[-a,b],[a,b],[a,-b],[-a,-b]]
    const lo: Point[] = path.map(([u,v]) => [x+u-dx/2,y-h/2,z+v-dz/2])
    const hi: Point[] = path.map(([u,v]) => [x+u*taper+dx/2,y+h/2,z+v*taper+dz/2])
    for (let i = 0; i < path.length; i++) {
      const j = (i+1)%path.length
      this.face(k && i%2 ? trim : color,[lo[i],lo[j],hi[j],hi[i]])
    }
    this.face(hi.length === 8 ? trim : color,hi)
    this.face(color,lo.reverse(),.77)
  }

  tube(color: number, x: number, y: number, z: number, r: number, depth: number, r2 = r) {
    const ring = (rad: number, at: number) => Array.from({ length: 8 },(_,i): Point => {
      const a = (i+.5)*Math.PI/4
      return [x+rad*Math.cos(a),y+rad*Math.sin(a),at]
    })
    const front = ring(r,z-depth/2), back = ring(r2,z+depth/2)
    for (let i = 0; i < 8; i++) {
      const j = (i+1)%8
      this.face(color,[front[i],front[j],back[j],back[i]])
    }
    this.face(color,front.reverse())
    this.face(color,back)
  }

  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
}

// The origin is the hip joint, 0.82 m above the soles. Clear gaps between the
// red plates reveal a charcoal carrier, with bold light/dark breaks at range.
function carrier() {
  const b = new Builder()
  b.block(graphite,0,.04,0,.42,.22,.32,.06,1.06)
  b.block(cloth,0,.334,0,.376,.56,.276,.058,1.29,0,-.017)
  b.block(red,0,.4,-.035,.452,.389,.328,.068,1.12,0,-.023,hot)
  b.block(black,0,.605,0,.34,.115,.292,.064,.88)
  b.block(hot,0,.438,-.18,.338,.23,.107,.03,1.21,0,-.034,flame)
  b.block(black,0,.428,-.242,.05,.197,.026,0,1,0,-.027)
  b.block(graphite,0,.133,-.002,.47,.112,.351,.058)
  b.block(slate,0,.134,-.181,.118,.073,.033)
  b.block(black,0,.134,-.201,.062,.038,.013)
  for (const s of [-1,1]) {
    b.block(graphite,s*.198,.489,-.171,.063,.239,.086,.015,1,-s*.062,0)
    b.block(bone,s*.193,.499,-.217,.05,.036,.009,0,1,-s*.01)
    b.block(black,s*.215,.119,.002,.108,.147,.239,.024)
    b.block(red,s*.215,.14,-.119,.088,.058,.029)
    for (const x of [.066,.166]) {
      b.block(graphite,s*x,.257,-.198,.086,.151,.088,.011,.96)
      b.block(cloth,s*x,.3,-.202,.091,.053,.105,.012)
      b.block(flame,s*x,.311,-.256,.046,.014,.006)
    }
  }
  // Rear plate, radio pack, twin reflective rescue bars and a utility pull loop.
  b.block(graphite,0,.39,.171,.378,.39,.141,.039,1.03)
  b.block(hot,0,.403,.237,.313,.306,.07,.021,.94)
  for (const s of [-1,1]) b.block(bone,s*.063,.411,.276,.122,.032,.009,0,1,s*.038)
  b.block(black,0,.558,.212,.176,.043,.061,.018)
  b.block(slate,-.171,.496,.201,.077,.154,.075,.02)
  b.block(black,-.171,.622,.201,.016,.126,.016)
  return b.finish()
}

// Seat at y=1.62. A dark wraparound window, knife-bright brow and vented mask
// keep the face distinct against both sunlit containers and shadowed doorways.
function helmet() {
  const b = new Builder()
  b.block(black,0,-.039,0,.294,.263,.286,.075,1.09)
  b.block(graphite,0,.033,-.04,.33,.153,.305,.062,1.07)
  b.block(lens,0,.018,-.16,.291,.094,.105,.049,1.09,0,0,glass)
  b.block(glass,0,.028,-.214,.217,.046,.013,0,1.18)
  b.block(ice,0,.043,-.222,.211,.012,.005)
  b.block(black,0,-.076,-.156,.136,.109,.112,.028,.87,0,-.025)
  b.block(slate,0,-.082,-.217,.085,.073,.028,.012,.87,0,-.009)
  for (let i = 0; i < 3; i++) b.block(black,0,-.1+.018*i,-.234,.066,.009,.012)
  for (const s of [-1,1]) {
    b.block(red,s*.104,-.069,-.115,.082,.127,.139,.031,.92,s*.04,-.014,hot)
    b.block(black,s*.17,.016,.016,.062,.161,.15,.021,.9)
    b.block(hot,s*.193,.029,.019,.04,.107,.108,.019)
  }
  b.block(hot,0,.123,.005,.389,.161,.391,.089,.79,0,.025,flame)
  b.block(red,0,.089,-.033,.404,.053,.409,.085,1,0,.004,hot)
  b.block(black,0,.068,-.15,.334,.028,.177,.036)
  b.block(graphite,0,.201,.001,.24,.037,.28,.045,.8)
  b.block(black,0,.137,.186,.154,.048,.04)
  return b.finish()
}

// Per-operator helmet stripe, unit pips and attachments give five readable
// profiles without cloning the expensive base body or changing its silhouette.
function insignia(index: number) {
  const b = new Builder(), color = codes[index]
  b.block(color,0,.135,-.184,.077,.111,.048,0,.89,0,.055)
  b.block(color,0,.216,0,.069,.013,.26)
  b.block(color,0,.139,.209,.112,.027,.009)
  if (index === 0) {
    b.block(black,0,.152,-.174,.131,.068,.059,.013,1,0,.029)
    b.block(color,0,.153,-.209,.078,.038,.019)
  } else if (index === 1) {
    b.block(graphite,-.197,.079,-.035,.063,.089,.2,.016)
    b.tube(color,-.198,.084,-.143,.031,.037)
  } else if (index === 2) {
    for (const s of [-1,1]) b.block(color,s*.108,.134,-.169,.037,.111,.041,0,1,-s*.015,.05)
  } else if (index === 3) {
    b.block(graphite,0,.114,-.193,.193,.062,.069,.019)
    for (const s of [-1,1]) b.tube(color,s*.049,.118,-.23,.026,.02)
  } else {
    b.block(black,.179,.136,.019,.061,.137,.148,.012)
    b.block(color,.183,.145,.019,.066,.031,.14)
    b.block(graphite,.188,.219,.046,.014,.078,.014)
  }
  return b.finish()
}

// Vertical limb meshes run from y=0 at the parent towards y=-1. Their length
// is set from the animated joint distance; cuffs overlap the next segment.
function limb(which: 'thigh'|'shin'|'boot'|'sleeve'|'bracer') {
  const b = new Builder()
  if (which === 'thigh') {
    b.block(cloth,0,-.48,0,.166,1.2,.19,.037,1.25,0,0,graphite)
    b.block(black,0,-.44,0,.218,.166,.232,.032)
    b.block(graphite,0,-.49,-.117,.156,.448,.071,.024)
    b.block(red,0,-.354,-.154,.137,.114,.02)
  } else if (which === 'shin') {
    b.block(graphite,0,-.51,0,.141,1.04,.151,.033,1.21,0,0,cloth)
    b.block(black,0,-.068,-.06,.195,.59,.163,.049,1.02)
    b.block(slate,0,-.048,-.137,.127,.337,.046,.019,1.14)
    b.block(hot,0,-.076,-.164,.114,.102,.011)
    b.block(black,0,-.843,0,.159,.244,.18,.026)
  } else if (which === 'boot') {
    b.block(black,0,.038,-.049,.179,.076,.299,.042)
    b.block(graphite,0,.102,-.049,.174,.115,.286,.042,.89,0,.025,cloth)
    b.block(black,0,.091,-.157,.173,.068,.084,.021,.91)
    b.block(slate,0,.15,-.093,.123,.027,.063)
  } else if (which === 'sleeve') {
    b.block(graphite,0,-.54,0,.146,1.08,.167,.032,1.12,0,0,cloth)
    b.block(red,0,-.135,0,.207,.68,.213,.039,.89,0,0,hot)
    b.block(hot,0,.14,0,.186,.243,.201,.043,.83,0,0,flame)
    b.block(bone,0,-.274,0,.211,.097,.217,.042)
    b.block(black,0,-.961,0,.167,.342,.18,.037)
  } else {
    b.block(cloth,0,-.48,0,.117,1.05,.125,.024,1.22,0,0,graphite)
    b.block(black,0,-.52,0,.133,.609,.145,.032,1.14)
    b.block(red,0,-.45,0,.145,.284,.159,.033,1.04,0,0,hot)
    b.block(black,0,-.974,0,.14,.388,.145,.037,.87)
    b.block(graphite,0,-.984,-.022,.129,.282,.132,.034)
  }
  return b.finish()
}

const muzzleZ: Record<Gun,number> = { knife: -.31, pistol: -.212, smg: -.433, rifle: -.642, sniper: -.91 }
const graspZ: Record<Gun,number> = { knife: -.04, pistol: -.054, smg: -.215, rifle: -.28, sniper: -.311 }

// Reduced third-person weapons: one batch per equipped type, independent of the
// first-person assets and with bore lengths shared by the flash attachment.
function firearm(gun: Gun) {
  const b = new Builder(), z = muzzleZ[gun]
  b.block(black,0,-.026,0,.053,.161,.076,.011,.94,0,-.026)
  if (gun === 'knife') {
    b.block(hot,0,.046,-.046,.056,.156,.032,.009)
    b.block(slate,0,.046,-.156,.022,.062,.201,0,.94,0,.011)
    b.face(bone,[[0,.07,z],[0,.086,-.244],[0,.013,-.224]])
    b.face(bone,[[0,.013,-.224],[0,.086,-.244],[0,.07,z]])
  } else if (gun === 'pistol') {
    b.block(graphite,0,.051,-.08,.056,.078,.249,.009)
    b.block(slate,0,.075,-.111,.06,.047,.186,.007)
    b.block(flame,0,.075,-.175,.064,.041,.034)
    b.block(black,0,.101,.017,.054,.02,.025)
    b.tube(black,0,.059,z+.012,.02,.032)
  } else {
    const short = gun === 'smg', scoped = gun === 'sniper'
    const front = short ? -.31 : scoped ? -.562 : -.455
    b.block(black,0,.029,.147,.077,.113,.214,.013)
    b.block(graphite,0,.04,front/2+.028,.092,.124,.056-front,.013,1,0,0,slate)
    b.block(black,0,.107,-.09,.074,.027,.305,.007)
    b.block(graphite,0,-.058,-.125,.059,short ? .221 : .182,.095,.009,1,0,.044)
    b.block(red,0,-.131,-.139,.063,.028,.101)
    b.block(short ? hot : slate,0,.051,front+.091,.104,.099,.184,.016)
    for (let i = 0; i < 3; i++) b.block(black,0,.056,front+.042+i*.043,.108,.04,.019)
    b.tube(black,0,.059,(front+z)/2,.024,front-z)
    b.tube(graphite,0,.059,z+(scoped ? .077 : .041),scoped ? .041 : .033,scoped ? .154 : .082)
    b.tube(flame,0,.059,z+.062,.043,.017)
    if (scoped) {
      b.block(black,0,.128,-.102,.058,.069,.155)
      b.tube(black,0,.178,-.103,.043,.386)
      b.tube(graphite,0,.178,-.258,.069,.142,.042)
      b.tube(glass,0,.178,-.333,.051,.012)
      b.block(slate,0,.219,-.071,.053,.052,.053,.009)
    } else {
      b.block(black,0,.128,front+.019,.045,.063,.037)
      b.block(black,0,.132,.004,.069,.037,.051)
    }
  }
  return b.finish()
}

/** Solid camera-independent starburst, hot centre with tapered side spurs. */
function flare() {
  const b = new Builder()
  for (let i = 0; i < 16; i++) {
    const a = Math.PI*i/8, z = i%2 ? -.066 : -.043
    const pt = (angle: number,r: number,depth: number): Point => [r*Math.cos(angle),r*Math.sin(angle),depth]
    const l = pt(a,i%2 ? .146 : .064,z), r = pt(a+Math.PI/8,i%2 ? .064 : .146,z)
    b.face(i%2 ? flame : 0xffdb4a,[r,l,[0,0,-.274]])
    b.face(0xffad37,[l,r,[0,0,.024]])
  }
  b.tube(0xfff8ce,0,0,-.142,.039,.297,.081)
  return b.finish()
}

function contactShadow() {
  // Baked radial alpha on a horizontal fan; no texture, depth writes or shadow maps.
  const geometry = new T.CircleGeometry(1,16).rotateX(-Math.PI/2)
  const colors = new Float32Array(4*geometry.getAttribute('position').count)
  colors[3] = .74
  geometry.setAttribute('color',new T.BufferAttribute(colors,4))
  return geometry
}

export class Operatives {
  private readonly batches: T.InstancedMesh[] = []
  private readonly paint = new T.MeshLambertMaterial({ vertexColors: true, toneMapped: false })
  private readonly signal = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  private readonly glow = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  private readonly shade = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: false,
  })
  private readonly chest: T.InstancedMesh
  private readonly head: T.InstancedMesh
  private readonly patches: T.InstancedMesh[]
  private readonly weapons: Record<Gun,T.InstancedMesh>
  private readonly flash: T.InstancedMesh
  private readonly shadow: T.InstancedMesh
  private readonly thigh: T.InstancedMesh
  private readonly shin: T.InstancedMesh
  private readonly boot: T.InstancedMesh
  private readonly sleeve: T.InstancedMesh
  private readonly bracer: T.InstancedMesh

  // Reused scratch rig. Matrices are copied to the instance buffers before the
  // next actor; there are no persistent animation timers or gameplay side effects.
  private readonly root = new T.Matrix4()
  private readonly body = new T.Matrix4()
  private readonly torso = new T.Matrix4()
  private readonly weapon = new T.Matrix4()
  private readonly part = new T.Matrix4()
  private readonly transform = new T.Object3D()
  private readonly a = new T.Vector3()
  private readonly b = new T.Vector3()
  private readonly c = new T.Vector3()
  private readonly v = new T.Vector3()

  constructor(scene: T.Scene) {
    const batch = (name: string, geometry: T.BufferGeometry, material: T.Material = this.paint, max = teamSize) => {
      const m = new T.InstancedMesh(geometry,material,max)
      m.name = `Operatives / ${name}`
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      // The pool is small; a static instance bounding sphere would become stale
      // when a squad changes lanes. Avoid per-frame merged bound computations.
      m.frustumCulled = false
      m.count = 0
      m.visible = false
      scene.add(m)
      this.batches.push(m)
      return m
    }
    this.chest = batch('carrier',carrier())
    this.head = batch('helmet',helmet())
    this.patches = codes.map((_,i) => batch(`unit ${i+1}`,insignia(i),this.signal,1))
    this.weapons = {} as Record<Gun,T.InstancedMesh>
    for (const gun of GUNS) this.weapons[gun] = batch(gun,firearm(gun))
    this.thigh = batch('thighs',limb('thigh'),this.paint,teamSize*2)
    this.shin = batch('shins',limb('shin'),this.paint,teamSize*2)
    this.boot = batch('boots',limb('boot'),this.paint,teamSize*2)
    this.sleeve = batch('pauldrons',limb('sleeve'),this.paint,teamSize*2)
    this.bracer = batch('gloves',limb('bracer'),this.paint,teamSize*2)
    this.flash = batch('muzzle flash',flare(),this.glow)
    this.shadow = batch('contact shadows',contactShadow(),this.shade)
  }

  private put(m: T.InstancedMesh, matrix: T.Matrix4) {
    m.setMatrixAt(m.count++,matrix)
  }

  private pose(out: T.Matrix4, parent: T.Matrix4 | null, x: number, y: number, z: number,
               pitch = 0, yaw = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
    const t = this.transform
    t.position.set(x,y,z)
    t.rotation.set(pitch,yaw,roll,'YXZ')
    t.scale.set(sx,sy,sz)
    t.updateMatrix()
    if (parent) out.multiplyMatrices(parent,t.matrix)
    else out.copy(t.matrix)
  }

  private link(mesh: T.InstancedMesh, start: T.Vector3, end: T.Vector3) {
    const t = this.transform, axis = this.v.subVectors(end,start)
    t.position.copy(start)
    t.scale.set(1,axis.length(),1)
    t.quaternion.setFromUnitVectors(down,axis.normalize())
    t.updateMatrix()
    this.put(mesh,t.matrix)
  }

  private animate(actor: Fighter, time: number) {
    const { pos, gun, id, lastShot, deadTime } = actor
    const dead = !actor.alive || deadTime > 0
    const fall = smooth(deadTime,.025,.61)
    const impact = Math.sin(Math.PI*smooth(deadTime,.57,.81))
    const lean = id%2 ? -1 : 1
    const crouch = actor.duck ? 1-fall : 0
    const walk = dead ? 0 : Math.min(1,actor.speed/BODY.speed)
    const step = actor.stride*3.95+id*2.36
    const sway = Math.sin(step)*walk, lift = Math.cos(step)*walk
    const breathe = dead ? 0 : Math.sin(time*2.87+id)*.008
    const pelvis = .82 - .452*crouch - Math.abs(lift)*.047
    const reload = !dead && actor.reload > 0 && specs[gun].reload > 0 ? 1-actor.reload/specs[gun].reload : 0
    const tip = smooth(reload,0,.22)*(1-smooth(reload,.74,1))
    const reach = smooth(reload,.12,.39)*(1-smooth(reload,.5,.8))
    const recoil = dead ? 0 : 1-smooth(lastShot,.022,.145)
    const equip = actor.equip/AIM.swap*(1-fall)
    const aim = T.MathUtils.clamp(actor.pitch,-.81,.82)*(1-fall)
    const pitch = fall*Math.PI/2 - impact*.065
    // Pivot about the pelvis: the feet initially brace, then the shoulders
    // strike and rebound. Keep the shadow on the ground rather than the rig.
    this.pose(this.root,null,pos.x,pos.y,pos.z,0,-actor.yaw)
    if (actor.grounded || dead) {
      this.pose(this.part,this.root,0,.012,.026+fall*.32,0,0,0,.575,1,.45+fall*.96)
      this.put(this.shadow,this.part)
    }
    this.pose(this.body,this.root,0,pelvis*Math.cos(pitch)+.275*Math.sin(pitch),.58*fall,
      pitch,lean*fall*.19,lean*fall*.075)
    this.pose(this.torso,this.body,.018*sway,breathe,0,-.04*walk-.112*crouch+aim*.17,
      .065*sway,-.032*sway,1,1-.144*crouch,1)
    this.put(this.chest,this.torso)
    this.pose(this.part,this.torso,0,.8,-.036,aim*.59-fall*.17,0,-lean*fall*.24)
    this.put(this.head,this.part)
    this.put(this.patches[id-1],this.part)

    // Feet pendulate along the actual travel vector, including lateral strafes.
    // The positive half of each stride lifts the trailing foot clear of the ground.
    const vx = actor.velocity.x, vz = actor.velocity.z, sy = Math.sin(actor.yaw), cy = Math.cos(actor.yaw)
    const inv = 1/Math.max(.01,actor.speed)
    const strideX = (cy*vx+sy*vz)*inv*.163*sway
    const strideZ = (cy*vz-sy*vx)*inv*.336*sway
    for (let s = -1; s <= 1; s += 2) {
      const x = s*(.15+.038*crouch+.086*fall+strideX)
      const z = s*(.061+strideZ+.087*crouch)-fall*.062
      const y = -pelvis+Math.max(0,s*lift)*.153+.042*fall
      this.a.set(s*.132,0,0).applyMatrix4(this.body)
      this.b.set(s*(.157+.06*crouch+.068*fall+strideX*.47),y*.47,
        -.064-.279*crouch+z*.57-Math.max(0,s*lift)*.127-.103*fall).applyMatrix4(this.body)
      this.c.set(x,y+.123,z).applyMatrix4(this.body)
      this.link(this.thigh,this.a,this.b)
      this.link(this.shin,this.b,this.c)
      this.pose(this.part,this.body,x,y,z,.18*Math.max(0,-s*lift),-s*(.092+.44*fall),0)
      this.put(this.boot,this.part)
    }

    const knife = gun === 'knife', sidearm = gun === 'pistol'
    const slash = knife && !dead ? smooth(lastShot,0,.144)*(1-smooth(lastShot,.15,.422)) : 0
    const tuck = sidearm ? .135 : 0
    // During the fall the grip rolls outward and the barrel comes to rest
    // alongside the hip, rather than pointing straight up from a prone body.
    this.pose(this.weapon,this.torso,.114-.085*tip-.29*slash+.327*fall,
      .468+aim*.225-.073*tip-.127*equip+.023*recoil-.263*fall,
      mix(-.335-tuck+.074*tip+.044*recoil,.178,fall),
      aim*.81+.115*recoil+.43*tip-.64*equip-1.535*fall+.27*slash,
      -.034+.21*tip-.68*slash-.07*fall,-.89*tip+1.48*fall)
    this.put(this.weapons[gun],this.weapon)
    for (let s = -1; s <= 1; s += 2) {
      const support = s < 0
      this.a.set(s*.302,.514,0).applyMatrix4(this.torso)
      this.b.set(s*(.367+.051*walk+.127*fall),.248+aim*.153-.057*tip-.083*fall,
        -.164-tuck*.54-(support ? .063 : 0)+.105*reach+.254*fall).applyMatrix4(this.torso)
      this.c.set(support ? -.052 : .01,support ? -.008 : -.021,support ? graspZ[gun] : 0).applyMatrix4(this.weapon)
      if (support) {
        this.v.set(-.233,.122,-.191).applyMatrix4(this.torso)
        this.c.lerp(this.v,Math.max(reach,fall,knife ? .65 : 0))
      }
      this.link(this.sleeve,this.a,this.b)
      this.link(this.bracer,this.b,this.c)
    }
    if (!dead && !knife && lastShot < .076 && !actor.reload && !actor.equip) {
      const size = (sidearm ? .76 : 1.1)*(1-smooth(lastShot,.021,.076))
      this.pose(this.part,this.weapon,0,.059,muzzleZ[gun],0,0,(time-lastShot)*19+id,size,size,size)
      this.put(this.flash,this.part)
    }
  }

  update(actors: readonly Fighter[], time: number): void {
    for (const batch of this.batches) batch.count = 0
    let seen = 0
    for (const actor of actors) {
      if (actor.id < 1 || actor.id > teamSize) continue
      const bit = 1 << actor.id
      if (seen & bit) continue
      seen |= bit
      this.animate(actor,time)
    }
    for (const batch of this.batches) {
      batch.visible = batch.count !== 0
      if (batch.visible) batch.instanceMatrix.needsUpdate = true
    }
  }

  dispose(): void {
    for (const batch of this.batches) {
      batch.removeFromParent()
      batch.geometry.dispose()
      batch.dispose()
    }
    this.paint.dispose()
    this.signal.dispose()
    this.glow.dispose()
    this.shade.dispose()
  }
}
