/**
 * Real 3D spacecraft (2026-11-24, the user: "make the models of our objects way better") - built in code from boxes,
 * cylinders, lathed dishes and hexagons, drawn in Planets3D's own canvas under its own lamp (sun upper left), so they light
 * like the planets beside them. No pictures to load: the solar cells and the crinkled gold foil are small canvases painted
 * here with fixed seeds, so every frame - page or export - is the same. Each model is about 2 units across (radius ~1)
 * and is scaled to the size it is drawn at; it turns slowly (TURN s a lap) so the light runs over it.
 *
 * Shapes follow the real craft: the ISS's long truss with eight gold-brown wings and a white module stack; a geostationary
 * comsat (gold box, two long wings, dishes); GPS; James Webb (18 gold hexagons over a five-layer silver-violet sunshield);
 * New Horizons (gold triangle body, big dish, finned RTG on its arm); Voyager (3.7 m dish over a ten-sided bus, the long
 * magnetometer boom, the RTG boom with its three finned generators, the science boom and platform).
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { HEIGHT, WIDTH } from '../lib/layout'
import type { CraftKind } from '../lib/distance'

export type CraftBall = { key: string; cx: number; cy: number; /** half its drawn size, px */ r: number; kind: CraftKind; opacity?: number }

/** Seconds a lap, and the fixed tilt towards the viewer (radians) so the top shows. */
const TURN = 22
const TILT = 0.38

let rnd = 1
const seeded = (s: number) => { rnd = s >>> 0 || 1 }
const next = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296)

const textureCache = new Map<string, THREE.Texture>()
/** Solar cells: dark cells in a silver grid, a faint sheen across them. */
function cells(colour: string, cols: number, rows: number): THREE.Texture {
  const key = `cells:${colour}:${cols}:${rows}`
  const had = textureCache.get(key)
  if (had) return had
  const c = document.createElement('canvas')
  c.width = 256; c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#c8ccd2'
  g.fillRect(0, 0, 256, 256)
  const w = 256 / cols, h = 256 / rows
  seeded(cols * 31 + rows)
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const shade = 0.85 + next() * 0.3
    const col = new THREE.Color(colour).multiplyScalar(shade)
    g.fillStyle = `#${col.getHexString()}`
    g.fillRect(i * w + 1.5, j * h + 1.5, w - 3, h - 3)
  }
  const sheen = g.createLinearGradient(0, 0, 256, 256)
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(255,255,255,0.08)')
  g.fillStyle = sheen
  g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  textureCache.set(key, t)
  return t
}
/** Crinkled foil: blotchy light/dark patches, used as a bump map so the gold catches the light unevenly. */
function crinkle(): THREE.Texture {
  const had = textureCache.get('crinkle')
  if (had) return had
  const c = document.createElement('canvas')
  c.width = 128; c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#808080'
  g.fillRect(0, 0, 128, 128)
  seeded(777)
  for (let k = 0; k < 220; k++) {
    const v = Math.floor(60 + next() * 140)
    g.fillStyle = `rgba(${v},${v},${v},0.5)`
    g.beginPath()
    const x = next() * 128, y = next() * 128
    g.moveTo(x, y)
    for (let p = 0; p < 4; p++) g.lineTo(x + (next() - 0.5) * 30, y + (next() - 0.5) * 30)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  textureCache.set('crinkle', t)
  return t
}

const std = (colour: string, o: { metal?: number; rough?: number; glow?: number; map?: THREE.Texture; bump?: boolean; side?: THREE.Side } = {}) =>
  new THREE.MeshStandardMaterial({
    color: o.map ? '#ffffff' : colour, map: o.map ?? null, metalness: o.metal ?? 0.1, roughness: o.rough ?? 0.55,
    // Self-light (the map's own colours on solar cells): with one lamp and no sky to reflect, the shaded side went black/grey.
    emissive: new THREE.Color(o.map ? '#ffffff' : colour), emissiveMap: o.map ?? null, emissiveIntensity: o.glow ?? 0.07, side: o.side ?? THREE.FrontSide,
    ...(o.bump ? { bumpMap: crinkle(), bumpScale: 0.6 } : {}),
  })

const GOLD = () => std('#f0b84a', { metal: 0.35, rough: 0.38, glow: 0.28, bump: true })
const WHITE = () => std('#f2f4f7', { rough: 0.55, glow: 0.2 })
const GREY = () => std('#a8aeb6', { metal: 0.4, rough: 0.45, glow: 0.12 })
const DARK = () => std('#3a3f46', { metal: 0.4, rough: 0.5, glow: 0.03 })

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  return o
}
function cyl(r0: number, r1: number, h: number, m: THREE.Material, seg = 24) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m)
}
/** A parabolic dish, opening towards +y, `r` wide and `depth` deep, with its feed on struts. */
function dish(r: number, depth: number, m: THREE.Material) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) { const x = (r * i) / 16; pts.push(new THREE.Vector2(x, depth * (x / r) ** 2)) }
  const g = new THREE.Group()
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), m)
  g.add(bowl)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.025, 6, 40), GREY())
  rim.rotation.x = Math.PI / 2
  rim.position.y = depth
  g.add(rim)
  const feed = cyl(r * 0.06, r * 0.06, r * 0.12, DARK(), 12)
  feed.position.y = depth + r * 0.45
  g.add(feed)
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3
    const s = cyl(r * 0.012, r * 0.012, r * 0.75, GREY(), 6)
    s.position.set(Math.cos(a) * r * 0.42, depth * 0.55 + r * 0.22, Math.sin(a) * r * 0.42)
    s.lookAt(0, depth + r * 0.45, 0)
    s.rotateX(Math.PI / 2)
    g.add(s)
  }
  return g
}
/** A solar wing in the x-y plane, w x h, with its cells. */
function wing(w: number, h: number, colour: string, cols: number, rows: number) {
  const m = std('#ffffff', { map: cells(colour, cols, rows), metal: 0.25, rough: 0.3, glow: 0.55, side: THREE.DoubleSide })
  const g = new THREE.Group()
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), m))
  g.add(box(w + 0.02, 0.018, 0.02, GREY(), 0, h / 2), box(w + 0.02, 0.018, 0.02, GREY(), 0, -h / 2))
  return g
}

