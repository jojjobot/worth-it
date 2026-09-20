// The written lines turned into lines that are actually HEARD, at the moment they are heard.
//
// Everything downstream needs a line's real length: the preview cannot play it without one,
// the plan cannot space two lines apart, the music cannot duck for the right length, and the
// closing line cannot be pulled back to finish on the last frame.
//
// This used to be the hard part. The app spoke the lines itself, so a length was only
// knowable after the engine had said them - which meant a request per change, a wait, a
// cache keyed by the recipe, and a rule about never spending somebody's ElevenLabs credits
// on a typing pause. None of that exists any more. Every line is a FILE the user brought in,
// measured as it landed, so the whole thing is now one sum with no waiting and no network.
import { useMemo } from 'react'

import type { Timeline } from '../lib/playback'
import type { Clip, OwnVoice, Style } from '../lib/types'
import { buildOwnPlan, spaceOut } from '../lib/voice'
import type { SpokenLine } from '../lib/voice'

export type SpokenState = {
  /** Every line, at the moment it really starts, with the length it really runs. */
  lines: SpokenLine[]
  /** Which file to play for a line, by its key. */
  soundFor: Map<string, string>
}

const EMPTY: SpokenState = { lines: [], soundFor: new Map() }

export function useSpokenLines(opts: {
  clips: Clip[]
  timeline: Timeline
  style: Style | null
  own: OwnVoice
  rankOf: (index: number) => number
}): SpokenState {
  const { clips, timeline, style, own, rankOf } = opts

  return useMemo(() => {
    if (!style?.voice?.on) return EMPTY
    const plan = buildOwnPlan({ clips, timeline, style, own, rankOf })
    const soundFor = new Map<string, string>()
    for (const line of plan.lines) soundFor.set(line.key, line.sound)
    return { lines: spaceOut(plan.lines, plan.lengths, timeline.total), soundFor }
  }, [clips, timeline, style, own, rankOf])
}
