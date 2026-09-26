/**
 * How a circle is made to read as a SPHERE: CSS gradients only, so the preview, the list's
 * little icon and the export all draw it the same way from this one function.
 *
 * Light from the upper left: a soft highlight there, the colour itself across the middle,
 * darker towards the lower right, and a darkened rim on the shadow side only. No outline.
 */

function channels(hex: string): [number, number, number] {
  const h = /^#([0-9a-f]{6})$/i.exec(hex)?.[1] ?? '3ec5ff'
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

/** amount > 0 mixes towards white, < 0 towards black. */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const a = Math.abs(amount)
  const [r, g, b] = channels(hex).map((c) => Math.round(c + (target - c) * a))
  return `rgb(${r},${g},${b})`
}

/** The CSS for a sphere of this colour, laid on an element with border-radius 50%. */
export function sphereBackground(colour: string): string {
  // Both gradients are centred up and to the left, so measured from there the lower-right
  // edge of the disc is ~78% of the way out and the upper-left edge only ~30% - which is
  // what keeps the dark rim on the shadow side.
  const rim = 'radial-gradient(circle at 36% 32%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.28) 72%, rgba(0,0,0,0.55) 80%)'
  const body =
    `radial-gradient(circle at 34% 30%, ${shade(colour, 0.5)} 0%, ${shade(colour, 0.12)} 16%, ` +
    `${colour} 36%, ${shade(colour, -0.35)} 62%, ${shade(colour, -0.6)} 80%)`
  return `${rim}, ${body}`
}
