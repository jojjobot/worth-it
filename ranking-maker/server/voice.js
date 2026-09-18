// The spoken lines: the hook over the opening, the number and description on each clip,
// and the line at the end that asks for the follow.
//
// Nothing is shipped as an audio file. Windows says the words, ffmpeg then shapes what
// came back, and the result is kept in data/voice - the same bargain as the cut stingers,
// and for the same reason: the page plays THAT file in the preview, so what you hear while
// you are choosing is the file that goes into the MP4.
//
// --- why the voices are named after other people's voices ------------------------------
//
// Nearly every ranking video on TikTok and Shorts is read by one of a very small set of
// voices, and a viewer recognises the format by them before a word has registered. The
// biggest by a distance is TikTok's own default female reader - the one everybody calls
// Jessie, really the voice of radio host Kat Callaghan - followed by TikTok's male
// "narrator", and on the bigger faceless channels a deep documentary-style narrator.
//
// None of those are ours to use, and this app never sends your words anywhere, so each
// preset here is a RECREATION: the closest voice this computer actually has, plus the
// speed, pitch and processing that make up the rest of the impression. The processing is
// most of it. TikTok's reader reaches a viewer as mono, hard-compressed and cut off above
// about 12 kHz, because that is what the app serves; a clean neural voice played flat
// sounds like an audiobook next to it, and a viewer feels the difference even if they
// could not name it.
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, statSync, writeFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { keyState, readKey, speakLine } from './eleven.js'
import { findFfmpeg } from './ffmpeg.js'
import { TMP_DIR, VOICE_DIR, ensureFolders } from './paths.js'

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'voice.ps1')

/** Long enough for a hook line, short enough that nobody renders an audiobook by mistake. */
export const MAX_LINE = 220
/** Past this a line stops being a hook and starts being a podcast. */
export const MAX_SECONDS = 15
/** A line you recorded yourself may run a little longer than one this app says - but only a little. */
export const MAX_OWN_SECONDS = 20

/**
 * The colour of each voice, as an ffmpeg chain.
 *
 * `tiktokBand` is the one that does the most work: dropping to 24 kHz and coming back
 * throws away everything above 12 kHz, which is exactly the ceiling a TikTok-read line
 * arrives with. Without it a neural voice is too clean to read as "a TikTok voice", however
 * well the voice itself matches.
 */
const tiktokBand = ['aresample=24000', 'aresample=48000']
/** Loud, close and even - a phone speaker in a noisy room flattens everything else out. */
const punchy = 'acompressor=threshold=0.05:ratio=6:attack=5:release=90:makeup=2'
const gentle = 'acompressor=threshold=0.08:ratio=3:attack=12:release=200:makeup=1.5'

/**
 * The voices offered on screen. Each one says which voice it would LIKE, in order, and is
 * matched against whatever this computer really has - so the same preset works on a machine
 * with the neural voices installed and on one with nothing but David and Zira.
 *
 * `rate` and `pitch` are baked into the preset because they are part of the impression,
 * not a preference. The slider in the app moves on top of them.
 */
