/**
 * Builds the heavy shaders in the BACKGROUND while you preview (2026-12-09, the user: "it freezes my entire browser for
 * like 40 sec"). Drawing with a shader that is not built yet makes the browser's graphics process stop and build it -
 * every tab freezes. So in the preview an object stays hidden until the browser says its shader is ready (KHR_parallel
 * _shader_compile, through three's compileAsync); a built one shows at once. In the EXPORT nothing is ever hidden.
 *
 * The compile is done on a private CLONE of the material, kept for good: an object that slides off screen disposes its
 * own material, and without the clone its shader would be thrown away and built again the next time round the loop.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { getRemotionEnvironment } from 'remotion'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const jobs = new WeakMap<THREE.WebGLRenderer, Map<string, { ready: boolean; done: Promise<void>; keep: THREE.Mesh }>>()
const keyOf = (m: THREE.ShaderMaterial) => JSON.stringify(m.defines ?? {}) + m.vertexShader + m.fragmentShader

/** Starts building this material's shader (once per canvas); the job says when it is ready. */
function build(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, m: THREE.ShaderMaterial) {
  let mine = jobs.get(gl)
  if (!mine) jobs.set(gl, (mine = new Map()))
  const key = keyOf(m)
  const old = mine.get(key)
  if (old) return old
  const keep = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m.clone())
  const job = { ready: false, done: Promise.resolve(), keep }
  // If it goes wrong, show the object anyway: the ordinary (blocking) way still works.
  job.done = gl.compileAsync(keep, camera, scene).then(() => {}, () => {}).then(() => { job.ready = true })
  mine.set(key, job)
  return job
}

const shadersIn = (o: THREE.Object3D) => {
  const out: THREE.ShaderMaterial[] = []
  o.traverse((x) => { const m = (x as THREE.Mesh).material; if (m instanceof THREE.ShaderMaterial) out.push(m) })
  return out
}

export function WhenBuilt({ children }: { children: ReactNode }) {
  const { gl, scene, camera } = useThree()
  const ref = useRef<THREE.Group>(null)
  const [exporting] = useState(() => getRemotionEnvironment().isRendering)
  const [, redraw] = useState(0)
  useLayoutEffect(() => {
    if (exporting || !ref.current) return
    const todo = shadersIn(ref.current).map((m) => build(gl, scene, camera, m)).filter((j) => !j.ready)
    ref.current.visible = todo.length === 0
    if (!todo.length) return
    let live = true
    Promise.all(todo.map((j) => j.done)).then(() => { if (live) redraw((n) => n + 1) })
    return () => { live = false }
  })
  return <group ref={ref}>{children}</group>
}

/** Starts building shaders that will be needed later in the video, before their object comes on. */
export function BuildAhead({ materials, onReady }: { materials: () => THREE.ShaderMaterial[]; onReady?: () => void }) {
  const { gl, scene, camera } = useThree()
  useLayoutEffect(() => {
    if (getRemotionEnvironment().isRendering) return
    let live = true
    const jobs = materials().map((m) => { const j = build(gl, scene, camera, m); m.dispose(); return j.done })
    if (onReady) Promise.all(jobs).then(() => { if (live) onReady() })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl])
  return null
}
