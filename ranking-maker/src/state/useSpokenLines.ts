// Turns the lines somebody has WRITTEN into lines that have actually been SPOKEN.
//
// This is the one place that knows how long each line really runs, and everything downstream
// needs that: the preview cannot play a line without it, the plan cannot space two lines
// apart without it, the music cannot duck for the right length without it, and the closing
// line cannot be pulled back to fit inside the video without it. A line's length depends on
// the voice, the speed and the words, so the only way to know is to have the engine say it.
//
// The engine keeps every line it has ever said, filed under the recipe it was made from, so
// asking again for a line that has not changed costs nothing at all. That is what makes
// typing in the Voice step feel instant after the first go.
import { useEffect, useMemo, useRef, useState } from 'react'

import { api } from '../lib/api'
import type { SpokenSound } from '../lib/api'
import type { Timeline } from '../lib/playback'
import { isOnlineVoice } from '../lib/types'
import type { Clip, OwnVoice, Style, VoiceSource } from '../lib/types'
import { buildOwnPlan, buildVoicePlan, spaceOut } from '../lib/voice'
import type { SpokenLine } from '../lib/voice'

/** Long enough that typing a hook does not send a request per keystroke. */
const SETTLE = 500

export type SpokenState = {
  /** Every line, at the moment it really starts, with the length it really runs. */
  lines: SpokenLine[]
  /** Which file to play for a line, by its key. */
  soundFor: Map<string, string>
  /** True while the engine is saying something that has just been written. */
  busy: boolean
  /** Said on screen when a line could not be spoken at all. */
  problem: string | null
  /**
   * How many lines are written but not yet spoken. Always 0 for a voice made on this
   * computer, because those are said the moment typing stops. For a paid voice this is the
   * number waiting to be paid for, and the page shows it as a button rather than spending it.
   */
  waiting: number
  /** Say the waiting lines now. This is the only thing that ever spends credits. */
  sayThem: () => void
  /** True when this voice costs money, so nothing is spoken until it is asked for. */
  onlyWhenAsked: boolean
}

const EMPTY: SpokenState = {
  lines: [], soundFor: new Map(), busy: false, problem: null,
  waiting: 0, sayThem: () => {}, onlyWhenAsked: false,
}

export function useSpokenLines(opts: {
  clips: Clip[]
  timeline: Timeline
  style: Style | null
  hook: string
  outro: string
  rankOf: (index: number) => number
  /** Where the speech comes from: the app's own voices, or recordings brought in. */
  source: VoiceSource
  own: OwnVoice
}): SpokenState {
  const { clips, timeline, style, hook, outro, rankOf, source, own } = opts

  /**
   * A video spoken by recordings brought in needs nothing said at all: every length was
   * measured when the file came in, so the timings are exact the moment they are dropped.
   * That is why this sits before every hook below that talks to the engine - those all fall
   * idle when there is nothing to ask for.
   */
  const brought = useMemo(
    () => (style && source === 'own' ? buildOwnPlan({ clips, timeline, style, own, rankOf }) : null),
    [style, source, clips, timeline, own, rankOf],
  )

  // Everything ever spoken in this session, so going back to a wording you had before is
  // instant and costs no request at all.
  const heard = useRef(new Map<string, SpokenSound>())
  // A ref cannot be a dependency, so this counter is how a newly spoken line reaches the memo.
  const [beat, bump] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const plan = useMemo(
    () => (style && !brought ? buildVoicePlan({ clips, timeline, style, hook, outro, rankOf }) : []),
    [clips, timeline, style, hook, outro, rankOf, brought],
  )

  // What is written but has not been said yet. Keyed, so changing one clip's description
  // never re-speaks the other four.
  const missing = plan.filter((line) => !heard.current.has(line.key))
  const wanted = missing.map((line) => line.key).join('|')

  // A voice made on this computer costs nothing, so it is spoken as soon as the typing
  // stops. A voice fetched from ElevenLabs is charged by the character, and saying a hook
  // again on every pause would quietly spend somebody's money while they were still
  // deciding what to write. So for those, nothing happens until the button is pressed.
  const onlyWhenAsked = isOnlineVoice(style?.voice.preset ?? 'jessie')
  const [asked, setAsked] = useState(0)

  useEffect(() => {
    if (!wanted || (onlyWhenAsked && !asked)) { setBusy(false); return undefined }

    let dropped = false
    setBusy(true)
    const timer = setTimeout(async () => {
      try {
        const asking = plan.filter((line) => !heard.current.has(line.key))
        if (!asking.length) return
        const { lines } = await api.speak(asking.map((line) => ({
          key: line.key, text: line.text, preset: line.preset, speed: line.speed,
        })))
        if (dropped) return
        for (const said of lines) heard.current.set(said.key, said)
        setProblem(lines.find((said) => said.problem)?.problem ?? null)
        bump((n) => n + 1)
      } catch (err) {
        if (!dropped) setProblem(err instanceof Error ? err.message : 'Those lines could not be spoken.')
      } finally {
        if (!dropped) setBusy(false)
      }
    }, SETTLE)

    return () => { dropped = true; clearTimeout(timer) }
    // The plan is rebuilt on every render, so the WORDS are what this watches, not the array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, asked, onlyWhenAsked])

  // A press is spent by the effect above; asking again after the words change needs another.
  useEffect(() => { setAsked(0) }, [wanted])

  return useMemo(() => {
    if (brought) {
      const soundFor = new Map<string, string>()
      for (const line of brought.lines) if (line.sound) soundFor.set(line.key, line.sound)
      return {
        ...EMPTY,
        lines: spaceOut(brought.lines, brought.lengths, timeline.total),
        soundFor,
      }
    }

    if (!plan.length) return EMPTY

    const lengths = new Map<string, number>()
    const soundFor = new Map<string, string>()
    for (const line of plan) {
      const said = heard.current.get(line.key)
      if (said?.sound && said.seconds > 0) {
        lengths.set(line.key, said.seconds)
        soundFor.set(line.key, said.sound)
      }
    }

    return {
      lines: spaceOut(plan, lengths, timeline.total),
      soundFor,
      busy,
      problem,
      waiting: plan.filter((line) => !heard.current.has(line.key)).length,
      sayThem: () => setAsked((n) => n + 1),
      onlyWhenAsked,
    }
    // heard is a ref, so `beat` is what says its contents have moved on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, brought, timeline.total, busy, problem, beat, onlyWhenAsked])
}
