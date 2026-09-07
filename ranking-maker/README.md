# Ranking Video Maker

Makes vertical "Top 5" countdown videos for YouTube Shorts. You drop in clips, put them
in order, add a title and captions, and it saves a finished MP4 you can upload straight
away.

**Everything happens on your own computer.** No account, no sign-up, nothing is uploaded
anywhere. Your clips are copied into a folder inside this app so the video maker can read
them, and that is as far as they go.

---

## Starting it (the easy way)

Double-click **`Start Ranking Maker.bat`** in the main folder, one level up from here.

A black window opens with some text in it, and your browser opens the app. **Leave the
black window alone** — it is the app running. Closing it closes the app.

When you are finished, close the black window.

---

## Starting it (if you would rather type)

1. Open a terminal.
   - **Windows:** click Start, type `powershell`, press Enter.
   - **Mac:** open the Terminal app.
2. Type `cd `, then drag this `ranking-maker` folder onto the window, then press Enter.
3. Type this and press Enter:

   ```
   npm run dev
   ```

The first time you do this it spends a minute or two downloading the parts it is built
from. After that it starts in a couple of seconds.

---

## The two things it needs installed

You only ever do this once.

### 1. Node

Go to **https://nodejs.org** and download the big green **LTS** button. Run the installer
and click Next until it finishes.

### 2. ffmpeg

This is the free program that actually writes the video file.

**On Windows**

1. Click Start, type `powershell`, press Enter.
2. Copy this line in and press Enter:

   ```
   winget install Gyan.FFmpeg
   ```

3. When it finishes, close that window.

**On a Mac**

1. Open the Terminal app.
2. If you have never used Homebrew before, paste this in first and press Enter:

   ```
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```

3. Then paste this and press Enter:

   ```
   brew install ffmpeg
   ```

4. Close the Terminal.

The app checks for ffmpeg every time it starts. If it is missing, it says so both in the
black window and on screen, with these same instructions.

---

## Making a video

The app walks you along five steps, left to right across the top.

**1. Clips** — Drag your video files onto the big dashed box, or click *Choose files*.
MP4, MOV and WebM all work. Between 3 and 10 clips is the sweet spot; 10 is the limit.

Each clip becomes a card. The two sliders cut off the boring parts: *Starts at* is where
your bit begins, *Ends at* is where it stops. The green line underneath tells you how much
you are keeping.

**2. Order** — Drag the rows around, or use the ↑ ↓ buttons. *Shuffle the order* mixes
them up for you.

The clip at the top plays first, and a countdown starts at the highest number and finishes
on **#1**, so **put your best clip at the bottom**.

There is a choice about where the number comes from:

- **By position** — the top clip is always the highest number. Move a clip and its number
  changes. This is what most countdown videos do.
- **Stuck to the clip** — each clip keeps the number you gave it, wherever you move it to.
  A little number picker appears on every row.

*Shuffle the order* mixes the clips up. **Mix up the reveal order** does something
different and more useful: it jumps around the countdown on purpose — #4, then #2, then
#5 — and still finishes on #1, so nobody watching can guess what is coming next. It
switches the numbers to *stuck to the clip* for you, because that is what makes a clip
keep its own number while it moves.

**3. Title** — One line across the whole video, like `TOP 5 CRAZIEST POOL MOMENTS`.

Underneath the box, every word you typed turns into a button. **Tap a word to colour it
differently**, tap it again to undo. Then set the size, the colours, how thick the dark
outline is, and how far down the screen it sits.

*The block behind the title* puts a solid strip across the video with the title on top of
it — the look most ranking videos use. You choose how wide, how tall, how solid (all the
way up is properly black, lower lets the clip show through), how rounded the corners are,
and what colour it is. It follows the title, so moving the title moves the block with it.

Another panel does the same for the big **#3** rank number, including hiding it.

*The list down the side* is the 1-2-3-4-5 running down the edge of the video. Every number
sits there the whole way through, and a clip's name appears next to its number the moment
that clip starts — so someone watching always knows where they are in the countdown. You
choose the side, whether 1 sits at the top or the bottom, whether names already shown stay
up or vanish, the size, position, spacing, colours, and how dark the strip behind it is.

