import * as THREE from 'three'
import { sleeve, supportGlove, triggerGlove, weaponArt, type Weapon, type WeaponArt } from './gunArt'

export interface ViewState {
  weapon: Weapon
  dt: number
  time: number
  walk: number
  ads: number
  reload: number
  equip: number
  shot: number
  death: number
  scoped: boolean
}

interface Pose {
  hip: [number, number, number]
  angles: [number, number, number]
  sight: number
  eye: number
  hold: [number, number, number]
  well: [number, number, number]
  kick: number
  flare: number
}

// Hip, rear sight and support hand are authored separately for each silhouette.
const poses: Record<Weapon, Pose> = {
  knife: {
    hip: [12.8, -13, -43],
    angles: [0.41, 0.25, -0.2],
    sight: 0,
    eye: 42,
    hold: [-28, -3, -2],
    well: [0, 0, 0],
    kick: 0,
    flare: 0,
  },
  pistol: {
    hip: [10, -11.4, -40],
    angles: [0.034, 0.31, -0.09],
    sight: 6.58,
    eye: 39,
    hold: [-1.45, -5.59, -1.8],
    well: [0, -11, 2],
    kick: 1.35,
    flare: 0.85,
  },
  smg: {
    hip: [10.6, -13.8, -41],
    angles: [0.046, 0.22, -0.085],
    sight: 8.17,
    eye: 39,
    hold: [0, -0.5, -21.74],
    well: [0, -12, -11],
    kick: 0.8,
    flare: 0.96,
  },
  rifle: {
    hip: [10, -14.9, -42],
    angles: [0.065, 0.13, -0.085],
    sight: 8.84,
    eye: 42,
    hold: [0, -0.65, -31.46],
    well: [0, -10, -12],
    kick: 1.08,
    flare: 1.28,
  },
  sniper: {
    hip: [10, -17.5, -47],
    angles: [0.075, 0.1, -0.068],
    sight: 11.9,
    eye: 38,
    hold: [0, -0.96, -38.81],
    well: [0, -8, -11],
    kick: 1.82,
    flare: 1.53,
  },
}

const smooth = THREE.MathUtils.smoothstep
const mix = THREE.MathUtils.lerp
const rear = new THREE.Vector3(0, 0, 1)

// A soft, asymmetrical eight-point flash with a hot core. Generated once without a
// DOM or external texture load, then drawn as one camera-facing additive sprite.
function flashSprite() {
  const size = 64,
    data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) * 2) / size - 1,
        v = ((y + 0.5) * 2) / size - 1
      const theta = Math.atan2(v, u),
        r = Math.hypot(u, v)
      const rays = Math.pow(Math.abs(Math.cos(theta * 4)), 9) * (0.71 + 0.24 * Math.sin(theta * 3 + 1.4))
      const heat = 1 - smooth(r / (0.23 + rays), 0.12, 0.91)
      const glow = 1 - smooth(r, 0, 0.84)
      const i = (y * size + x) * 4
      data[i] = 255
      data[i + 1] = 86 + heat * 143
      data[i + 2] = 21 + heat * 144
      data[i + 3] = Math.min(255, 251 * heat + 79 * glow * glow)
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  sprite.name = 'flash'
  sprite.frustumCulled = false
  return sprite
}

