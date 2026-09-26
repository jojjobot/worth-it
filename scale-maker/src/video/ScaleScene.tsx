/**
 * The one scene. The page's preview plays it in Remotion's Player; the engine renders the
 * very same component frame by frame into the MP4. Everything about WHERE comes from
 * layout.ts - this file only draws.
 */
import { useEffect, useMemo, useState } from 'react'
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Thing } from '../lib/parse'
import { formatMetres } from '../lib/parse'
import {
  cameraAt, cameraEnds, GROUND_Y, HEIGHT, onScreen, placeRow, progressAt, WIDTH, type Shapes,
} from '../lib/layout'

export type Look = { background: string; objectColor: string; fontSize: number }

export type SceneProps = {
  things: Thing[]
  shapes: Shapes
  look: Look
  /** true = hold the final wide shot the whole time (the still picture). */
  still: boolean
}

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'

/**
 * Silhouettes are drawn as a MASK filled with the object colour, so any picture - black,
 * white or coloured - comes out in the colour you chose. A mask image is not something
 * Remotion knows to wait for, so the render is held until every picture has loaded.
 */
function useSilhouettesLoaded(shapes: Shapes) {
  const urls = useMemo(() => [...new Set(Object.values(shapes).map((s) => s.url))], [shapes])
  const [handle] = useState(() => (urls.length ? delayRender('Loading silhouettes') : null))
  useEffect(() => {
    if (handle === null) return
    let left = urls.length
    const done = () => { if (--left === 0) continueRender(handle) }
    for (const url of urls) {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = done
      img.onerror = done // a broken picture must not hang the render; it simply draws nothing
      img.src = url
    }
  }, [handle, urls])
}

export function ScaleScene({ things, shapes, look, still }: SceneProps) {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  useSilhouettesLoaded(shapes)

  const row = useMemo(() => placeRow(things, shapes), [things, shapes])
  const ends = useMemo(() => (row.items.length ? cameraEnds(row, look.fontSize) : null), [row, look.fontSize])

  if (!ends) {
    return (
      <AbsoluteFill style={{ background: look.background, color: '#fff', fontFamily: FONT, justifyContent: 'center', alignItems: 'center', fontSize: 48 }}>
        Paste at least two objects
      </AbsoluteFill>
    )
  }

  const p = still ? 1 : progressAt(frame, durationInFrames)
  const cam = cameraAt(ends, p)

  return (
    <AbsoluteFill style={{ background: look.background, overflow: 'hidden', fontFamily: FONT }}>
      {/* the ground */}
      <div style={{ position: 'absolute', left: 0, top: GROUND_Y, width: WIDTH, height: HEIGHT - GROUND_Y, background: 'rgba(255,255,255,0.05)' }} />
      <div style={{ position: 'absolute', left: 0, top: GROUND_Y - 2, width: WIDTH, height: 4, background: 'rgba(255,255,255,0.55)' }} />

      {row.items.map((item) => {
        const box = onScreen(item, cam)
        // Off to the side: nothing to draw.
        if (box.left > WIDTH || box.left + box.width < 0) return null
        const width = Math.max(box.width, 1.5)
        const height = Math.max(box.height, 1.5)
        const shape = item.picture
          ? {
              background: look.objectColor,
              WebkitMaskImage: `url("${item.picture.url}")`,
              maskImage: `url("${item.picture.url}")`,
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
            }
          : { background: look.objectColor, borderRadius: Math.min(width, height) * 0.04 }
        return (
          <div
            key={item.thing.line + ':' + item.thing.name}
            style={{ position: 'absolute', left: box.left, top: GROUND_Y - height, width, height, ...shape }}
          />
        )
      })}

      {row.items.map((item) => {
        const box = onScreen(item, cam)
        const cx = box.left + box.width / 2
        if (cx < -400 || cx > WIDTH + 400) return null
        return (
          <div
            key={'label:' + item.thing.line}
            style={{
              position: 'absolute',
              left: cx,
              top: box.top - 18,
              transform: 'translate(-50%, -100%)',
              textAlign: 'center',
              color: '#fff',
              whiteSpace: 'nowrap',
              lineHeight: 1.1,
              textShadow: '0 2px 10px rgba(0,0,0,0.7)',
            }}
          >
            <div style={{ fontSize: look.fontSize, fontWeight: 800 }}>{item.thing.name}</div>
            <div style={{ fontSize: look.fontSize * 0.72, fontWeight: 600, opacity: 0.8 }}>{formatMetres(item.thing.metres)}</div>
          </div>
        )
      })}
    </AbsoluteFill>
  )
}
