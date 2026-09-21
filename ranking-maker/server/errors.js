// Turns anything that goes wrong into a sentence a person can act on.
const FRIENDLY = {
  NO_FFMPEG: 'ffmpeg is not installed yet, so videos cannot be made. See the README for the one line to paste.',
  DAMAGED_FILE: 'That file could not be opened as a video. It may be damaged, or only half downloaded. Try playing it in your normal video player first.',
  NO_VIDEO_STREAM: 'That file has no picture in it. Pick an MP4, MOV or WebM video.',
  NO_DURATION: 'That video file looks damaged - nothing can read how long it is. Try re-saving or re-downloading it.',
  UNSUPPORTED_TYPE: 'That file type is not supported. Use MP4, MOV or WebM.',
  TOO_FEW_CLIPS: 'Add at least 2 clips before making the video.',
  TOO_MANY_CLIPS: 'That is more than 10 clips. Remove a few and try again.',
  CLIP_MISSING: 'One of your clips is no longer on the computer. Remove it from the list and add it again.',
  EMPTY_TRIM: 'One of your clips is trimmed down to nothing. Give every clip at least half a second.',
  RENDER_FAILED: 'Something went wrong while making the video. The most common cause is a damaged clip - try removing clips one at a time to find it.',
  LOOK_FAILED: 'That clip could not be looked through for subtitles. Drag the band over the writing yourself - it works just the same.',
  SCAN_FAILED: 'That video could not be looked through. It may be damaged, or only half downloaded - try playing it in your normal video player first.',
  LOOK_FAILED_CLEAN: 'The writing on this clip could not be taken out. Blur the band or cut it off instead - both always work.',
  TOO_SHORT: 'That video is too short to take apart. It needs to be at least a second long.',
  NO_PIECES: 'No clips were found in that video. Say how many clips it is made of, or turn \"Split at\" down to every change.',
  TOO_MANY_PIECES: 'That video falls into more than 40 pieces. Say how many clips it is made of and the app will keep only the strongest joins.',
  CUT_FAILED: 'The clips could not be cut out of that video. The most likely cause is a damaged file.',
  NOTHING_TO_ADD: 'Those clips are no longer on the computer. Take the video apart again.',
  NOT_A_VIDEO_FILE: 'That is not a video file. Drop in the MP4, MOV or WebM you downloaded.',
  NO_JOB: 'That video job has finished or was never started.',
  MUSIC_MISSING: 'Your background track is no longer on the computer. Choose it again in the Sound step, or turn the music off.',
  NO_MUSIC_FILE: 'Nothing was dropped in. Pick an MP3, M4A, WAV or OGG file.',
  BAD_MUSIC: 'That file could not be opened as music. Try an MP3, M4A, WAV or OGG file.',
  UNKNOWN_SOUND: 'That cut sound is not one this app knows. Pick another one in the Sound step.',
  SOUND_FAILED: 'The cut sound could not be made. Choose "No sound" in the Sound step and try again.',
  NO_SOUND_FILE: 'That line is not on this computer any more. Bring the file in again in the Voice step.',
  NO_RECORDING: 'Nothing was dropped in. Pick the MP3 or WAV you downloaded.',
  BAD_RECORDING: 'That file could not be opened as sound. Use the MP3 or WAV you downloaded - not a video, and not a half-finished download.',
  LONG_RECORDING: 'That recording is too long for one line. Each one should be a few seconds - the hook, a number, or the line at the end.',
  UNKNOWN_MEME: 'That meme sound is not one this app knows. Pick another one in the Memes step.',
  MEME_OFFLINE: 'The meme sounds could not be fetched. This is the one thing in the app that needs the internet - check you are online and press Get the sounds again.',
  MEME_REFUSED: 'myinstants.com would not hand that sound over just now. Wait a minute and press Get the sounds again - the ones already here still work.',
  NO_PROJECT: 'That video is not on this computer any more. Go back to My videos and pick another one.',
  NO_TEMPLATE_NAME: 'Give the saved look a name first.',
  TOO_MANY_TEMPLATES: 'There are already 40 saved looks. Delete one you no longer use.',
}

export function friendly(err) {
  const code = typeof err === 'string' ? err : err?.code || err?.message
  if (code && FRIENDLY[code]) return { code, message: FRIENDLY[code] }
  return { code: 'UNKNOWN', message: 'Something unexpected went wrong. Closing the app and starting it again usually clears it.' }
}