export class ViewModel {
  /** Most recently rendered tip in NDC (positive Y up), not CSS pixels. */
  readonly muzzle = new THREE.Vector2()
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(53, 1, 0.5, 200)
  private readonly rig = new THREE.Group()
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false })
  private readonly right = triggerGlove(this.material)
  private readonly left = supportGlove(this.material)
  private readonly leftArm = sleeve(this.material, true)
  private readonly rightArm = sleeve(this.material, false)
  private readonly flash = flashSprite()
  private readonly light = new THREE.DirectionalLight(0xffe4c3, 2.1)
  private readonly models = new Map<Weapon, WeaponArt>()
  private readonly wrist = new THREE.Vector3()
  private readonly direction = new THREE.Vector3()
  private readonly tip = new THREE.Vector3()
  private step = 0
  private active?: WeaponArt

  constructor() {
    const fill = new THREE.HemisphereLight(0xd8ebff, 0x9b92a4, 1.83)
    const rim = new THREE.DirectionalLight(0x8dcfff, 1.75)
    this.light.position.set(-4, 6, 2)
    rim.position.set(3, 3, -5)
    this.rig.add(this.left, this.right, this.flash)
    this.scene.add(fill, this.light, rim, this.rig, this.leftArm, this.rightArm)
    for (const kind of Object.keys(poses) as Weapon[]) this.models.set(kind, weaponArt(kind, this.material))
  }

  private select(weapon: Weapon) {
    const model = this.models.get(weapon)!
    if (this.active !== model) {
      if (this.active) {
        this.rig.remove(this.active.body)
        if (this.active.mag) this.rig.remove(this.active.mag)
        if (this.active.action) this.rig.remove(this.active.action)
      }
      this.rig.add(model.body)
      if (model.mag) this.rig.add(model.mag)
      if (model.action) this.rig.add(model.action)
      this.flash.position.copy(model.muzzle)
      this.active = model
    }
    return model
  }

  private arm(mesh: THREE.Mesh, glove: THREE.Mesh, left: boolean) {
    // Use the animated wrist, not a fixed weapon-space angle: the support elbow
    // stays low while its hand goes from the handguard to the magazine and back.
    this.wrist.set(left ? -4.26 : 2.15, left ? -1.43 : -5.71, left ? 4.42 : 5.82)
    mesh.position.copy(this.wrist.applyMatrix4(glove.matrixWorld))
    this.direction
      .set(left ? -22 : 15, -26, -14)
      .sub(mesh.position)
      .normalize()
    mesh.quaternion.setFromUnitVectors(rear, this.direction)
    mesh.rotateZ(left ? -0.52 : 0.22)
    mesh.scale.z = Math.max(1, (-mesh.position.z - 8) / 26)
  }

  render(renderer: THREE.WebGLRenderer, aspect: number, state: ViewState): void {
    if (state.scoped || state.death >= 1) {
      this.muzzle.set(0, 0)
      return
    }
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect
      this.camera.updateProjectionMatrix()
    }
    const { weapon, shot, time, walk, reload } = state
    const model = this.select(weapon),
      p = poses[weapon]
    const blade = weapon === 'knife',
      sidearm = weapon === 'pistol',
      sniper = weapon === 'sniper'
    const lower = 1 - smooth(state.equip, 0, 0.88)
    const settle = Math.sin(state.equip * Math.PI) * smooth(state.equip, 0.4, 0.93)
    const tilt = blade ? 0 : smooth(reload, 0, 0.23) * (1 - smooth(reload, 0.75, 1))
    const reach = smooth(reload, 0.07, 0.28) * (1 - smooth(reload, 0.69, 0.94))
    const remove = smooth(reload, 0.26, 0.47) * (1 - smooth(reload, 0.53, 0.71))
    const fall = smooth(state.death, 0, 1)
    const aim = blade ? 0 : smooth(state.ads, 0, 1) * (1 - tilt) * (1 - lower) * (1 - fall)
    const hip = 1 - aim
    const recoil =
      p.kick * (0.34 + 0.66 * smooth(shot, 0, 0.028)) * (1 - smooth(shot, 0.027, sniper ? 0.34 : 0.165))
    this.step += Math.min(0.08, state.dt) * (7.4 + walk * 2.6)
    const side = Math.sin(this.step) * walk,
      bob = Math.cos(this.step * 2) * walk
    const [x, y, z] = p.hip,
      [pitch, yaw, roll] = p.angles
    // A small clearance above the front post leaves the HUD centre unobscured.
    // The sniper's full-screen reticle takes over from a low-ready eyepiece;
    // the solid glass never crosses the HUD reticle before that hand-off.
    const sight = -p.sight - (sniper ? 6.42 : 1.09)
    const width = Math.min(1, aspect / 1.73)
    this.rig.position.set(
      mix(x * width, 0, aim) +
        (side * 0.84 + Math.sin(time * 1.6) * 0.17) * hip -
        tilt * 0.82 +
        lower * 4 +
        fall * 5,
      mix(y, sight, aim) +
        (bob * 0.5 + Math.sin(time * 2.14) * 0.19) * hip +
        recoil * 0.34 +
        tilt * 2.21 -
        lower * 23 +
        settle * 1.3 -
        fall * 39,
      mix(z, -p.eye, aim) + side * 0.46 * hip + recoil * 2.32 + tilt * 1.67 - lower * 3 + fall * 6,
    )
    this.rig.rotation.set(
      pitch * hip + recoil * mix(sniper ? 0.024 : 0.075, 0.006, aim) - lower * 0.52 + tilt * 0.033 - fall * 0.66,
      yaw * hip + side * 0.018 * hip + tilt * 0.19 + lower * 0.22 + fall * 0.23,
      roll * hip - side * 0.034 * hip + recoil * 0.022 - tilt * 0.78 - lower * 0.74 - fall * 1.45,
      'YXZ',
    )
    if (blade) {
      // Anticipation, a fast diagonal cut, then a slower wrist-led recovery.
      const wind = smooth(shot, 0, 0.073) * (1 - smooth(shot, 0.073, 0.16))
      const cut = smooth(shot, 0.07, 0.2) * (1 - smooth(shot, 0.22, 0.49))
      this.rig.position.x += 2.55 * wind - 17.4 * cut
      this.rig.position.y += 2.27 * wind - 1.41 * cut
      this.rig.position.z -= 8.7 * cut
      this.rig.rotation.y += 0.97 * cut - 0.39 * wind
      this.rig.rotation.x += 0.14 * wind - 0.46 * cut
      this.rig.rotation.z -= 0.86 * cut
      this.right.position.set(0, -1.6, -3.69)
      this.right.rotation.set(-Math.PI / 2, 0, 0)
      // Counterbalance in camera space rather than swinging both arms as one.
      this.left.position.set(-12.6 - 2 * cut, -15.5 - 3 * cut - lower * 23 - fall * 39, -48 + cut * 5)
      this.left.position.sub(this.rig.position)
      this.left.quaternion.copy(this.rig.quaternion).invert()
      this.left.position.applyQuaternion(this.left.quaternion)
      this.left.rotateX(0.19).rotateY(-0.37).rotateZ(0.25)
    } else {
      this.right.position.set(0, 0, 0)
      this.right.rotation.set(0, 0, 0)
      const [hx, hy, hz] = p.hold,
        [mx, my, mz] = p.well
      this.left.position.set(mix(hx, mx, reach), mix(hy, my, reach), mix(hz, mz, reach))
      this.left.rotation.set(mix(sidearm ? 0.65 : 0, 1.24, reach), reach * 0.2, reach * -0.21)
      const mag = model.mag!,
        action = model.action!
      mag.position.set(-remove * 3.2, -remove * 18.6, remove * 3.1)
      mag.rotation.z = -remove * 0.18
      this.left.position.add(mag.position)
      // The slide/charging handle travels while firing, then cycles after insertion.
      const cycle = smooth(reload, 0.72, 0.79) * (1 - smooth(reload, 0.79, 0.88))
      const travel = sniper ? smooth(shot, 0.2, 0.39) * (1 - smooth(shot, 0.42, 0.68)) : recoil / p.kick
      action.position.z = Math.max(cycle, travel) * (sidearm ? 2.72 : sniper ? 8.51 : 3.37)
      action.position.y = sniper ? travel * 1.31 : 0
    }
    const flash = !blade && shot < 0.084 && !tilt && !lower && !fall ? 1 - smooth(shot, 0.018, 0.084) : 0
    this.flash.visible = flash > 0
    this.light.intensity = 2.1 + flash * 1.62
    if (flash) {
      this.flash.material.opacity = flash * (1 - aim * 0.42)
      this.flash.material.rotation = (time - shot) * 27.36
      this.flash.scale.setScalar((12 + flash * 7) * p.flare)
    }
    this.rig.updateMatrixWorld()
    this.arm(this.leftArm, this.left, true)
    this.arm(this.rightArm, this.right, false)
    this.tip.copy(model.muzzle).applyMatrix4(this.rig.matrixWorld).project(this.camera)
    this.muzzle.set(this.tip.x, this.tip.y)
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    for (const { body, mag, action } of this.models.values()) {
      body.geometry.dispose()
      mag?.geometry.dispose()
      action?.geometry.dispose()
    }
    for (const part of [this.left, this.right, this.leftArm, this.rightArm]) part.geometry.dispose()
    this.material.dispose()
    this.flash.material.map?.dispose()
    this.flash.material.dispose()
  }
}
