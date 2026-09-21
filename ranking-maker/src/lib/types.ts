import type { MemeHit } from './memes'

export type Clip = {
  id: string
  file: string          // the copy living in the media folder
  name: string          // the name you dropped in, shown on the card
  duration: number      // seconds, the whole file
  width: number
  height: number
  hasAudio: boolean
  videoCodec?: string   // e.g. h264, hevc - some codecs the browser cannot display
  trimStart: number     // seconds into the file where your bit starts
  trimEnd: number       // ...and where it ends
  caption: string       // the line shown while this clip plays
  label: string         // the short name revealed on the side list when this clip plays
  rank: number | null   // only used when numbers are stuck to clips
  /** Slow push for this one clip. 'default' follows the whole-video setting. */
  motion?: MotionMode | 'default'
  /** How burned-in subtitles on this clip are hidden. Missing = there are none. */
  subs?: SubCover | null
}

/**
 * What is done about writing that is burned into somebody else's clip.
 * 'clean' takes the letters out and leaves the picture around them alone, 'cut' throws that
 * end of the picture away and fills the frame again, 'blur' smears the whole band until
 * nothing can be read, 'block' lays a solid bar over it.
 */
export type SubMode = 'clean' | 'cut' | 'blur' | 'block'
export type SubCover = {
  mode: SubMode
  /** The band, measured on the FINISHED 9:16 frame. 0 = top of the video, 1 = bottom. */
  y: number
  height: number
  /** The bar's colour. Only used by 'block'. */
  color: string
}

export type TextStyle = {
  fontSize: number
  color: string
  highlightColor: string
  outlineColor: string
  outlineWidth: number
  y: number             // 0 = top of the video, 1 = bottom
  allCaps: boolean
}

export type BadgeStyle = TextStyle & { show: boolean }

/** Captions can be turned off entirely - the side list may already say it all. */
export type CaptionStyle = TextStyle & { show: boolean }

/** The solid block that sits behind the title, so the writing reads over any clip. */
export type PanelStyle = {
  show: boolean
  color: string
  opacity: number       // 0 = invisible, 1 = solid
  width: number         // share of the video's width, 0 to 1
  height: number        // share of the video's height, 0 to 1
  radius: number        // corner rounding in pixels
}

/** The 1-2-3-4-5 list down the side that reveals each name as its clip plays. */
export type RailStyle = {
  show: boolean
  side: 'left' | 'right'
  order: 'countup' | 'countdown'   // 1 at the top, or the biggest number at the top
  /**
   * Let the list look after itself: it takes the biggest size that fits in whatever room
   * the title, the teaser and the writing along the bottom have left, and sits itself in
   * the middle of that room. A longer title then costs you nothing - the list re-fits as
   * you type instead of having to be made smaller by hand. Off leaves every number below
   * exactly as you set it.
   */
  autoFit: boolean
  /** Fitting: the biggest the numbers may get. It only ever comes out at this or smaller. */
  maxFontSize: number
  /** The names, as a share of the number size. Fitting may go below it, never above. */
  nameScale: number
  /** How much of the video's width the list may take, 0 to 1, names included. */
  widthShare: number
  fontSize: number
  color: string          // a number whose clip has not played yet
  activeColor: string    // the number playing right now
  nameColor: string
  outlineColor: string
  outlineWidth: number
  panelColor: string
  panelOpacity: number
  y: number              // middle of the list, 0 = top of the video, 1 = bottom
  spacing: number        // gap between rows, 1 = tight
  keepRevealed: boolean  // names already shown stay on screen
}

/**
 * What is behind the intro: the first seconds of the video playing, the very first frame
 * held still, or nothing at all.
 */
export type IntroBackground = 'clip' | 'freeze' | 'black'

/** The auto subtitles under the intro - the spoken hook, written up as it is said. */
export type IntroSubsStyle = CaptionStyle & {
  /** How many words appear at a time. 1 is the karaoke look; 3 reads more like a sentence. */
  words: number
}

