# Video Analyser

Turns a Short into files an AI can read, so its structure can be studied and rebuilt with our
own visuals.

    npm run analyse -- input/whatever.mp4

Results land in `output/whatever/`. Nothing else on the computer is touched: it reads only from
`input/`, writes only to `output/`, never downloads anything, never deletes from `input/`.

## Needs

- **ffmpeg** (required) — already installed for Scale Maker. If it is missing the tool says how
  to install it and stops.
- **tesseract** (optional, for on-screen text) and **Python + librosa** (optional, for the
  tempo). Without them everything else is still made, and the report says what is missing and
  the one command that installs it.

## What it makes

| File | Stage | Status |
|---|---|---|
| `frame-0000.png` — the exact first frame, full size | 1 | built |
| `metadata.txt` — duration, resolution, aspect, frame rate, codecs | 1 | built |
| `cuts.txt` + `cut-frames/` — every cut, gaps, longest stretch with no cut | 2 | to build |
| `contact-sheet.png` — a frame every 0.5 s with its time on it | 3 | to build |
| `waveform.png` — the sound, with every cut drawn on it | 4 | to build |
| `audio.txt` — start, onsets, tempo, loudness every 0.25 s, speech/music, ending | 5 | to build |
| `text.txt` — on-screen text with start and end times | 6 | to build |
| `report.md` — everything above in plain language | 7 | to build |
| `analysis.json` — every stage's numbers, for the report | all | built |

## Layout

    video-analyser/
      analyse.mjs            the command: checks the file, runs each stage in turn
      lib/tools.mjs          finds ffmpeg, runs programs
      lib/stages/*.mjs       one file per stage
      input/                 your videos (never committed)
      output/<name>/         the results (never committed)