function station() {
  const g = new THREE.Group()
  g.add(box(2.3, 0.07, 0.07, GREY()))
  for (const x of [-1.0, -0.72, 0.72, 1.0]) for (const s of [1, -1]) {
    const w = wing(0.2, 0.78, '#b8742e', 2, 12)
    w.position.set(x, s * 0.45, 0)
    w.rotation.x = 0.35 * s
    g.add(w)
  }
  // Radiators: white panels hanging below the truss either side of the middle.
  for (const x of [-0.38, 0.38]) { const r = box(0.3, 0.012, 0.22, WHITE(), x, -0.02, -0.16); r.rotation.x = 0.5; g.add(r) }
  // The pressurised modules: a long stack front-to-back and a short one across, with a docked capsule.
  const stack = cyl(0.075, 0.075, 0.95, WHITE())
  stack.rotation.x = Math.PI / 2
  g.add(stack)
  const across = cyl(0.07, 0.07, 0.42, WHITE())
  across.rotation.z = Math.PI / 2
  across.position.z = 0.28
  g.add(across)
  const capsule = cyl(0.05, 0.07, 0.14, std('#d9d2c2', { rough: 0.5 }))
  capsule.rotation.x = Math.PI / 2
  capsule.position.z = 0.55
  g.add(capsule)
  // Its own small wings on the Russian end.
  for (const s of [1, -1]) { const w = wing(0.34, 0.12, '#2b4f8f', 6, 2); w.position.set(s * 0.26, 0, -0.42); g.add(w) }
  return g
}

