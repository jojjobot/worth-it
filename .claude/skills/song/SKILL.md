---
name: song
description: Lists every song Claude has learned (measured) for the user's Shorts - name, artist, tempo, drop, length, mood, which video used it - so the user can think of a new video idea. Use when the user runs /song or asks "what songs do you know", "list the songs you learned", "which songs do we have".
---

# /song - every song learned so far

The user wants the WHOLE list of songs, to pick one and think of a video idea around it. Read only; change nothing.

## Where the songs are

The one source is the songs memory file:

`C:\Users\Jonas\.claude\projects\C--Users-Jonas-OneDrive-Bilder-Desktop-claude-code-------------------\memory\reference_songs.md`

Read the WHOLE file (every entry, including the short ones at the bottom: unnamed soundtracks, sounds saved from
other people's Shorts, the wrong-song mistake). Do not list from memory, and do not search the web.

## What to show

One table, newest first (the dates are in each entry; undated older ones go last in the order they appear):

| # | Song - artist | Tempo | Drop / big moment | Length we have | Feel | Used for |

- **Song - artist**: exactly as the file writes it. Artist unknown = say "artist not named" - never guess one.
  An unnamed track = describe where it came from ("ZENITH SPACE galaxy-distance soundtrack").
- **Tempo**: the measured BPM; "no beat" / "not measured" when the file says so. Never invent one.
- **Drop / big moment**: the drop second(s), the stutter break, or "no drop - loud and flat".
- **Length we have**: full song or only a Short's cut, and its seconds.
- **Feel**: 2-4 words from what the file says (phonk, slowed, ambient, spooky, loud and flat, cinematic...).
- **Used for**: the video(s) the file names, or "not used yet". Add the preset name if the file gives one
  (e.g. `anki-rings-copy-87bpm`) - that song is ready to go with no setup.

Under the table, two short lists:
- **Ready to use straight away** (a preset or a cut already made for it).
- **Content ID risk** (copyrighted or ripped from someone's upload - the file says which); remind them the
  Shorts sound picker is the safe way.

Then ONE line inviting them to pick one, e.g. "Pick a song and I'll suggest videos that fit its drop."
Do NOT pitch video ideas unless they ask - they want to think of the idea themselves.

## Keep this complete

Every time a new song is measured, it goes into `reference_songs.md` (and its one-line index entry in MEMORY.md),
so /song always shows it.