/**
 * The cold open: a few seconds in front of the video where the picture is PIXELATED out,
 * the title is the only thing readable, and the voice says the hook over it. Then the
 * video starts properly from its first frame - so with the clip behind it you see the
 * opening of clip one twice, once scrambled with the voice over it and once for real.
 *
 * The opening ring or arrow belongs to the intro when there is one: it is the same job -
 * stop the thumb - and doing it twice would only give the trick away.
 */
export type IntroStyle = {
  on: boolean
  background: IntroBackground
  /**
   * Whether the picture behind the intro is scrambled at all.
   *
   * It is, normally: the cold open teases a moment the video is about to show properly, and
   * scrambling it is what stops the tease giving itself away. But an OPENING CLIP of its own
   * is seen here and nowhere else, so there is nothing to give away - it is simply footage
   * playing under the hook, and it should be watchable.
   */
  scramble: boolean
  /** How big one block of the mosaic is, in pixels of the 1080-wide frame. Bigger = less to see. */
  pixels: number
  /** 'voice' runs it for exactly as long as the hook takes to say; 'set' uses `seconds`. */
  length: 'voice' | 'set'
  seconds: number
  /** The hook, written out on screen as it is spoken. */
  subs: IntroSubsStyle
}

/**
 * The slow push into a clip. It is done to the PICTURE only - the writing on top never
 * moves - which is why the overlay can stay one still picture per clip.
 */
export type MotionMode = 'none' | 'in' | 'out'
export type MotionStyle = {
  /** 'alternate' pushes in on one clip and out on the next, so it never feels mechanical. */
  mode: MotionMode | 'alternate'
  amount: number         // how much bigger the picture gets by the end, 0 = off, 0.2 = a fifth
}

/**
 * The thing that grabs the eye in the first second - a marker-pen ring drawn round
 * something, or an arrow pointing at it. It is the one part of the overlay that is NOT on
 * screen for a whole clip, so the export hands it to ffmpeg as its own picture with a timer
 * on it rather than baking it into the first clip's overlay.
 */
export type OpenerStyle = {
  show: boolean
  kind: 'circle' | 'arrow'
  x: number              // 0 = left edge of the video, 1 = right edge
  y: number              // 0 = top, 1 = bottom
  size: number           // how big, as a share of the video's width
  color: string
  thickness: number      // how fat the pen stroke is
  seconds: number        // how long it stays, from the very start of the video
  /** Which side the arrow comes in from. The ring ignores it. */
  from: 'left' | 'right' | 'above' | 'below'
  /**
   * Whether the mark SPRINGS in rather than simply being there. A mark that is already on
   * screen at frame one has been read before anybody notices it; one that arrives is the
   * thing that stops a thumb. Off draws it standing still, exactly as it was before.
   */
  pop: boolean
  /** The little sound as it arrives. 'none' keeps it silent. */
  sound: OpenerSfxName
  soundVolume: number
}

/**
 * The sound the opening mark makes as it lands. Its own list, separate from the cut
 * stingers: this one has to read as something ARRIVING, which is a different job from
 * marking a join.
 */
export type OpenerSfxName = 'none' | 'swoosh-up' | 'pop-in' | 'sparkle'
export const OPENER_SFX_NAMES: OpenerSfxName[] = ['none', 'swoosh-up', 'pop-in', 'sparkle']

/** What each one is called on screen, for somebody who does not care what a bandpass is. */
export const OPENER_SFX_LABELS: Record<OpenerSfxName, string> = {
  none: 'No sound',
  'swoosh-up': 'A swoosh',
  'pop-in': 'A pop',
  sparkle: 'A sparkle',
}

/** What happens in the little break between one clip and the next. */
export type GapKind = 'none' | 'black' | 'freeze' | 'fade' | 'zoomin' | 'zoomout'
export type GapStyle = {
  kind: GapKind
  seconds: number        // how long the break lasts
}

/** What happens after the last clip. */
export type EndingStyle = {
  /** 'hold' freezes the last moment. 'loop' replays the opening so the join cannot be seen. */
  mode: 'off' | 'hold' | 'loop'
  seconds: number
}