function comsat(gps = false) {
  const g = new THREE.Group()
  const body = box(gps ? 0.42 : 0.5, gps ? 0.42 : 0.55, gps ? 0.42 : 0.5, GOLD())
  g.add(body)
  for (const s of [1, -1]) {
    g.add(box(0.28, 0.025, 0.025, GREY(), s * 0.38, 0, 0))
    const w = wing(gps ? 0.62 : 0.95, gps ? 0.48 : 0.36, gps ? '#2a55a8' : '#2c2f7a', gps ? 4 : 8, gps ? 4 : 3)
    w.position.set(s * (gps ? 0.82 : 1.0), 0, 0)
    g.add(w)
  }
  if (gps) {
    for (const x of [-0.12, -0.04, 0.04, 0.12]) { const a = cyl(0.025, 0.025, 0.18, WHITE(), 8); a.position.set(x, -0.3, 0); g.add(a) }
  } else {
    for (const s of [1, -1]) { const d = dish(0.26, 0.09, WHITE()); d.position.set(s * 0.33, 0.05, 0.25); d.rotation.set(Math.PI / 2.4, 0, -s * 0.5); g.add(d) }
    const top = dish(0.14, 0.05, WHITE()); top.position.y = 0.28; g.add(top)
  }
  return g
}

function jwst() {
  const g = new THREE.Group()
  // The sunshield: five layers, each a long six-sided sheet, the top one smallest, silver with a violet sheen.
  const shape = new THREE.Shape()
  const pts: [number, number][] = [[-1.05, 0], [-0.55, 0.55], [0.55, 0.55], [1.05, 0], [0.55, -0.55], [-0.55, -0.55]]
  shape.moveTo(...pts[0]); for (const p of pts.slice(1)) shape.lineTo(...p); shape.closePath()
  for (let k = 0; k < 5; k++) {
    const m = std(k % 2 ? '#c9b3e6' : '#e3d3f0', { metal: 0.45, rough: 0.25, glow: 0.3, side: THREE.DoubleSide })
    const layer = new THREE.Mesh(new THREE.ShapeGeometry(shape), m)
    layer.rotation.x = -Math.PI / 2
    layer.position.y = -0.3 + k * 0.045
    const s = 1 - k * 0.05
    layer.scale.set(s, s, 1)
    g.add(layer)
  }
  // The spacecraft bus under it.
  g.add(box(0.36, 0.16, 0.3, DARK(), 0, -0.42, 0))
  // The primary mirror: 18 gold hexagons on a tilted backplane.
  const mirror = new THREE.Group()
  const hex = new THREE.CylinderGeometry(0.105, 0.105, 0.03, 6)
  const gold = std('#ffc84a', { metal: 0.55, rough: 0.18, glow: 0.45 })
  const q = 0.105 * Math.sqrt(3)
  const at = (a: number, b: number) => [q * (a + b / 2), 0.105 * 1.5 * b] as const
  const cellsAt: (readonly [number, number])[] = []
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = -a - b; if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) <= 2 && !(a === 0 && b === 0)) cellsAt.push(at(a, b)) }
  for (const [x, z] of cellsAt.slice(0, 18)) { const h = new THREE.Mesh(hex, gold); h.rotation.y = Math.PI / 6; h.position.set(x, 0, z); mirror.add(h) }
  mirror.add(box(0.9, 0.02, 0.8, DARK(), 0, -0.03, 0))
  // Tipped up towards the viewer (the camera looks down -z): the gold faces show, the dark backplane hides behind them.
  mirror.rotation.x = 1.15
  mirror.position.set(0, 0.32, 0.05)
  g.add(mirror)
  // The secondary mirror on its three struts.
  const sec = cyl(0.06, 0.06, 0.02, gold, 6)
  sec.position.set(0, 0.62, 0.62)
  sec.rotation.x = 1.15
  g.add(sec)
  for (const [x, y, z] of [[-0.35, 0.15, 0.05], [0.35, 0.15, 0.05], [0, 0.6, -0.15]] as const) {
    const a = new THREE.Vector3(x, y, z), b = sec.position.clone()
    const s = cyl(0.008, 0.008, a.distanceTo(b), GREY(), 6)
    s.position.copy(a.clone().add(b).multiplyScalar(0.5))
    s.lookAt(b)
    s.rotateX(Math.PI / 2)
    g.add(s)
  }
  return g
}

