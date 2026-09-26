/**
 * Camera styles: the ready-made ones, and the user's own saved ones (settings.cameraLooks).
 * A style is only the numbers the camera settings already hold - picking one copies them
 * in, so every slider still works afterwards.
 */
import { DEFAULT_TOUR, KEEP_ALL } from './layout'

export type CameraLook = { name: string; hold: number; speed: number; finalShot: boolean; fill: number; keep: number }

export const BUILT_IN: (CameraLook & { about: string })[] = [
  { name: 'Close-up', about: 'The default: each one big, the one before slides away.', ...DEFAULT_TOUR },
  { name: 'Side by side', about: 'The one before stays next to the new one.', ...DEFAULT_TOUR, keep: 1 },
  { name: 'Everyone in view', about: 'All the smaller ones stay in the picture the whole time.', ...DEFAULT_TOUR, keep: KEEP_ALL, fill: 0.85 },
]

export const KEEP_CHOICES = [
  { value: 0, label: 'Just the new one' },
  { value: 1, label: 'The one before too' },
  { value: 2, label: 'The two before too' },
  { value: KEEP_ALL, label: 'All of them' },
]

type Held = { holdSeconds: number; travelSpeed: number; finalShot: boolean; arriveFill: number; keepInView: number }

export const lookOf = (s: Held, name: string): CameraLook => ({
  name, hold: s.holdSeconds, speed: s.travelSpeed, finalShot: s.finalShot, fill: s.arriveFill, keep: s.keepInView,
})

export const settingsOf = (l: CameraLook): Held => ({
  holdSeconds: l.hold, travelSpeed: l.speed, finalShot: l.finalShot, arriveFill: l.fill, keepInView: l.keep,
})

export const sameLook = (a: CameraLook, b: CameraLook) =>
  a.hold === b.hold && a.speed === b.speed && a.finalShot === b.finalShot && Math.abs(a.fill - b.fill) < 1e-9 && a.keep === b.keep
