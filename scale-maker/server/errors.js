// Turns anything that goes wrong into a sentence a person can act on.
// A raw ffmpeg, Remotion or Node error must never reach the screen.
const FRIENDLY = {
  NO_FFMPEG: 'ffmpeg is not installed yet, so the sound cannot be put into the video. The black window shows the one line to paste - or see the README.',
  NO_SOUND_FILE: 'Nothing was dropped in. Pick an MP3, M4A or WAV file.',
  BAD_SOUND: 'That file could not be opened as sound. Use an MP3, M4A, WAV or OGG file - not a video, and not a half-finished download.',
  LONG_VOICE: 'That narration is longer than 3 minutes. A Short can be 3 minutes at most - trim it and bring it in again.',
  VOICE_MISSING: 'Your narration file is no longer on the computer. Bring it in again, or remove it.',
  MUSIC_MISSING: 'Your music file is no longer on the computer. Bring it in again, or remove it.',
  NOT_READY: 'Fix the list first - the video needs at least 2 objects and no lines left to fix.',
  BUSY: 'A video is already being made. Wait for it to finish, then press the button again.',
  BROWSER_DOWNLOAD: 'The one-time download the video drawer needs did not finish. Check you are online, then press Make the video again - it carries on from where it stopped.',
  DRAW_FAILED: 'Something went wrong while drawing the video. Try again - and if it keeps happening, close the black window and start the app again.',
  SOUND_FAILED: 'The picture was made, but the sound could not be put in. Try removing the music or the narration and making it again, to find which file is the problem.',
  NO_SUCH_FILE: 'That video is no longer in the output folder.',
}

export class Problem extends Error {
  constructor(code) {
    super(FRIENDLY[code] ?? FRIENDLY.DRAW_FAILED)
    this.code = code
  }
}

/** The sentence for anything thrown - a Problem says its own, anything else gets the fallback. */
export function explain(err, fallback = 'DRAW_FAILED') {
  if (err instanceof Problem) return err.message
  return FRIENDLY[fallback]
}