/**
 * How the brought-in lines sit in the video. WHAT is said belongs to the video (the files
 * themselves, on the project); how loud it is and how far the music gets out of its way is
 * a look, and travels with a saved look like everything else here.
 *
 * There is no voice to choose: this app does not speak. Every line is made elsewhere -
 * ElevenLabs is the one it is written for - and brought in. See server/voice.js for why.
 */
export type VoiceStyle = {
  on: boolean
  volume: number
  /**
   * How far the music and the clips drop while a line is playing. 0 leaves them alone
   * and the voice fights them; 1 would silence them entirely.
   */
  duck: number
}

/**
 * WHICH couple of seconds of the video the cold open shows behind its scramble.
 *
 * It lives on the PROJECT rather than in the look, and is keyed by CLIP ID rather than by
 * position - the same two rules the brought-in recordings follow, for the same two reasons.
 * A saved look must never arrive pointing at somebody else's footage, and re-ordering the
 * countdown must not silently change which moment the opening shows.
 *
 * `at` is seconds into that clip's TRIMMED section, so it means the same thing whatever the
 * trim is moved to. Null means the opening of whatever plays first, which is what the cold
 * open always used to do.
 */
export type IntroFrom = { clipId: string; at: number }

/**
 * One line of speech the user made somewhere else - in ElevenLabs, most likely - downloaded,
 * and brought in here. The file has already been re-made at this app's own loudness, and its
 * length was measured on the way in, which is why nothing has to be "said" for the timings to
 * be exact.
 */
export type OwnLine = {
  /** The file in the engine's voice folder. Also how the preview asks for it back. */
  sound: string
  seconds: number
  /** What the file was called when it was dropped in, so the slot can say which one it is. */
  name: string
}

/** The recordings brought in for one video: one for the hook, one per clip, one for the end. */
export type OwnVoice = {
  hook: OwnLine | null
  outro: OwnLine | null
  /** Keyed by CLIP ID, never by position - re-ordering the clips must not move the voices. */
  clips: Record<string, OwnLine | null>
}

export const EMPTY_OWN_VOICE: OwnVoice = { hook: null, outro: null, clips: {} }

export type SfxName = 'none' | 'whoosh' | 'ding' | 'pop' | 'thud'
export const SFX_NAMES: SfxName[] = ['none', 'whoosh', 'ding', 'pop', 'thud']

/** How loud everything is, and the little sound on each cut. Kept between videos. */
export type SoundStyle = {
  musicVolume: number    // 0 to 1
  clipVolume: number     // 0 to 1
  fadeOut: number        // seconds of music fade at the very end
  sfx: SfxName
  sfxVolume: number
}

/**
 * Whether the title looks after itself. A title you make longer is made SMALLER rather
 * than allowed to wrap onto a fourth line and run off its black band - and the band grows
 * to hold it. It only ever shrinks: a short title comes out at exactly the size you set,
 * so switching this on can never blow your look up bigger than you asked for.
 */
export type TitleFitStyle = {
  on: boolean
  /** How many lines the title may wrap onto before it starts getting smaller. */
  maxLines: number
}

export type Style = {
  title: TextStyle
  /** Whether the title sizes itself to the screen as you type. */
  titleFit: TitleFitStyle
  /** The pixelated cold open in front of the video. */
  intro: IntroStyle
  titleBox: PanelStyle
  /** The curiosity line under the title - "last one is insane". */
  subtitle: CaptionStyle
  /** The small line along the bottom - "don't try this at home". */
  strap: CaptionStyle
  caption: CaptionStyle
  badge: BadgeStyle
  rail: RailStyle
  /** The ring or arrow over the first second of the video. */
  opener: OpenerStyle
  /** The spoken lines - the hook, the numbers, and the line at the end. */
  voice: VoiceStyle
  motion: MotionStyle
  gap: GapStyle
  ending: EndingStyle
  sound: SoundStyle
}

/** The music bed. The track belongs to this video; how loud it is belongs to the style. */
export type MusicTrack = {
  file: string
  name: string
  duration: number
}

