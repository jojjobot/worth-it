# TikTok Saver

Paste a link, get the file on your computer. You choose:

- **The video** — an MP4
- **Just the sound** — an MP3
- **Both** — one of each, from the same link

It works with TikTok and with most other video sites too.

Everything happens on your own computer. There is no account and no upload — the only
thing that reaches the internet is fetching the video you asked for.

---

## Starting it

Double-click **`Start TikTok Saver.bat`** in the main folder, one level up from here.

A black window opens and your browser opens the app. **Leave the black window alone** —
that is the app running. Close it when you are finished.

If you would rather type: open a terminal in this folder and run `node start.mjs`.

There is nothing to install and nothing to build — it is plain Node with no add-ons.

---

## What it needs

Two free programs, installed once:

| Program | What it does | Windows | Mac |
|---|---|---|---|
| **yt-dlp** | fetches the video | `winget install yt-dlp.yt-dlp` | `brew install yt-dlp` |
| **ffmpeg** | turns it into MP3/MP4 | `winget install Gyan.FFmpeg` | `brew install ffmpeg` |

To run one of those: click Start, type `powershell`, press Enter, paste the line in, press
Enter. Then close that window and start the app again.

The app checks for both every time it starts and shows you these instructions on screen if
either is missing.

---

## Using it

1. Choose **The video**, **Just the sound**, or **Both**. Your choice is remembered.
2. Paste the link. Several links, one per line, is fine — up to 20 at a time.
3. Press **Save it**, and watch the progress.
4. Finished files appear at the bottom. You can play them right there, and each one has:
   - **Get the sound (MP3)** (videos only) — saved only the video and wanted the sound too?
     This takes it straight out of the video you already have, in a second, with no link and
     no internet. It says **Sound saved ✓** once that video's MP3 is in the list.
   - **Download again (video + sound)** — fetches the video AND the MP3 from TikTok
     again, without you finding the link: the TikTok number in the file's name is enough.
     The new video lands beside the old one as "(2)".
   - A video saved **without sound** says so in red, and its button becomes **Fix it:
     download again with sound** — the new copy replaces the silent one once it has sound.
   - **Save to my computer** — puts a copy in your normal Downloads folder, the same as
     saving anything else from a website.
   - **Show me** — opens the folder with the file highlighted.
   - **Delete** — bins it.

**The files are already on your computer** the moment they appear in that list. You only
need *Save to my computer* if you want a copy somewhere handier. Do not paste the address
of the little video player back into the box - that is this app's own address, and it says
so if you try.

Files are saved in the **`downloads`** folder inside `tiktok-saver`, named after the
person who posted and their caption.

---

## When a link stops working

This will happen eventually. TikTok changes how their site works every few months, and the
downloader has to catch up.

You will see: *"TikTok has changed something since the downloader was last updated."*

Press **Update the downloader** near the bottom of the page, wait a few seconds, then try
your link again. That fixes it almost every time, and you never need a terminal for it.

---

## Other things that can go wrong

**"That video is private."** Some accounts are private, or the video is friends-only.
Nothing can be done from here.

**"That video is not there any more."** It was deleted or taken down.

**"That does not look like a link."** Paste the whole address, starting with `https://`.
The share sheet in the TikTok app gives you the right thing under *Copy link*.

**Nothing happens at all.** Close the black window and start it again.

---

## Worth knowing

- **Watermarks stay.** If TikTok burned their watermark into the picture, it is part of the
  video and nothing here can remove it.
- **Only save things you have the right to use.** Downloading is against TikTok's terms of
  service, and most videos and the music in them belong to somebody.
- **The same link twice is safe.** Asking for the MP3 of something you already saved as MP4
  will not disturb the MP4 — you get a second file named `... (2)` instead.

---

## For anyone technical who looks at this later

- No dependencies at all. Plain `node:http`, so `node start.mjs` is the whole thing.
  Pinned to port **5192**; a second launch detects the first and just reopens the browser.
- `tools.js` locates yt-dlp and ffmpeg, including inside the winget Packages folder, so a
  fresh `winget install` works without restarting the shell. Note the two disagree about
  the version flag: **ffmpeg wants `-version`, yt-dlp wants `--version`.**
- Each job downloads into its own folder under `.working/`, and only the finished file is
  moved into `downloads/` (with a `(2)` suffix if that name is taken). This is not
  fussiness: yt-dlp deletes the intermediate video after extracting audio, so with a shared
  output folder, asking for the MP3 of a link you had already saved as MP4 **silently
  deleted that MP4**.
- MP4 uses `-f bv*+ba/b -S vcodec:h264,res,acodec:aac --merge-output-format mp4
  --remux-video mp4` so the result is editor-friendly. MP3 uses `-x --audio-format mp3
  --audio-quality 0`.
- `/api/file/<name>` streams with range support for the in-page players; add `?save=1`
  for a `Content-Disposition: attachment` download with an ASCII-safe filename plus the
  `filename*=UTF-8''` form. Captions produce names with full-width quotes and brackets that
  browsers save badly, so `tidyName()` also cleans them as the file is moved into place.
- `isOwnAddress()` parses the URL rather than pattern-matching it. The first attempt built
  the pattern in a **template literal**, where a backslash-b is a backspace character and not
  a word boundary, so it silently never matched.
- Every job has a 15-minute stop, so nothing can sit at "Working..." forever.
- `/api/update` runs `yt-dlp --update-to nightly`. The nightly channel matters — stable
  `2026.07.04` could not parse TikTok at all ("Unexpected response from webpage request")
  while nightly `2026.08.30` handled the same link fine.
