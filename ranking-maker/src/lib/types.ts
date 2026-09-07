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

export type Style = {
  title: TextStyle
  titleBox: PanelStyle
  caption: CaptionStyle
  badge: BadgeStyle
  rail: RailStyle
}

export type Project = {
  clips: Clip[]
  title: string
  highlightedWords: number[]   // which words of the title get the second colour
  rankMode: 'position' | 'clip'
}

export type Health = {
  ok: boolean
  ffmpegPath: string | null
  ffprobePath: string | null
  version: string | null
  help: string | null
}

export type Problem = { code: string; message: string }