export const PRESETS = {
  jessie: {
    label: 'Jessie',
    note: 'The TikTok one. Bright, quick, female - the voice on more ranking videos than every other put together.',
    wants: {
      gender: 'Female',
      locale: 'en-US',
      names: ['Aria', 'Jenny', 'Ava', 'Emma', 'Michelle', 'Sara', 'Nancy', 'Zira'],
    },
    rate: 1.08,
    pitch: 1.03,
    shape: ['highpass=f=110', 'equalizer=f=3200:width_type=o:w=1.4:g=4', punchy, ...tiktokBand],
  },
  narrator: {
    label: 'Narrator',
    note: "TikTok's male reader. Level and matter-of-fact, which makes a daft list sound like a fact.",
    wants: {
      gender: 'Male',
      locale: 'en-US',
      names: ['Guy', 'Christopher', 'Andrew', 'Brian', 'Eric', 'Steffan', 'Mark', 'David'],
    },
    rate: 1.05,
    pitch: 1,
    shape: ['highpass=f=90', 'equalizer=f=2600:width_type=o:w=1.5:g=3', punchy, ...tiktokBand],
  },
  deep: {
    label: 'Deep narrator',
    note: 'The slow, heavy documentary voice the big faceless channels use. Best over a serious list.',
    wants: {
      gender: 'Male',
      locale: 'en-US',
      names: ['Christopher', 'Guy', 'Brian', 'Andrew', 'Eric', 'David', 'Mark'],
    },
    rate: 0.96,
    pitch: 0.92,
    // No band limit: this style is sold on sounding EXPENSIVE, so it keeps its top end and
    // gets weight underneath instead.
    shape: ['highpass=f=60', 'equalizer=f=140:width_type=o:w=1.2:g=4', 'equalizer=f=4000:width_type=o:w=1.5:g=2', gentle],
  },
  hype: {
    label: 'Hype',
    note: 'Fast and loud, barely drawing breath. Good over fails, crashes and anything chaotic.',
    wants: {
      gender: 'Female',
      locale: 'en-US',
      names: ['Ava', 'Aria', 'Jenny', 'Emma', 'Michelle', 'Zira'],
    },
    rate: 1.22,
    pitch: 1.06,
    shape: [
      'highpass=f=130',
      'equalizer=f=3600:width_type=o:w=1.4:g=5',
      'acompressor=threshold=0.03:ratio=9:attack=3:release=70:makeup=3',
      ...tiktokBand,
    ],
  },
  british: {
    label: 'British',
    note: "TikTok's UK voice. Dry and a bit posh - it makes a ranking sound like a verdict.",
    wants: {
      gender: 'Male',
      locale: 'en-GB',
      names: ['Ryan', 'Thomas', 'Oliver', 'George', 'Alfie', 'Ethan', 'Mark'],
    },
    rate: 1.02,
    pitch: 1,
    shape: ['highpass=f=90', 'equalizer=f=2800:width_type=o:w=1.5:g=3', punchy, ...tiktokBand],
  },

  /**
   * Snap, from ElevenLabs. The one voice here that is not made on this computer (eleven.js).
   *
   * It is a PERFORMANCE, not a reading, and that changes what should be done to it. The
   * Windows voices are pushed hard because they arrive flat and have to be made to sound
   * like a phone app; this one arrives already acted, already close, already the character.
   * So it keeps its own pitch and its own pace, keeps its top end, and is only levelled to
   * sit with the others - the band limit and the heavy compression that make Zira pass for
   * a TikTok voice would take this one further from itself, not closer.
   */
  snap: {
    label: 'Snap',
    note: 'The character voice, straight from ElevenLabs. Needs your own key and an internet connection - the rest of the app never leaves this computer.',
    source: 'online',
    voiceId: 'gWaDC0oXAheKoZfljzuI',
    rate: 1,
    pitch: 1,
    shape: ['highpass=f=70', gentle],
  },
}

export const PRESET_NAMES = Object.keys(PRESETS)
/** A voice that is fetched rather than made here. Costs money per line, so it is never spoken unasked. */
export const isOnline = (name) => PRESETS[name]?.source === 'online'
export const isPreset = (name) => Object.hasOwn(PRESETS, String(name))

const clamp = (value, low, high) => Math.max(low, Math.min(high, Number(value) || 0))

// --- what this computer can actually say ------------------------------------------------

/**
 * A voice is a NEURAL one if it says so in its own name - "Microsoft Aria (Natural)",
 * "Microsoft AvaMultilingual". Which engine answered proves nothing: on a computer with no
 * natural voices added, WinRT hands back the very same David and Zira that SAPI does, so
 * believing the engine would have the app announcing a neural voice that is not there.
 */
const NEURAL = /natural|multilingual|neural/i

let cachedVoices = null

function runPowerShell(args, { timeout = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    // powershell.exe on purpose, never pwsh: PowerShell 7 cannot load the WinRT types the
    // natural voices live behind, so on 7 they would quietly cease to exist.
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args],
      { windowsHide: true },
    )
    let out = ''
    let err = ''
    const timer = setTimeout(() => { child.kill(); reject(new Error('VOICE_TIMEOUT')) }, timeout)
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { err += d })
    child.on('error', () => { clearTimeout(timer); reject(new Error('NO_SPEECH')) })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(out)
      else reject(new Error(/NO_TEXT/.test(err) ? 'NO_TEXT' : 'VOICE_FAILED'))
    })
  })
}

/**
 * Every voice installed, both engines, newest and best first. Asked once and kept - it
 * takes a second or two, and voices do not appear while the app is open.
 */