/**
 * One whole video, saved in a file of its own. A project owns its look as well as its
 * clips, so opening one you made last week brings back exactly what you left.
 */
/**
 * One line of the ranking, as pasted in: its number, its name and its fact, and the clip
 * it has been given - or nothing yet, which is the whole point of it existing separately.
 *
 * The division of labour: AN ENTRY OWNS THE WORDS AND THE NUMBER, A CLIP OWNS THE PICTURE.
 * An entry's title, fact and number are written onto its clip (`label`, `caption`, `rank`)
 * the moment the two are put together, so everything downstream - the overlay, the side
 * list, the voice, the render - keeps reading clips exactly as it always has. That is what
 * lets the paste box exist without touching a line of the export.
 */
export type RankEntry = {
  id: string
  rank: number
  /** Where it came in the paste. Kept so "the order I pasted them" still means something. */
  order: number
  /** The name of this entry - it becomes the clip's side-list name. */
  title: string
  /** The line underneath - it becomes the clip's caption. */
  fact: string
  /** The clip dropped on this card, or null while the card is still empty. */
  clipId: string | null
}

export type Project = {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  /** The look this video was left with. Missing only on a project saved before looks moved in. */
  style?: Style
  clips: Clip[]
  title: string
  /** Word number in the title -> the colour it is painted. Keys are strings, as JSON stores them. */
  titleColors: Record<string, string>
  subtitle: string
  strapline: string
  /**
   * The hook, IN WORDS - the line that stops the scroll. Nothing here says it: it is what
   * you take to ElevenLabs to be said, and it is what the cold open writes on screen while
   * the recording plays. So the words stay with the video even though the sound is a file.
   */
  voiceHook: string
  /** The line at the very end - the ask for the follow. Same bargain as the hook. */
  voiceOutro: string
  /** The recordings brought in: one for the hook, one per clip, one for the end. */
  voiceOwn: OwnVoice
  /**
   * The meme stingers dropped onto this video - a boom on a reveal, a clang on the one that
   * hurt. Each one names a sound the engine keeps and a CLIP, so re-ordering carries them
   * along. `src/lib/memes.ts` decides where each one lands.
   */
  memes: MemeHit[]
  /** Which moment of the video the cold open shows. Null = the opening, as it always was. */
  introFrom: IntroFrom | null
  /**
   * A clip of its OWN for the cold open - the extra piece of footage that plays under the
   * hook and is never seen again. Null means the opening shows a moment of the countdown
   * instead, which is what it always did.
   *
   * It is a whole Clip, so it trims like any other, but it lives OUTSIDE `clips`: it has no
   * number, no card, no side-list row, no spoken line, and it does not count towards the ten
   * a video may hold. A top five with one of these is five clips and an opening, never six.
   */
  introClip: Clip | null
  music: MusicTrack | null
  rankMode: 'position' | 'clip'
  /** The pasted ranking: every entry's words and number, and which clip it has been given. */
  entries: RankEntry[]
  /**
   * The block of text exactly as it was pasted. Kept so the box still holds it when the
   * video is reopened - a list is usually written somewhere else and tweaked in place.
   */
  pasteText: string
  /** Cards in countdown order (the highest number first) rather than the order pasted. */
  sortByRank: boolean
  /** Old projects painted every chosen word one colour. Read on load, then dropped. */
  highlightedWords?: number[]
}

/** A video as it appears on the list screen - enough to show a card, never the whole thing. */
export type ProjectCard = {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  clipCount: number
  /** Seconds of clip in it, before breaks and the ending are counted. */
  seconds: number
  title: string
  /** The first clip, whose thumbnail stands in for the video. Null while it is empty. */
  cover: string | null
}

/** A whole look, saved by name so the next video can start from it. */
export type Template = {
  id: string
  name: string
  savedAt: string
  style: Style
  title: string
  titleColors: Record<string, string>
  subtitle: string
  strapline: string
  voiceHook: string
  voiceOutro: string
}

export type Health = {
  ok: boolean
  ffmpegPath: string | null
  ffprobePath: string | null
  version: string | null
  help: string | null
}

export type Problem = { code: string; message: string }
