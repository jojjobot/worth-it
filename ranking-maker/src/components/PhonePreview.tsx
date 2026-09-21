import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { clipUrl, memeUrl, musicUrl, sfxUrl, voiceUrl } from '../lib/api'
import { clock } from '../lib/format'
import {
  CANVAS_H, CANVAS_W, drawCover, drawIntroMoment, drawIntroWriting, drawOpener, drawOverlay,
  drawPixelated, openerBeat, SETTLED,
} from '../lib/overlay'
import {
  gapBlur, gapDim, gapScale, locate, markLife, motionFor, motionScale,
  settleBlur, settleScale, settleSeconds,
} from '../lib/playback'
import { cutTransform, planCover, previewBlurPx } from '../lib/subtitles'
import { chunkAt, duckAt, duckWindows, sayingChunks } from '../lib/voice'
import { useProject } from '../state/ProjectContext'

/** What the preview is doing right now. */
type Phase = 'intro' | 'clip' | 'gap' | 'tail'

/**
 * Plays your clips one after another, in a phone-shaped frame, with everything that goes on
 * top drawn by the same code the export uses.
 *
 * The breaks, the push into each clip and the sound are worked out from the very same
 * settings ffmpeg is handed, so what you watch here is what comes out of the render.
 */
export function PhonePreview() {
  const { clips, timeline, style, title, titleColors, subtitle, strapline, music,
    rankOf, railEntries, spoken, jumpRequest, unshowable, markUnshowable, convertClip,
    converting, voiceHook, introShows, memePlacements } = useProject()
  const videoRef = useRef<HTMLVideoElement>(null)
  // The picture and the patch over any burned-in subtitles move together, so the push and
  // the break's smear are put on the pair of them rather than on the video alone.
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const musicRef = useRef<HTMLAudioElement>(null)
  /** The opening mark's own layer. Separate from the writing because it is the one thing
   *  on the overlay that moves while a clip is playing - and in a cold open it carries the
   *  hook being written up as well, for exactly the same reason. */
  const markRef = useRef<HTMLCanvasElement>(null)
  /** The scrambled picture during the cold open. A mosaic is not something CSS can do, so
   *  the picture is redrawn here rather than filtered - the same squash-and-blow-up the
   *  render does with ffmpeg. */
  const introRef = useRef<HTMLCanvasElement>(null)
  /** The OPENING CLIP's own player, when one has been brought in. It gets an element of
   *  its own because that footage is in no countdown: the clip player is busy holding the
   *  video's first clip ready, and the export gives the cold open its own input for the
   *  very same reason. */
  const introVideoRef = useRef<HTMLVideoElement>(null)
  /** Whether the intro was on screen last frame, so its layers are cleared exactly once. */
  const introShown = useRef(false)
  /** Whether the mark was on screen last frame, so it is cleared once rather than every frame. */
  const markShown = useRef(false)
  const pendingSeek = useRef<number | null>(null)
  const rafRef = useRef<number>(0)

  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)     // where we are in the whole video
  const [muted, setMuted] = useState(false)
  // How wide the picture is actually being shown, so a smear written in 1080-wide pixels
  // can be brought down to that size.
  const [frameWidth, setFrameWidth] = useState(CANVAS_W)

  // Things the drawing loop reads every frame, kept out of React so a moving picture
  // never costs a re-render.
  const phase = useRef<Phase>('clip')
  const phaseStart = useRef(0)
  /** The spoken line playing right now, so moving the scrubber can cut it off. */
  const sayingRef = useRef<HTMLAudioElement | null>(null)
  /** Which lines have already been started this time through, by key. */
  const saidRef = useRef(new Set<string>())
  /** The same, for the meme stingers - one hit, one go, however the clock is dragged about. */
  const firedRef = useRef(new Set<string>())
  const lastDrawn = useRef('')
  const dimNow = useRef(0)
  const openerNow = useRef(false)

  const safeIndex = Math.min(index, Math.max(0, clips.length - 1))
  const clip = clips[safeIndex]
  // Whatever this clip is doing about writing burned into it.
  const coverPlan = planCover(clip?.subs)
  const previewBlur = previewBlurPx(coverPlan, frameWidth)
  const sound = style?.sound
  const gap = style?.gap
  const ending = style?.ending
  const intro = style?.intro

  // --- the cold open ----------------------------------------------------------------
  // The spoken hook is what the intro is BUILT round: it decides how long the intro runs
  // (in ProjectContext) and it is what gets written up on screen here. The words come from
  // what was typed rather than from the line, because a line spoken by a recording brought
  // in carries the file's name, not the sentence.
  const hookLine = spoken.lines.find((line) => line.part === 'hook') ?? null
  const hookWords = voiceHook.trim() || hookLine?.text || ''
  const hookChunks = useMemo(
    () => (hookLine ? sayingChunks(hookWords, hookLine.seconds, intro?.subs.words ?? 3) : []),
    [hookLine, hookWords, intro?.subs.words],
  )
  /** How long the opening mark lives - the intro's business when there is one. */
  const markSeconds = markLife(style?.opener, timeline.intro, timeline.lengths[0] ?? 0)

  /**
   * The clip brought in for the opening alone, or null when the cold open is showing a
   * moment of the countdown instead. Everything below asks this one question: whose player
   * is behind the intro, the opening clip's or the video's own?
   */
  const openingClip = introShows.own ? introShows.clip : null
  /** Whether the cold open is what is on screen right now, for the layers that show it. */
  const inIntroNow = timeline.intro > 0 && time < timeline.intro

  /** Put the opening clip's player at a moment inside its own trim. */
  const seekOpening = useCallback((into: number) => {
    const back = introVideoRef.current
    if (!back || !openingClip) return
    const at = intro?.background === 'clip' ? Math.max(0, into) : 0
    back.currentTime = Math.min(
      openingClip.trimStart + at + 0.001,
      Math.max(openingClip.trimEnd - 0.01, 0),
    )
  }, [openingClip, intro?.background])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => {
      setFrameWidth(entry.contentRect.width || CANVAS_W)
    })
    watch.observe(stage)
    return () => watch.disconnect()
  }, [clips.length])

  // A cold open that has just been switched on (or off) changes what the very start of
  // the video IS, so the preview goes back to the top rather than sitting in the middle
  // of an intro that no longer exists.
  useEffect(() => {
    const video = videoRef.current
    video?.pause()
    musicRef.current?.pause()
    setPlaying(false)
    setIndex(0)
    setTime(0)
    const opening = timeline.intro > 0
    phase.current = opening ? 'intro' : 'clip'
    lastDrawn.current = ''
    if (!opening) clearIntro()
    // The cold open shows the moment that was CHOSEN for it, which need not be the clip
    // that plays first - so the picture behind it comes from that clip, and the video
    // proper still starts from clip one the instant the intro is over.
    //
    // A clip brought in FOR the opening has its own player, so the clip player is simply
    // left holding clip one, ready for the moment the intro ends.
    const behind = opening && !openingClip ? introShows.clip : clips[0]
    if (opening) setIndex(openingClip ? 0 : introShows.index)
    if (video && behind) {
      video.currentTime = opening && !openingClip
        ? behind.trimStart + introShows.at + 0.001
        : behind.trimStart + 0.001
    }
    introVideoRef.current?.pause()
    seekOpening(0)
    // Only when the intro appears or disappears - not every time its length is nudged.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeline.intro > 0])

  // If clips are added, removed or reordered, don't point at a clip that has gone.
  useEffect(() => {
    if (index > clips.length - 1) {
      setIndex(0)
      setTime(0)
      setPlaying(false)
      phase.current = timeline.intro > 0 ? 'intro' : 'clip'
    }
  }, [clips.length, index])

  /** Draw everything on top of the picture. Only ever called when something has changed. */
  const redraw = useCallback((dim: number, shown: number | null) => {
    const canvas = canvasRef.current
    if (!canvas || !style) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    drawOverlay(ctx, {
      style,
      title,
      titleColors,
      subtitle,
      strapline,
      caption: (shown != null ? clips[shown]?.caption : clip?.caption) ?? '',
      rank: clips.length && shown != null ? rankOf(shown) : null,
      entries: railEntries,
      playing: clips.length ? shown : null,
      dim,
    })
  }, [style, title, titleColors, subtitle, strapline, clips, clip, rankOf, railEntries])

  /**
   * The opening mark, on a layer of its own UNDER the writing - which is exactly where the
   * export puts it, as its own picture over the first clip.
   *
   * It has its own canvas because it is the one thing that moves while a clip plays: giving
   * it one means a ring is redrawn thirty times a second instead of every word of the title.
   *
   * `at` is how far into the video we are. `null` draws it settled - which is what you need
   * while you are placing it, or you would be looking at it caught halfway through springing
   * in - and `false` takes it away.
   */
  const drawMark = useCallback((at: number | null | false, life: number) => {
    const ctx = markRef.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
    const opener = style?.opener
    if (at === false || !opener?.show) return
    drawOpener(ctx, opener, at == null ? SETTLED : openerBeat(opener, at, life))
  }, [style?.opener])

  /**
   * The cold open, in its three layers - the same three the export sends to ffmpeg.
   *
   * The picture is SCRAMBLED rather than blurred, and a mosaic is not something a browser
   * can do to a video, so it is redrawn here every frame by the same sum the render uses.
   * The writing over it is only the title; the words of the hook and the mark ride on the
   * moving layer above it.
   */
  const paintIntroPicture = useCallback(() => {
    const ctx = introRef.current?.getContext('2d')
    if (!ctx) return
    // Whose picture is behind the opening: the clip brought in for it, or the video's own.
    const video = openingClip ? introVideoRef.current : videoRef.current
    if (!intro || intro.background === 'black' || !video?.videoWidth) {
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
      return
    }
    // Scrambled, or straight - the engine has the same two ways of drawing it.
    if (intro.scramble) drawPixelated(ctx, video, video.videoWidth, video.videoHeight, intro.pixels)
    else drawCover(ctx, video, video.videoWidth, video.videoHeight)
  }, [intro, openingClip])

  const redrawIntroWriting = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || !style) return
    drawIntroWriting(ctx, { style, title, titleColors })
  }, [style, title, titleColors])

  /** Take the cold open off the screen: its picture goes, and the video shows through. */
  const clearIntro = useCallback(() => {
    introRef.current?.getContext('2d')?.clearRect(0, 0, CANVAS_W, CANVAS_H)
  }, [])

  /** The sound as the mark lands - the real file the engine made, not a stand-in. */
  const playOpenerSound = useCallback(() => {
    const opener = style?.opener
    if (!opener?.show || opener.sound === 'none' || muted) return
    const audio = new Audio(sfxUrl(opener.sound))
    audio.volume = Math.min(1, opener.soundVolume)
    audio.play().catch(() => { /* a missing sound is not worth interrupting anybody */ })
  }, [style?.opener, muted])

  // Anything about the look changed: draw it again straight away. While the settings for
  // the opening ring are being played with, it is shown whatever the clock says - otherwise
  // it would only ever be visible for its first second and could not be positioned at all.
  useEffect(() => {
    lastDrawn.current = ''
    if (phase.current === 'intro') {
      redrawIntroWriting()
      paintIntroPicture()
    } else {
      redraw(dimNow.current, clips.length ? safeIndex : null)
      drawMark(openerNow.current ? null : false, 0)
    }
  }, [redraw, drawMark, redrawIntroWriting, paintIntroPicture, safeIndex, clips.length])

  /** The little sound on a cut - the real file the engine made, not a stand-in. */
  const playCutSound = useCallback(() => {
    if (!sound || sound.sfx === 'none' || muted) return
    const audio = new Audio(sfxUrl(sound.sfx))
    audio.volume = Math.min(1, sound.sfxVolume)
    audio.play().catch(() => { /* a missing stinger is not worth interrupting anybody */ })
  }, [sound, muted])

  /**
   * Line up which lines have "already been said" with a moment in the video, and stop
   * whatever is mid-sentence. Anything before that moment counts as said, so jumping about
   * never makes a line go off twice; anything after it is due again.
   */
  const resyncSaid = useCallback((at: number) => {
    sayingRef.current?.pause()
    sayingRef.current = null
    saidRef.current = new Set(spoken.lines.filter((line) => line.at < at).map((line) => line.key))
    // The stingers follow the very same rule, so scrubbing back over a boom hears it again
    // and scrubbing forward past one does not set it off behind you.
    firedRef.current = new Set(memePlacements.filter((hit) => hit.at < at).map((hit) => hit.key))
  }, [spoken.lines, memePlacements])

  /** Move to a clip and start it from its trim point. */
  const goTo = useCallback((next: number, withSound: boolean) => {
    phase.current = 'clip'
    pendingSeek.current = null
    setIndex(next)
    setTime(timeline.starts[next] ?? 0)
    if (withSound && next > 0) playCutSound()
  }, [timeline, playCutSound])

  /**
   * Into the video proper, out of the cold open. The first clip goes back to its very
   * first frame - the whole point of the intro is that you see the opening again, this
   * time in focus and with nothing over it.
   */
  const startTheVideo = useCallback((andPlay: boolean) => {
    const video = videoRef.current
    const first = clips[0]
    clearIntro()
    introVideoRef.current?.pause()
    phase.current = 'clip'
    pendingSeek.current = null
    setIndex(0)
    setTime(timeline.starts[0] ?? 0)
    lastDrawn.current = ''
    if (video && first) {
      video.muted = false                 // the intro had it silent; the video itself is not
      video.currentTime = first.trimStart + 0.001
      if (andPlay) video.play().catch(() => { /* the clock carries on regardless */ })
    }
  }, [clips, timeline, clearIntro])

  /** Jump to a moment in the finished video. */
  const seek = useCallback(
    (global: number) => {
      if (!clips.length) return
      const clamped = Math.max(0, Math.min(global, timeline.total - 0.01))
      const where = locate(timeline, clamped)
      setTime(clamped)
      phase.current = where.inIntro ? 'intro' : where.inGap ? 'gap' : 'clip'
      phaseStart.current = performance.now() - where.gapProgress * (timeline.gaps[where.index] || 0) * 1000

      // Scrubbed into the cold open: the clock runs from the top of the intro, and the
      // picture behind it is the first clip at the same moment - so dragging through the
      // intro shows the opening going by, scrambled, exactly as it will.
      if (where.inIntro) {
        phaseStart.current = performance.now() - clamped * 1000
        if (openingClip) {
          // The opening clip runs on its own player, from its own trim.
          seekOpening(clamped)
          if (safeIndex !== 0) setIndex(0)
        } else {
          const behind = introShows.clip
          const opensAt = behind ? behind.trimStart + introShows.at : 0
          if (videoRef.current && behind) {
            videoRef.current.currentTime = intro?.background === 'clip'
              ? Math.min(opensAt + clamped, behind.trimEnd - 0.01)
              : opensAt + 0.001
          }
          if (safeIndex !== introShows.index) setIndex(introShows.index)
        }
        resyncSaid(clamped)
        lastDrawn.current = ''
        return
      }
      introVideoRef.current?.pause()
      clearIntro()
      if (videoRef.current) videoRef.current.muted = false

      const local = clips[where.index].trimStart + where.into
      if (where.index === safeIndex && videoRef.current) {
        videoRef.current.currentTime = local
      } else {
        pendingSeek.current = local
        setIndex(where.index)
      }
      const track = musicRef.current
      if (track && music?.duration) track.currentTime = clamped % music.duration
      resyncSaid(clamped)
    },
    [clips, timeline, safeIndex, music, resyncSaid, intro?.background, clearIntro, introShows,
      openingClip, seekOpening],
  )

  // A new clip is loaded: move to the right moment inside it, and keep playing if we were.
  function onLoadedMetadata() {
    const video = videoRef.current
    if (!video || !clip) return
    // Nudge past the exact start so the browser actually decodes and shows a frame,
    // instead of leaving the preview black until you press play.
    const target = pendingSeek.current ?? clip.trimStart
    video.currentTime = Math.min(target + 0.001, Math.max(clip.trimEnd - 0.01, 0))
    pendingSeek.current = null
    if (playing && phase.current !== 'gap') video.play().catch(() => setPlaying(false))
  }

  // Clicking a clip elsewhere in the app moves the preview to it.
  useEffect(() => {
    if (!jumpRequest.token || !clips.length) return
    const video = videoRef.current
    if (video) video.pause()
    musicRef.current?.pause()
    setPlaying(false)
    // -1 is "the very top of the video", which with a cold open means the cold open - the
    // only way to be shown what you are setting while you are setting it.
    if (jumpRequest.index < 0) {
      seek(0)
      return
    }
    const i = Math.min(jumpRequest.index, clips.length - 1)
    phase.current = 'clip'
    setTime(timeline.starts[i])
    if (i === safeIndex && video) video.currentTime = clips[i].trimStart + 0.001
    else { pendingSeek.current = null; setIndex(i) }
    resyncSaid(timeline.starts[i])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpRequest.token])

  // Some clips (usually HEVC) load but the browser cannot decode the picture, which
  // would leave the preview mysteriously black. Spot it and say so.
  function onLoadedData() {
    const video = videoRef.current
    if (video && clip && video.videoWidth === 0) markUnshowable(clip.id)
  }

  // Keep the sound levels in step with the Sound step without restarting anything. While
  // the video is running the heartbeat sets these every frame instead, because the voice
  // ducks them - this is what gets them right while it is paused.
  useEffect(() => {
    if (playing) return
    if (videoRef.current) videoRef.current.volume = muted ? 0 : Math.min(1, sound?.clipVolume ?? 1)
    if (musicRef.current) musicRef.current.volume = muted ? 0 : Math.min(1, sound?.musicVolume ?? 0)
  }, [sound?.clipVolume, sound?.musicVolume, muted, safeIndex, playing])

  // The heartbeat: follow the video, sit through the break, and redraw when it matters.
  useEffect(() => {
    function frame(now: number) {
      const video = videoRef.current
      const last = clips.length - 1

      if (clips.length && clip) {
        if (phase.current === 'intro') {
          // The cold open runs on its own clock. With the clip behind it the video is
          // playing underneath, scrambled; when it runs out of clip it simply holds, and
          // nothing about the intro's length changes.
          const elapsed = (now - phaseStart.current) / 1000
          // Nothing of the clip is HEARD under a cold open - the voice has it to itself,
          // which is what the render does too. Without this the preview would play the
          // chosen moment's sound over the hook and the export would not.
          if (video) video.muted = true
          // A clip brought in for the opening runs on its own player. The video's own then
          // has nothing to do but wait, wound back to clip one.
          const back = openingClip ? introVideoRef.current : video
          if (openingClip && video && !video.paused) video.pause()
          if (!playing) {
            phaseStart.current = now - elapsed * 1000
          } else if (elapsed >= timeline.intro) {
            startTheVideo(true)
          } else {
            setTime(elapsed)
            // Out of footage before the hook is finished? Hold on the last frame. How long
            // the intro runs has never depended on how much clip there was behind it.
            const until = openingClip ? openingClip.trimEnd : clip?.trimEnd
            if (back && intro?.background === 'clip' && until != null
                && back.currentTime >= until - 0.02) {
              back.pause()
            }
          }
        } else if (phase.current === 'clip' && video) {
          if (video.currentTime >= clip.trimEnd - 0.02) {
            video.pause()
            if (safeIndex < last) {
              if (timeline.gaps[safeIndex] > 0) {
                phase.current = 'gap'
                phaseStart.current = now
              } else {
                goTo(safeIndex + 1, playing)
              }
            } else if (timeline.ending > 0) {
              phase.current = 'tail'
              phaseStart.current = now
              // Looping back means the opening plays again, list and all, exactly as it
              // will in the finished file.
              if (ending?.mode === 'loop') goTo(0, false)
            } else {
              setPlaying(false)
              musicRef.current?.pause()
              setTime(timeline.total)
            }
          } else if (!video.paused) {
            setTime(timeline.starts[safeIndex] + (video.currentTime - clip.trimStart))
          }
        } else if (phase.current === 'gap') {
          const length = timeline.gaps[safeIndex] || 0
          const elapsed = (now - phaseStart.current) / 1000
          if (!playing) {
            phaseStart.current = now - elapsed * 1000
          } else if (elapsed >= length) {
            goTo(safeIndex + 1, true)
          } else {
            setTime(timeline.starts[safeIndex] + timeline.lengths[safeIndex] + elapsed)
          }
        } else if (phase.current === 'tail') {
          const elapsed = (now - phaseStart.current) / 1000
          if (playing && elapsed >= timeline.ending) {
            setPlaying(false)
            video?.pause()
            musicRef.current?.pause()
            setTime(timeline.total)
            phase.current = 'clip'
          } else if (playing) {
            setTime(timeline.total - timeline.ending + elapsed)
          } else {
            phaseStart.current = now - elapsed * 1000
          }
        }
      }

      // --- the voice ------------------------------------------------------------------
      // Started off the clock rather than off which clip is showing, because a line belongs
      // to a moment in the finished video, not to a clip - the hook and the closing line
      // have no clip of their own at all. These are the very files the export is handed.
      if (playing && !muted) {
        for (const line of spoken.lines) {
          if (saidRef.current.has(line.key)) continue
          if (time + 0.05 < line.at) continue
          saidRef.current.add(line.key)
          // Far enough past its moment to be a scrub rather than playback - saying it now
          // would put it over the wrong clip.
          if (time > line.at + 0.4) continue
          const file = spoken.soundFor.get(line.key)
          if (!file) continue
          sayingRef.current?.pause()
          const say = new Audio(voiceUrl(file))
          say.volume = Math.min(1, line.volume)
          sayingRef.current = say
          say.play().catch(() => { /* a line that will not play is not worth stopping for */ })
        }
      }

      // --- the meme stingers ----------------------------------------------------------
      // Off the clock as well, and for the same reason: a boom belongs to a MOMENT. Each one
      // is its own Audio so two can overlap, which is exactly what the mix does in the MP4 -
      // they are laid over everything else rather than ducking it.
      if (playing && !muted) {
        for (const hit of memePlacements) {
          if (firedRef.current.has(hit.key)) continue
          if (time + 0.05 < hit.at) continue
          firedRef.current.add(hit.key)
          // Well past its beat means the scrubber was dragged, not that the video reached it.
          if (time > hit.at + 0.4) continue
          const stinger = new Audio(memeUrl(hit.sound))
          stinger.volume = Math.min(1, hit.volume)
          stinger.play().catch(() => { /* a sound not on the computer yet is not worth stopping for */ })
        }
      }

      // The music and the clips get out of the way while a line is being spoken, by the
      // same sums the render uses - so the preview ducks in the same places, by the same
      // amount, for the same length.
      const under = duckAt(duckWindows(spoken.lines), time, style?.voice?.on ? style.voice.duck : 0)
      if (videoRef.current) {
        // Nothing of the clip is heard under the cold open - the render lays silence
        // there, so the preview must be silent too or the two would not match.
        const hush = phase.current === 'intro' ? 0 : 1
        videoRef.current.volume = muted ? 0 : Math.min(1, (sound?.clipVolume ?? 1) * under * hush)
      }
      if (musicRef.current) {
        musicRef.current.volume = muted ? 0 : Math.min(1, (sound?.musicVolume ?? 0) * under)
      }

      // --- what the picture and the writing should look like at this instant ---------
      const where = clips.length ? locate(timeline, time) : null
      const inIntro = phase.current === 'intro' && !!where?.inIntro
      const shown = where ? (phase.current === 'tail' && ending?.mode === 'loop' ? 0 : where.index) : null

      const dim = where && where.inGap && phase.current === 'gap' && gap
        ? gapDim(gap.kind, where.gapProgress)
        : 0
      dimNow.current = dim

      // The opening mark belongs to the START OF THE VIDEO, not to a clip, so it is read
      // off the clock rather than off which clip is on screen. With a cold open in front,
      // the start of the video IS the cold open, and the mark lives there.
      const showOpener = clips.length > 0 && time < markSeconds

      if (inIntro) {
        // The whole cold open, redrawn: the scrambled picture, and over it the words of
        // the hook as they are said with the mark springing in beside them.
        paintIntroPicture()
        const ctx = markRef.current?.getContext('2d')
        const said = hookLine ? time - hookLine.at : -1
        const chunk = hookLine ? chunkAt(hookChunks, said) : null
        if (ctx && style) {
          drawIntroMoment(ctx, {
            style,
            words: chunk?.text ?? '',
            at: playing ? time : null,
            markLife: markSeconds,
          })
        }
        openerNow.current = showOpener
        markShown.current = showOpener
      } else {
        if (introShown.current) clearIntro()
        openerNow.current = showOpener
        // Redrawn every frame while it is up, which is what lets it spring in at all. It
        // sits alone on its layer, so that costs one ring rather than a screen full of
        // writing. Paused, it is drawn settled: you cannot place a mark you are only
        // seeing mid-flight.
        if (showOpener) drawMark(playing ? time : null, markSeconds)
        else if (markShown.current) drawMark(false, markSeconds)
        markShown.current = showOpener
      }
      introShown.current = inIntro

      const stage = stageRef.current
      if (video && stage && where && clip && !inIntro) {
        const mode = motionFor(clips[where.index], where.index, style?.motion)
        const progress = timeline.lengths[where.index]
          ? where.into / timeline.lengths[where.index]
          : 0
        // A zoom break rides ON TOP of whatever push the clip already had, exactly as the
        // render does it - the break's zoom is a second stage over the finished picture.
        const inBreak = where.inGap && phase.current === 'gap' && !!gap
        const breakZoom = inBreak ? gapScale(gap!.kind, where.gapProgress) : 1

        // Everything after the first clip may still be coming out of the break before it.
        const settle = settleSeconds(timeline.lengths[where.index] ?? 0)
        const settling = !!gap && where.index > 0 && !where.inGap && settle > 0
        const settleAt = settling ? where.into / settle : 1
        const carried = settling ? settleScale(gap!.kind, settleAt) : 1

        const scale = (phase.current === 'tail' && ending?.mode === 'loop'
          ? 1
          : motionScale(mode, style?.motion.amount ?? 0, progress)) * breakZoom * carried
        stage.style.transform = scale === 1 ? '' : `scale(${scale.toFixed(4)})`

        // The smear that sells the whip. It is written in pixels of a 1080-wide frame, so
        // it has to come down to the size this preview is actually being shown at.
        const blur1080 = inBreak
          ? gapBlur(gap!.kind, where.gapProgress)
          : settling ? settleBlur(gap!.kind, settleAt) : 0
        const shownWidth = stage.clientWidth || CANVAS_W
        const blur = blur1080 * (shownWidth / CANVAS_W)
        stage.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : ''
      }

      // Redrawing 1080x1920 of text every frame would be wasteful, so it only happens
      // when the clip on screen changes or the break has visibly moved on.
      const key = inIntro ? 'intro' : `${shown}|${Math.round(dim * 50)}`
      if (key !== lastDrawn.current) {
        lastDrawn.current = key
        if (inIntro) redrawIntroWriting()
        else redraw(dim, shown)
      }

      rafRef.current = requestAnimationFrame(frame)
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [clip, safeIndex, clips, timeline, playing, time, goTo, redraw, drawMark, style,
    style?.motion, style?.opener, style?.voice, gap, ending, intro, spoken, muted, sound,
    startTheVideo, paintIntroPicture, redrawIntroWriting, clearIntro, hookLine, hookChunks,
    markSeconds, openingClip, memePlacements])

  function togglePlay() {
    const video = videoRef.current
    if (!video || !clips.length) return
    if (playing) {
      video.pause()
      introVideoRef.current?.pause()
      musicRef.current?.pause()
      // A line left talking over a paused picture is the one thing here that sounds broken.
      sayingRef.current?.pause()
      setPlaying(false)
    } else {
      if (time >= timeline.total - 0.05) seek(0)
      else resyncSaid(time)
      // The mark lands as the video starts, so its sound goes with the press of play. Worked
      // out from where playback is ABOUT to begin, which after a rewind is not where it is.
      const from = time >= timeline.total - 0.05 ? 0 : time
      if (from < markSeconds) playOpenerSound()
      const track = musicRef.current
      if (track) {
        if (music?.duration) track.currentTime = time % music.duration
        track.play().catch(() => { /* music is a bonus, never a blocker */ })
      }
      // The cold open runs on its own clock. The picture under it only rolls when it is
      // the clip that is behind it; a held frame or a black screen just sits there.
      if (phase.current === 'intro') {
        phaseStart.current = performance.now() - from * 1000
        // Whichever player is behind the opening - the clip brought in for it, or the
        // video's own showing a moment of itself.
        const back = openingClip ? introVideoRef.current : video
        if (openingClip) video.pause()
        if (intro?.background === 'clip') {
          back?.play().catch(() => { /* the intro runs on the clock either way */ })
        } else {
          back?.pause()
        }
        setPlaying(true)
        return
      }
      // In a break the picture is meant to be still, so only the clock runs on.
      if (phase.current === 'gap' || (phase.current === 'tail' && ending?.mode !== 'loop')) {
        phaseStart.current = performance.now() - (time - timeline.starts[safeIndex] - timeline.lengths[safeIndex]) * 1000
        setPlaying(true)
      } else {
        video.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
      }
    }
  }

  return (
    <div className="preview">
      <div className="phone">
        {clip ? (
          // The patch over burned-in subtitles lives INSIDE the moving part, exactly as the
          // export puts it on the picture before any push - so it travels with the writing
          // instead of sliding off it.
          <div className="stage" ref={stageRef}>
            <video
              ref={videoRef}
              src={clipUrl(clip)}
              muted={muted}
              playsInline
              preload="auto"
              onLoadedMetadata={onLoadedMetadata}
              onLoadedData={onLoadedData}
              onClick={togglePlay}
              style={{ transform: coverPlan ? cutTransform(coverPlan) : undefined }}
            />
            {coverPlan && coverPlan.mode !== 'cut' && (
              <div
                className={`subs-patch ${coverPlan.mode}`}
                style={{
                  top: `${(coverPlan.top * 100).toFixed(3)}%`,
                  height: `${((coverPlan.bottom - coverPlan.top) * 100).toFixed(3)}%`,
                  ...(coverPlan.mode === 'block'
                    ? { background: coverPlan.color }
                    : { backdropFilter: `blur(${previewBlur.toFixed(2)}px)` }),
                }}
              />
            )}
          </div>
        ) : (
          <div className="empty">
            Your video appears here once you add clips.
          </div>
        )}
        {/* The clip brought in for the opening, on a player of its own - the cold open's
            own input, exactly as the export gives it one. It is only ever SEEN through the
            canvas below, which is where the scramble (or the lack of one) happens, but it
            is laid out at full size all the same so the browser keeps decoding it. */}
        {openingClip && (
          <video
            ref={introVideoRef}
            src={clipUrl(openingClip)}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={() => seekOpening(Math.min(time, timeline.intro))}
            style={{ opacity: inIntroNow ? 1 : 0, pointerEvents: 'none' }}
          />
        )}
        {/* Under the writing, over the picture - the order the export composites them in.
            The scrambled picture goes under both, because in the cold open it IS the
            picture. */}
        <canvas ref={introRef} width={CANVAS_W} height={CANVAS_H} />
        <canvas ref={markRef} width={CANVAS_W} height={CANVAS_H} />
        <canvas ref={canvasRef} width={CANVAS_W} height={CANVAS_H} />

        {clip && unshowable.includes(clip.id) && (
          <div className="empty cannot-show">
            <div>
              <strong>This clip will not show here</strong>
              <p style={{ marginTop: 8 }}>
                Your browser cannot display this kind of video file. It is fine - it will
                still be in your finished video, exactly as normal.
              </p>
              <button
                className="btn primary"
                disabled={converting === clip.id}
                onClick={() => convertClip(clip.id)}
              >
                {converting === clip.id ? 'Working on it...' : 'Re-save it so I can see it'}
              </button>
            </div>
          </div>
        )}
      </div>

      {music && <audio ref={musicRef} src={musicUrl(music)} loop preload="auto" hidden />}

      <div className="transport">
        <button className="btn primary" onClick={togglePlay} disabled={!clips.length} style={{ minWidth: 104 }}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          className="scrub"
          type="range"
          min={0}
          max={Math.max(timeline.total, 0.1)}
          step={0.05}
          value={time}
          disabled={!clips.length}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Move through the video"
        />
        <span className="time">{clock(time)} / {clock(timeline.total)}</span>
      </div>

      <div className="marks" aria-hidden>
        {clips.map((c, i) => (
          <div
            key={c.id}
            className={`mark${i === safeIndex ? ' on' : ''}`}
            style={{ flex: timeline.lengths[i] || 1 }}
          />
        ))}
      </div>

      <div className="transport">
        <button className="btn small ghost" onClick={() => setMuted((m) => !m)} disabled={!clips.length}>
          {muted ? 'Sound is off' : 'Sound is on'}
        </button>
        <span className="hint" style={{ margin: 0 }}>
          {!clips.length
            ? 'No clips yet'
            : time < timeline.intro
              ? 'The intro'
              : `Clip ${safeIndex + 1} of ${clips.length}`}
        </span>
      </div>
    </div>
  )
}
