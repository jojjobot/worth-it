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

export type Style = {
  title: TextStyle
  caption: TextStyle
  badge: BadgeStyle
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