export async function listVoices({ refresh = false } = {}) {
  if (cachedVoices && !refresh) return cachedVoices

  let found = []
  try {
    const raw = await runPowerShell(['-Mode', 'list'], { timeout: 30000 })
    const parsed = JSON.parse(raw || '[]')
    if (Array.isArray(parsed)) found = parsed
  } catch {
    found = [] // no speech at all is a thing the app has to survive, not crash on
  }

  const voices = found
    .filter((v) => v?.id && (v.engine === 'winrt' || v.engine === 'sapi'))
    .map((v) => ({ ...v, neural: NEURAL.test(String(v.name || '')) }))

  cachedVoices = {
    voices,
    /** True once a real neural voice is installed. Everything on screen turns on this. */
    hasNeural: voices.some((v) => v.neural),
    /** False when this computer cannot speak at all - rare, but it must not crash the app. */
    canSpeak: voices.length > 0,
  }
  return cachedVoices
}

/** Score how well one installed voice suits a preset. Higher is better; below 0 is a no. */
function score(voice, wants) {
  const name = String(voice.name || '')
  let points = 0

  const wanted = wants.names.findIndex((n) => name.toLowerCase().includes(n.toLowerCase()))
  if (wanted >= 0) points += 100 - wanted * 5

  // A neural voice beats any amount of name matching - the gap between Aria and Zira is
  // far bigger than the gap between Aria and Jenny.
  if (voice.neural) points += 300
  // Where the same voice exists in both engines, Windows' own is the better recording:
  // "Microsoft Zira" is the one Windows speaks with, "Microsoft Zira Desktop" the old one.
  if (voice.engine === 'winrt') points += 25

  const locale = String(voice.locale || '')
  if (locale.toLowerCase().startsWith(wants.locale.toLowerCase())) points += 40
  else if (locale.toLowerCase().startsWith('en')) points += 15
  else points -= 60 // a German voice reading English is worse than the wrong sex

  if (String(voice.gender || '').toLowerCase() === wants.gender.toLowerCase()) points += 30

  return points
}

/**
 * Which real voice a preset gets on this computer. Null when there is nothing to speak
 * with at all - which is not an error, only a reason to say so on screen.
 */
export async function voiceFor(preset) {
  const wanted = PRESETS[preset]
  if (!wanted) throw new Error('UNKNOWN_VOICE')

  // An online voice is the same voice on every computer - that is the whole point of it -
  // so there is nothing to match and nothing that can be missing but the key.
  if (wanted.source === 'online') {
    return { id: wanted.voiceId, name: `${wanted.label} (ElevenLabs)`, engine: 'eleven', neural: true }
  }

  const { voices } = await listVoices()
  if (!voices.length) return null

  return voices
    .map((voice) => ({ voice, points: score(voice, wanted.wants) }))
    .sort((a, b) => b.points - a.points)[0].voice
}

/** What the app says about the voices, in words somebody can act on. */
export async function voiceReport() {
  const { voices, hasNeural, canSpeak } = await listVoices()

  const key = keyState()

  const presets = []
  for (const name of PRESET_NAMES) {
    const voice = await voiceFor(name)
    presets.push({
      name,
      label: PRESETS[name].label,
      note: PRESETS[name].note,
      /** The real voice doing it here, so nobody has to guess what they are about to hear. */
      using: voice ? voice.name : null,
      neural: Boolean(voice?.neural),
      /** Fetched rather than made here: costs money, needs a key, and is never spoken unasked. */
      online: isOnline(name),
      /** An online voice with no key saved yet cannot say anything, and the page says so. */
      ready: isOnline(name) ? key.saved : Boolean(voice),
    })
  }

  return {
    // One online voice is enough to be able to speak, whatever Windows has or has not got.
    canSpeak: canSpeak || key.saved,
    hasNeural,
    count: voices.length,
    presets,
    /** Whether a key is saved, and its last four characters - never the key itself. */
    key,
    /**
     * Said on screen when this computer has only the old voices. It is written as a MAY,
     * on purpose: Windows keeps its natural voices in more than one place, and the ones
     * Narrator downloads are not always handed to other apps. If adding one does work, the
     * app picks it up by itself and every voice below improves at once; if it does not,
     * nothing here breaks and the presets carry on as they are.
     */
    upgrade: hasNeural ? null
      : 'These are the voices built into Windows, which are a little robotic. If your Windows '
        + 'offers natural voices - Settings, then Time & language, then Speech, then Manage '
        + 'voices - adding an English one may make every voice here sound far closer to the '
        + 'real thing. The app will find it on its own the next time it starts. Nothing here '
        + 'stops working if it does not.',
  }
}

// --- saying one line ---------------------------------------------------------------------

/**
 * atempo will not take any factor you like, so a big change is done as several smaller
 * ones multiplied together. It is the speed control that keeps the pitch where it was,
 * which is why speed is done here and not by telling Windows to talk faster.
 */
