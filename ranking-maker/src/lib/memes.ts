// Where every meme sound lands in the finished video.
//
// The same discipline as playback.ts and voice.ts, and for the same reason: the preview
// reads this, and the export is HANDED what this works out. A stinger can therefore never
// hit on one beat in the preview and a different one in the MP4.
//
// What the sounds ARE lives in server/memes.js - they are files, fetched once and kept.
// This file never touches a file: it only decides moments.
import type { Clip } from './types'
import type { Timeline } from './playback'

/**
 * One meme sound, dropped on a moment of one clip.
 *
 * It is kept **by clip id**, never by position - the same rule the brought-in recordings
 * and the cold open's chosen moment follow. Re-ordering the countdown, or scrambling it
 * with *Mix up the reveal order*, has to carry each sound along with its clip; a stinger
 * that stayed put while its clip moved would land on somebody else's reveal.
 */
export type MemeHit = {
  id: string
  /** Which sound, by the name the engine knows it by. */
  sound: string
  clipId: string
  /** Seconds into that clip's own picture, not into the video. */
  at: number
  volume: number
}

/** One of the sounds on offer, as the engine describes it. */
export type MemeSound = {
  name: string
  label: string
  /** Which moment of a countdown it is for: the key the sounds are grouped under. */
  use: string
  /** That group's heading, in words - decided by the engine, like everything else here. */
  useLabel: string
  /** What it is FOR, in words somebody who has never made one of these would understand. */
  what: string
  /** The page it came from, so there is always a way back to the source. */
  from: string
  /** Whether it is already on this computer. False means it still has to be fetched. */
  ready: boolean
  seconds: number
}

/** A hit resolved against the video as it stands now: which clip, and WHEN. */
export type MemePlacement = {
  /** Stable per hit, so the preview can fire each one exactly once. */
  key: string
  sound: string
  /** Where it sits in the whole video, breaks and cold open included. */
  at: number
  volume: number
  /** Which clip it is on, as the countdown runs right now. */
  index: number
  /** Seconds into that clip - what the slider on the page is set to. */
  into: number
}

/** More than this on one video is not editing, it is a soundboard. */
export const MAX_MEMES = 12
/** Twice as loud as it arrived is the most anybody needs; past that it only clips. */
export const MAX_MEME_VOLUME = 2

/**
 * Put every hit in its place in the finished video.
 *
 * A hit whose clip has been taken out is DROPPED rather than moved somewhere else - the
 * same answer the cold open gives to a chosen moment whose clip has gone. Silently sliding
 * it onto a neighbouring clip would be worse than losing it: you would never find out.
 */
export function placeMemes(
  memes: MemeHit[],
  clips: Clip[],
  timeline: Timeline,
): MemePlacement[] {
  if (!Array.isArray(memes) || !memes.length) return []
  const where = new Map(clips.map((clip, i) => [clip.id, i]))

  const placed: MemePlacement[] = []
  for (const hit of memes) {
    const index = where.get(hit.clipId)
    if (index === undefined) continue
    const length = timeline.lengths[index] ?? 0
    const start = timeline.starts[index] ?? 0
    // Inside its own clip, always. A hit dragged past the end of a clip that has since been
    // trimmed shorter belongs on that clip's last moment, not over the next one.
    const into = Math.max(0, Math.min(Number(hit.at) || 0, length))
    placed.push({
      key: hit.id,
      sound: hit.sound,
      at: start + into,
      volume: Math.max(0, Math.min(MAX_MEME_VOLUME, Number(hit.volume ?? 1))),
      index,
      into,
    })
  }
  return placed.sort((a, b) => a.at - b.at)
}

/** A heading on the sound list, with the sounds that belong under it. */
export type MemeGroup = { use: string; label: string; sounds: MemeSound[] }

/**
 * The sounds, gathered under their headings.
 *
 * Forty buttons in one grid is a wall nobody reads; six short lists, each one a moment you
 * are already thinking about, is a menu. The order is the ENGINE's - first appearance, not
 * alphabetical - because that order runs the way making a video runs: build up, reveal,
 * react, and then how it went.
 */
export function groupMemeSounds(sounds: MemeSound[]): MemeGroup[] {
  const groups: MemeGroup[] = []
  for (const sound of sounds) {
    const use = sound.use || 'other'
    let group = groups.find((g) => g.use === use)
    if (!group) {
      group = { use, label: sound.useLabel || 'Other sounds', sounds: [] }
      groups.push(group)
    }
    group.sounds.push(sound)
  }
  return groups
}

/** Every hit sitting on one clip, in the order they go off. For the list on the page. */
export function memesOn(memes: MemeHit[], clipId: string): MemeHit[] {
  return memes.filter((hit) => hit.clipId === clipId).sort((a, b) => a.at - b.at)
}