**4. Captions** — Two lines of writing for each clip. The **caption** is the sentence
shown across the video while that clip plays. The **name** is the short one that appears
next to this clip's number in the list down the side — keep it to a couple of words.
Names start off guessed from the caption, or from the file name when there is no caption.
Click any row to jump the preview to it. Leave either blank if a clip needs neither.

If the list down the side already says what each clip is, the big caption across the
bottom is just saying it twice — so there is a **Hide them** switch for the lot. The big
**#3** number in the middle has the same switch, over in step 3.

**5. Save video** — Press **Make my video** and watch the bar fill up. When it finishes it
shows you exactly where the file is and gives you an **Open the folder** button, plus a
player so you can watch it back before uploading.

---

## Things worth knowing

**The preview is honest.** The writing you see in the phone frame on the right is drawn by
the same code that burns it into the finished video, so what you see really is what you
get.

**Your look is remembered.** Sizes, colours and positions carry over to your next video —
you set your style once, not every time.

**Your work is saved as you go.** Refresh the page or come back tomorrow; your clips,
trims, title and captions are still there.

**Downloaded clips work.** A clip saved off TikTok, Instagram, YouTube or anywhere else
imports and exports normally, whatever it was saved as. Occasionally one arrives in a
format your browser cannot *display* (usually called HEVC, common from iPhones). The
finished video is unaffected, but the preview would be black - so the app spots it, tells
you, and offers a button that re-saves that clip in a few seconds so you can see it. Any
watermark burned into the clip stays there; nothing can remove that.

**Wide clips get cropped, not squashed.** A normal landscape clip is scaled up and the
middle is kept, so the important part should sit near the centre of the frame.

**Sound is kept and levelled.** Each clip brings its own audio, adjusted so one loud clip
does not blow out the others. Clips with no sound are fine — they get silence.

**Where things live**

| Folder | What is in it |
|---|---|
| `output` | Your finished videos. |
| `media` | Copies of the clips you imported. Safe to empty when you're done with a video. |
| `data` | Your saved style settings and the video you are working on. |

None of those three folders are ever shared or backed up anywhere.

---

## If something goes wrong

**The black window says ffmpeg is missing.** Follow the ffmpeg steps above, then close
every terminal window and start the app again. A terminal only notices newly installed
programs when it starts up.

**The browser says it cannot connect.** The app is not running. Double-click
`Start Ranking Maker.bat` again.

**A clip would not import.** The app says why on screen. Usually the file is damaged or
half-downloaded — try playing it in your normal video player first.

**A render failed.** Almost always one bad clip. Take clips out one at a time to find it.

**Everything looks stuck.** Close the black window, then start it again. Nothing is lost —
your clips and captions are saved.

---

## For anyone technical who looks at this later

- `npm run dev` runs `scripts/dev.mjs`, which installs dependencies if needed, checks for
  ffmpeg, then starts the Express engine (port 5190) and Vite (port 5191) together. Both
  ports are pinned so the `.bat` and `.url` shortcuts always work.
- The engine shells out to the system ffmpeg. Not ffmpeg.wasm — real ffmpeg is far faster.
- **All overlay drawing happens in one file, `src/lib/overlay.ts`.** The preview draws to a
  canvas on screen; the export draws the same thing to an off-screen 1080×1920 canvas per
  clip and posts it as a transparent PNG, which ffmpeg composites with `overlay`. That is
  why the preview matches the export exactly, and why per-word highlight colours are easy.
- Render output: H.264 High / yuv420p, 1080×1920, 30fps, AAC 48kHz stereo, `+faststart`.
  Per clip: `trim` → `scale=…:force_original_aspect_ratio=increase` → `crop` → `overlay`,
  audio `atrim` → `loudnorm` → `apad`/`atrim` to an exact length, then one `concat`.
- Progress comes from ffmpeg's own `-progress pipe:1`, measured against the summed trim
  length.