function tempoSteps(factor) {
  const steps = []
  let left = factor
  while (left > 2) { steps.push('atempo=2.0'); left /= 2 }
  while (left < 0.5) { steps.push('atempo=0.5'); left /= 0.5 }
  if (Math.abs(left - 1) > 0.001) steps.push(`atempo=${left.toFixed(4)}`)
  return steps
}

/**
 * The whole chain from what Windows said to what goes in the video.
 *
 * Pitch first, because the only way to move it with stock ffmpeg is to play the sound
 * faster and then slow it back down - so the tempo correction has to happen before the
 * speed the user actually asked for is applied on top.
 */
function shapeFor(preset, speed) {
  const { pitch, rate, shape } = PRESETS[preset]
  const steps = ['aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=mono']

  if (Math.abs(pitch - 1) > 0.001) {
    steps.push(`asetrate=${Math.round(48000 * pitch)}`, 'aresample=48000', ...tempoSteps(1 / pitch))
  }
  steps.push(...tempoSteps(rate * speed))
  steps.push(...shape)
  // Every line lands at the same loudness whichever voice said it, so swapping voices does
  // not send somebody back to the volume slider. A shade louder than the clips, because a
  // line nobody can make out over the music is a line that hooks nobody.
  steps.push('loudnorm=I=-14:TP=-1.5:LRA=7', 'aresample=48000', 'aformat=channel_layouts=stereo')
  return steps.join(',')
}

/** Anything that changes how a line SOUNDS goes in the name, so a stale wav cannot survive a change. */
function recipeOf({ text, preset, speed, voiceId }) {
  return `${preset}|${speed.toFixed(3)}|${voiceId}|${shapeFor(preset, speed)}|${text}`
}

export function linePath(recipe) {
  const tag = createHash('sha1').update(recipe).digest('hex').slice(0, 16)
  return path.join(VOICE_DIR, `line-${tag}.wav`)
}

function probeSeconds(file) {
  const { ffprobePath } = findFfmpeg()
  if (!ffprobePath) return Promise.resolve(0)
  return new Promise((resolve) => {
    const child = spawn(ffprobePath, [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file,
    ], { windowsHide: true })
    let out = ''
    child.stdout.on('data', (d) => { out += d })
    child.on('error', () => resolve(0))
    child.on('close', () => resolve(Number(String(out).trim()) || 0))
  })
}

/**
 * Make sure one spoken line exists on disk, and say where it is and how long it runs.
 * Already made? Then nothing happens at all - which is what makes the preview instant
 * once you have heard a line, and what stops a render re-speaking the same words.
 */
export async function ensureLine({ text, preset = 'jessie', speed = 1 }) {
  ensureFolders()

  const words = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LINE)
  if (!words) throw new Error('NO_TEXT')
  if (!isPreset(preset)) throw new Error('UNKNOWN_VOICE')
  const rate = clamp(speed || 1, 0.6, 1.8)

  const voice = await voiceFor(preset)
  if (!voice) throw new Error('NO_SPEECH')

  const recipe = recipeOf({ text: words, preset, speed: rate, voiceId: voice.id })
  const file = linePath(recipe)
  if (existsSync(file) && statSync(file).size > 2000) {
    return { file, seconds: await probeSeconds(file), voice: voice.name, engine: voice.engine }
  }

  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  // Only now, after the cache has been asked. A line said once keeps working with no key and
  // no internet - which matters, because re-opening an old video must not cost anything.
  const online = PRESETS[preset].source === 'online'
  if (online && !readKey()) throw new Error('NO_KEY')

  // The words go to Windows in a file of their own. A hook line is somebody's writing and
  // may hold quotes and apostrophes; putting it on a command line would mangle it.
  //
  // The scratch goes in the tmp folder rather than beside the finished line, so that the
  // voice folder only ever holds finished lines. A half-written file appearing and
  // vanishing in there is the sort of thing anything watching the folder trips over.
  const stem = path.join(TMP_DIR, `say-${randomUUID()}`)
  const textFile = `${stem}.txt`
  const rawFile = `${stem}.raw.${online ? 'mp3' : 'wav'}`
  if (!online) writeFileSync(textFile, words, 'utf8')

  try {
    if (online) {
      // Their sound arrives as mp3 bytes and is put on disk unshaped, exactly where Windows
      // would have put its wav. Everything after this line is the same for both - the same
      // shaping, the same levelling, the same file name made from the same recipe - which is
      // why an online voice needs no separate path through the preview or the render.
      writeFileSync(rawFile, await speakLine({ text: words, voiceId: voice.id }))
    } else {
      await runPowerShell([
        '-Mode', 'speak',
        '-Engine', voice.engine,
        '-Voice', voice.id,
        '-TextFile', textFile,
        '-OutFile', rawFile,
      ])
    }
    if (!existsSync(rawFile) || statSync(rawFile).size < 1000) throw new Error('VOICE_FAILED')

    await new Promise((resolve, reject) => {
      const child = spawn(ffmpegPath, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', rawFile,
        '-af', shapeFor(preset, rate),
        '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le',
        file,
      ], { windowsHide: true })
      child.on('error', () => reject(new Error('NO_FFMPEG')))
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('VOICE_FAILED'))))
    })
  } finally {
    for (const scrap of [textFile, rawFile]) {
      try { rmSync(scrap, { force: true }) } catch { /* a leftover scratch file is not worth an error */ }
    }
  }

  if (!existsSync(file)) throw new Error('VOICE_FAILED')
  return { file, seconds: await probeSeconds(file), voice: voice.name, engine: voice.engine }
}

