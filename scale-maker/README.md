# Scale Maker

Makes vertical videos (for YouTube Shorts) that line things up side by side at their real
size, then pull the camera back so you feel how big the biggest one is.

Everything happens on your own computer. Nothing is uploaded anywhere.

> **Being built in stages.** Right now (stage 1 of 6) the app reads your list and shows it
> back to you, smallest first. The picture, the camera move, the sound and the video file
> come in the next stages.

## Starting it

1. Open the games folder (the one this `scale-maker` folder sits in).
2. Double-click **Start Scale Maker**.
3. A black window opens, and a moment later your browser opens the app.
   **Leave the black window open** while you use the app. Closing it stops the app.

The very first time, the black window spends a minute or two downloading the parts the app
is made of. That only happens once (and again, briefly, after an update adds a new part).

If the app is already open, double-clicking again just brings it back up in your browser.
The **Scale Maker** shortcut next to it also opens the page, but only while the black window
is running.

## You need Node.js (once)

If double-clicking does nothing, or the black window says `'npm' is not recognized`:
go to **nodejs.org**, download the button that says **LTS**, install it with all the normal
options, then double-click **Start Scale Maker** again.

## You will need ffmpeg (for the sound, later)

ffmpeg is a free program that puts the voice and music into the finished video. If it is
missing, the black window tells you and prints the steps. On Windows it is:

1. Click Start, type **powershell**, open it.
2. Paste this and press Enter: `winget install Gyan.FFmpeg`
3. Close every black window, then start the app again.

## Writing your list

One object per line: the name, a `|`, then how big it really is **in metres**.

```
Human | 1.8
Bus | 12
Blue whale | 30
Statue of Liberty | 93
Eiffel Tower | 330
Burj Khalifa | 828
```

- The order does not matter. The app sorts them smallest first.
- A comma works instead of `|` (`Bus, 12`), and so does pasting two columns from a spreadsheet.
- `30`, `30m`, `30 m` and `30 metres` all mean the same. `8,849` is eight thousand
  eight hundred and forty-nine. `1,8` is read as 1.8, and the app tells you it did that.
- Other units are converted, not ignored: `8.8 km`, `180 cm` and `6 ft` all work.
- The size is the object's **biggest** measurement: a person's height, a whale's length.
- Between 2 and 12 objects.

If a line cannot be read, the app says **which line** and **why**, marks its number in red,
and leaves it out until you fix it. It never drops a line without telling you.

Your list is remembered, so it is still there next time you start the app.

## Silhouettes (optional)

Put PNG or SVG pictures in `scale-maker/assets/silhouettes`, named after the object in
small letters with dashes for spaces: `Blue whale` becomes `blue-whale.svg`. The list in
the app shows the exact file name it looks for next to each object. Anything without a
picture is drawn as a plain rectangle.

## For whoever works on the code

- `npm run dev` is what the launcher runs: installs if needed, checks ffmpeg, starts the
  engine (port 5193) and the page (port 5194).
- `npm run verify:parse` checks the paste-box reader against every kind of line.
- `src/lib/parse.ts` is the ONLY place pasted text is read. Everything else reads its result.
