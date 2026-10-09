# Video Analyser

Turns a Short into files an AI can read, so its structure can be studied and rebuilt with our
own visuals.

    npm run analyse -- input/whatever.mp4

Results land in `output/whatever/` in a few seconds. Nothing else on the computer is touched:
it reads only from `input/`, writes only to `output/`, never downloads anything, never deletes
from `input/`, and makes descriptions and measurements, never reusable clips or sound.

Start with `report.md` - it explains everything else.

## Needs

- **ffmpeg** (required) - already installed for Scale Maker. Missing = install steps, then stop.
- **tesseract** (optional) - reads on-screen text into `text.txt`.
  `winget install UB-Mannheim.TesseractOCR`
- **a speech model** (optional, a file, nothing installed) - ffmpeg's own whisper filter uses it to
  write `speech.txt`: what is said, with times. In this folder:
  `curl -L --create-dirs -o models/ggml-base.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin`

Without the optional ones everything else is still made and `report.md` lists what is missing.
Add them later and run the same command again - nothing needs rebuilding.

Tempo does NOT need Python/librosa: the beat tracker is built in.

## What it makes

| File | What |
|---|---|
| `report.md` | Everything below in plain language. Read this first. |
| `frame-0000.png` | The exact first frame shown, full size. |
| `metadata.txt` | Length, resolution, aspect ratio, frame rate, codecs, colour. |
| `cuts.txt` + `cut-frames/` | Every cut (hard cuts AND dissolves/fades), the gaps, the statistics, the longest stretch with no cut. Flashes and unsure dissolves listed apart. |
| `contact-sheet.png` | A frame every 0.5 s (wider past 60 s), time on each, red border = cut, amber = dissolve. |
| `contact-pages/` | The same tiles 24 to a page, big enough to read. |
| `waveform.png` | The sound, with every cut, every sound hit and the beat drawn on it. |
| `waveform-first-5s.png` | The same, zoomed in on the opening. |
| `audio.txt` | Start / fade-in, loudness (LUFS), every hit, tempo, do the cuts follow the sound (against chance), silences, ending, loudness every 0.25 s. |
| `speech.txt` | What is said, with times (needs the speech model). |
| `text.txt` | On-screen text with start and end times (needs tesseract). |
| `analysis.json` | Every number, for programs. |

## How accurate

Measured on six real Shorts and checked by eye frame by frame:

- **Cuts**: no false cuts on footage that only changes picture every few frames (AI video,
  stretched frame rates), on zooms, or on lightning (flashes are listed apart).
- **Dissolves** are found by a different test (the middle frame is a blend of the shots either
  side). Dissolves between two MOVING shots can be missed; the looser test lists them as
  "possible".
- **Sound hits** combine librosa's method with plain loudness jumps; "strong" = 8 dB louder within
  ~50 ms. **Tempo** is only reported when a beat clearly repeats, and is always marked estimated.
- **Not yet tried for real**: the OCR and speech paths (tesseract and the model are not installed
  here). Both fail safe - a problem there is written into the report, never stops the run.

## Layout

    video-analyser/
      analyse.mjs            the command: checks the file, runs each stage in turn
      lib/tools.mjs          finds ffmpeg, runs programs
      lib/frames.mjs         every frame as a tiny greyscale picture (dissolves, flashes)
      lib/audio.mjs          the sound measured once: hits, tempo, loudness, start, end
      lib/speech.mjs         optional: whisper via ffmpeg
      lib/stages/*.mjs       one file per stage
      input/                 your videos (never committed)
      models/                optional speech model (never committed)
      output/<name>/         the results (never committed)
