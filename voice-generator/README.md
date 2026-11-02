# Voice Generator

Turns a "Stickman What If" script into a finished voiceover: free, offline, no account.
Voice model: Kokoro-82M (Apache 2.0 - fine for monetised YouTube), run with kokoro-onnx.

## Making a voiceover

1. Double-click **Make Voiceover** (in the main claude code folder, or in this one).
2. Notepad opens. Replace the first line with `TITLE: your video title`, paste the script under it,
   then **save** (Ctrl+S) and **close** Notepad. Write `...` wherever you want a dramatic pause.
3. Wait a few seconds. It prints the length and words per minute, and warns you if the voiceover is
   longer than your target (45 s).
4. The `voiceovers` folder opens with `<title>.mp3` and `<title>.wav` - already at -14 LUFS (YouTube's level),
   with the silence trimmed at both ends.

You can also drag a `.txt` script file onto **Make Voiceover**. Its first line can be `TITLE: ...`, or the
file name is used as the title.

## Changing the voice

- All voices: `.venv\Scripts\python.exe voice.py voices`
- New default: `.venv\Scripts\python.exe voice.py pick am_michael 1.1` (voice, speed)
- A BLEND of voices: `.venv\Scripts\python.exe voice.py pick "am_fenrir:50+am_puck:50" 1.0` (shares in %)
- Length target: edit `target_seconds` in `config.json`
- Compare voices on your own script: `.venv\Scripts\python.exe voice.py audition myscript.txt`
  (writes samples into `voice-auditions`)

## The default voice

`am_michael:70+am_fenrir:30` at speed 1.05 - tuned on 2026-11-02 against the narration of a "What If" video
the user picked as inspiration (same sentences, compared by length, pauses and pitch; NOT a copy of that voice).
A 109-word script comes out at ~44 s.

## What it does to the sound

- After every full stop a 0.3 s pause, at every comma 0.15 s, at `...` a 0.55 s beat. This needs the model
  file that reports durations (`kokoro-v1.0.onnx` from the kokoro-onnx release **model-files-v1.1**; the
  model-files-v1.0 copy cannot time its sounds, and full stops then run together).
- The first ~8 words (the hook) are read 6% faster, for more energy in the first seconds.
- Gentle voice compression, then two-pass loudness normalisation to -14 LUFS, true peak -1.5 dBTP.
- Output: WAV (48 kHz) and MP3 (192 kbps).