/** Everything this app will take as a recording of your own. */
export const OWN_AUDIO = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.flac', '.webm'])

/** A line that was imported rather than spoken. The name is how the page asks for it back. */
export const ownPath = (sound) => path.join(VOICE_DIR, path.basename(String(sound || '')))
export const isOwnSound = (sound) => /^own-[a-f0-9-]{36}\.wav$/.test(String(sound || ''))

/**
 * Take an audio file somebody made elsewhere - in ElevenLabs, or anywhere else - and make it
 * into a line this app can use.
 *
 * It is RE-MADE rather than merely copied, and that is the whole job. A downloaded mp3
 * arrives at whatever loudness that website felt like, and the app's own lines are all
 * levelled to -14 LUFS so that the ducking, the music and the clip sound all sit where they
 * were designed to. An import that skipped this would be the one line in the video that is
 * too quiet to hear or loud enough to clip - so it is put through the same last few steps of
 * the same chain the spoken lines end with.
 */
export async function bringInOwnLine(source) {
  ensureFolders()
  const { ffmpegPath } = findFfmpeg()
  if (!ffmpegPath) throw new Error('NO_FFMPEG')

  const file = path.join(VOICE_DIR, `own-${randomUUID()}.wav`)
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', source,
      '-af', 'aformat=sample_fmts=fltp:sample_rates=48000,loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000,aformat=channel_layouts=stereo',
      '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le',
      file,
    ], { windowsHide: true })
    child.on('error', () => reject(new Error('NO_FFMPEG')))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('BAD_RECORDING'))))
  })

  if (!existsSync(file) || statSync(file).size < 2000) {
    try { rmSync(file, { force: true }) } catch { /* nothing to clean up */ }
    throw new Error('BAD_RECORDING')
  }

  const seconds = await probeSeconds(file)
  if (!seconds) {
    try { rmSync(file, { force: true }) } catch { /* nothing to clean up */ }
    throw new Error('BAD_RECORDING')
  }
  return { sound: path.basename(file), seconds }
}

/**
 * Make every line of a video at once, keeping the running order and dropping any that
 * cannot be spoken. A video is not worth failing to render over one line - if a line will
 * not speak, the video still comes out, just without it.
 */
export async function ensureLines(lines) {
  const made = []
  for (const line of Array.isArray(lines) ? lines : []) {
    const at = Math.max(0, Number(line?.at) || 0)
    try {
      // A line the user recorded elsewhere is already on disk and already levelled. There is
      // nothing to say, nothing to fetch and nothing to pay for - only a file to place.
      if (isOwnSound(line?.sound)) {
        const file = ownPath(line.sound)
        if (!existsSync(file)) continue
        const seconds = await probeSeconds(file)
        if (seconds > 0) made.push({ file, at, seconds, volume: clamp(line?.volume ?? 1, 0, 2) })
        continue
      }

      const { file, seconds } = await ensureLine({
        text: line?.text,
        preset: line?.preset,
        speed: line?.speed,
      })
      if (seconds > 0 && seconds <= MAX_SECONDS) {
        made.push({ file, at, seconds, volume: clamp(line?.volume ?? 1, 0, 2) })
      }
    } catch {
      // Said nothing, said it quietly. The rest of the video is unaffected.
    }
  }
  return made.sort((a, b) => a.at - b.at)
}