function newHorizons() {
  const g = new THREE.Group()
  const tri = new THREE.Shape()
  tri.moveTo(-0.5, -0.35); tri.lineTo(0.5, -0.35); tri.lineTo(0, 0.5); tri.closePath()
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }), GOLD())
  body.position.z = -0.15
  g.add(body)
  const d = dish(0.5, 0.16, WHITE())
  d.rotation.x = Math.PI / 2
  d.position.set(0, 0.02, 0.17)
  g.add(d)
  // The RTG on its arm, fins all round.
  const arm = box(0.5, 0.04, 0.04, GREY(), 0.62, -0.25, 0)
  arm.rotation.z = -0.4
  g.add(arm)
  const rtg = cyl(0.07, 0.07, 0.42, DARK(), 16)
  rtg.rotation.z = Math.PI / 2 - 0.4
  rtg.position.set(0.95, -0.4, 0)
  g.add(rtg)
  for (let k = 0; k < 6; k++) { const f = box(0.36, 0.01, 0.2, DARK(), 0.95, -0.4, 0); f.rotation.set((k * Math.PI) / 6, 0, -0.4); g.add(f) }
  return g
}

function voyager() {
  const g = new THREE.Group()
  const d = dish(0.62, 0.2, WHITE())
  d.rotation.x = Math.PI / 2
  d.position.z = 0.12
  g.add(d)
  const bus = cyl(0.3, 0.3, 0.2, GOLD(), 10)
  bus.rotation.x = Math.PI / 2
  g.add(bus)
  // The magnetometer boom: long and thin, up and out to the left.
  const mag = cyl(0.008, 0.008, 1.9, GREY(), 6)
  mag.position.set(-0.75, 0.55, -0.1)
  mag.rotation.z = 0.95
  g.add(mag)
  // The RTG boom, lower left, with its three finned generators.
  const pb = cyl(0.02, 0.02, 0.75, GREY(), 8)
  pb.position.set(-0.45, -0.35, -0.1)
  pb.rotation.z = -0.95
  g.add(pb)
  for (let k = 0; k < 3; k++) {
    const r = cyl(0.06, 0.06, 0.14, DARK(), 12)
    r.position.set(-0.42 - k * 0.15, -0.32 - k * 0.11, -0.1)
    r.rotation.z = -0.95
    g.add(r)
    for (let f = 0; f < 4; f++) { const fin = box(0.02, 0.14, 0.2, DARK(), r.position.x, r.position.y, r.position.z); fin.rotation.set((f * Math.PI) / 4, 0, -0.95); g.add(fin) }
  }
  // The science boom, lower right, and its scan platform.
  const sb = cyl(0.02, 0.02, 0.8, GREY(), 8)
  sb.position.set(0.45, -0.35, -0.1)
  sb.rotation.z = 0.95
  g.add(sb)
  g.add(box(0.2, 0.16, 0.16, std('#6d737c', { metal: 0.4, rough: 0.5 }), 0.8, -0.62, -0.1))
  g.add(box(0.1, 0.06, 0.08, DARK(), 0.92, -0.6, 0))
  return g
}

const build = (kind: CraftKind) => (kind === 'station' ? station() : kind === 'comsat' ? comsat() : kind === 'gps' ? comsat(true) : kind === 'jwst' ? jwst() : kind === 'newhorizons' ? newHorizons() : voyager())

/** How each model sits before it turns: James Webb seen from the mirror side, Voyager dish-on. */
const POSE: Partial<Record<CraftKind, [number, number]>> = { jwst: [0.32, 0.5], probe: [0.15, -0.5], newhorizons: [0.25, -0.4] }

export function CraftMesh({ craft, seconds }: { craft: CraftBall; seconds: number }) {
  const model = useMemo(() => build(craft.kind), [craft.kind])
  useMemo(() => {
    model.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (m) { m.transparent = (craft.opacity ?? 1) < 1; m.opacity = craft.opacity ?? 1 }
    })
  }, [model, craft.opacity])
  const [tilt, yaw] = POSE[craft.kind] ?? [TILT, 0]
  // ~2 units across, so half the drawn size is the scale.
  const s = craft.r
  return (
    // In FRONT of every planet (z): the space station hangs over Earth's limb and must not dip behind it.
    <group position={[craft.cx - WIDTH / 2, HEIGHT / 2 - craft.cy, 700]} scale={[s, s, s]}>
      <group rotation={[tilt, yaw + (seconds * 2 * Math.PI) / TURN, 0]}>
        <primitive object={model} />
      </group>
    </group>
  )
}
