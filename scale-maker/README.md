# Scale Maker

Makes vertical videos (for YouTube Shorts) that line things up side by side at their real
size, then pull the camera back so you feel how big the biggest one is.

Everything happens on your own computer. Nothing is uploaded anywhere.

The finished video is 1080 x 1920, 30 frames a second, MP4 - ready to upload as a Short.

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

## You will need ffmpeg (for the sound)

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

- The order does not matter. The app sorts them smallest first - or biggest first, see
  *Biggest to smallest* below.
- A comma works instead of `|` (`Bus, 12`), and so does pasting two columns from a spreadsheet.
- `30`, `30m`, `30 m` and `30 metres` all mean the same. `8,849` is eight thousand
  eight hundred and forty-nine. `1,8` is read as 1.8, and the app tells you it did that.
- Other units are converted, not ignored: `8.8 km`, `180 cm` and `6 ft` all work, and so do
  the very small ones: `mm`, `µm` (or `um`, `micron`), `nm` and `pm`. The label says the size
  in the unit you typed (`100 nm`, never `0.0000001 m`); a size typed in plain metres is said
  in whichever unit reads best (`0.004` becomes `4 mm`). One list can mix an atom and a star.
- The size is the object's **biggest** measurement: a person's height, a whale's length.
- Between 2 and 12 objects.

**Stars**: write `star3d` and the star's surface temperature, and its colour, glow and look
all come from that one number:

```
Sun | 1391400 km | star3d | 5778K
Rigel | 109781000 km | star3d | 12100K
Betelgeuse | 1063030000 km | star3d | 3500K
```

Every star wears the Sun's real surface picture (`sun.jpg`) in its own colours: cool
supergiants deep crimson, the Sun its own orange, hot stars glowing white-blue - and each shows
a different side of it, slowly turning. A star shines by itself, so it has no dark side; it is a
little darker towards its edge, and it glows - wider and softer round cool stars, tighter round
hot ones. Tick **Starspots on cool
stars** under *The look* for a few big dark patches on stars under 4,500K. The surface and the
spots show in the saved video and with *3D preview* ticked; the quick preview shows a plain disc.

**Rings**: any `sphere3d` planet can have them. Name the ring picture after `rings:`, and if
you like, how far in and out they reach (in planet radii) and how far they are tipped:

```
Saturn | 116460 km | sphere3d | saturn.jpg | rings:saturn-ring.png
Uranus | 50724 km | sphere3d | uranus.jpg | rings:generic-ring.png
Neptune | 49244 km | sphere3d | neptune.jpg | rings:generic-ring.png 1.4-2.2 40°
```

Without sizes they reach from 1.2 to 2.3 times the planet's radius, tipped 27°. The rings
and the planet shade each other. `generic-ring.png` is a set of faint rings the app makes
for you (see below) - no download needed. Saturn gets its own rings even without `rings:`,
if `saturn-ring.png` is there. Stars never get rings.

If a line cannot be read, the app says **which line** and **why**, marks its number in red,
and leaves it out until you fix it. It never drops a line without telling you.

Your list is remembered, so it is still there next time you start the app.

## Silhouettes (optional)

Put PNG or SVG pictures in `scale-maker/assets/silhouettes`, named after the object in
small letters with dashes for spaces: `Blue whale` becomes `blue-whale.svg`. The list in
the app shows the exact file name it looks for next to each object. Anything without a
picture is drawn as a plain rectangle. After adding pictures, press **Look for new pictures**.

- A picture is filled with your object colour, whatever colour it was drawn in - so it
  needs a **see-through background**. A PNG with a white background comes out as a solid block.
- A picture keeps its own shape. One that is wider than it is tall (a whale, a bus, a
  plane) lies flat, and its number is taken as its length.

## Planet textures and the sky (one command)

To get the whole planet set, open a terminal in the `scale-maker` folder and run:

    npm run fetch-textures

It downloads the Solar System Scope textures from Wikimedia Commons into
`scale-maker/assets/textures` as `mercury.jpg`, `venus.jpg` (the cloudy Venus you know),
`venus-surface.jpg`, `earth.jpg`, `mars.jpg`, `jupiter.jpg`, `saturn.jpg`, `saturn-ring.png`,
`uranus.jpg`, `neptune.jpg`, `sun.jpg`, `moon.jpg`, `stars.jpg` and `milkyway.jpg` (the
sharp 8k one - a background fills the whole frame), and MAKES `generic-ring.png` - faint
rings for any planet, drawn by the app, nothing downloaded. Files you already have are skipped;
add `-- --force` to download them all again. At the end it says what came down, what was
skipped and what failed, and why. It also writes `ATTRIBUTION.txt` in that folder with the
credit line to paste into your video description (the textures are CC BY 4.0, so the credit
is required). Then press **Look for new pictures** in the app.

Textures you downloaded by hand under the set's own names (`2k_jupiter.jpg`,
`2k_venus_atmosphere.jpg`...) still work - either name is found.

## Biggest to smallest

At the top of the camera settings: **Smallest to biggest** (the original - the camera pulls
back to each bigger thing) or **Biggest to smallest** - it starts on the biggest and pushes IN
to each smaller one, a grain of sand down to an atom. Each one still fills the picture when the
camera gets there; the smallness comes from how far it went. Going down:

- the caption says "71 times smaller than Grain of sand";
- a move takes as long as the same jump going up;
- *Keep in view* is greyed out, and so are the camera styles that use it (the ones before are
  the bigger ones - kept beside the new one they covered most of the picture);
- on a huge jump (an ant from Everest) the slide never shows nothing for more than 0.15 s: the
  push-in rushes through the stretch where the new one is too small to see, so it lands with a
  quick grow rather than after a pause;
- sliding, the bigger one leaves first, then the zoom pushes in, and it is never parked at the
  edge;
- *End on everything together* has its own tick, OFF to start with, so the video ends on the
  smallest. Ticked, it works: the line-up, biggest on the left, the smallest ones too small to see.
- the sneak peek shows the smallest - where the video is going.

`node scripts/render-direction-test.mjs [--planets] [--slide] [--final]` renders one through the
running engine.

## The look, the preview

**The look** sets the layout, the background colour, the object colour and how big the labels are.
**Background**: *Plain* (your background colour), *Stars* or *Milky Way*, with a
**Background brightness** slider for the two skies. The sky stays still while the camera
moves. A new video starts the slider at 35%; the pictures are dark to begin with, so check
the preview - at 35% the Milky Way is only just visible.
**Layout**: *Centred* (the start) lines the objects up on their middles, for planets and
anything in space - a big one reaches above and below a small one. The *Centre line* slider
moves that line up or down. *Grounded* stands them on the ground, for buildings, people and
mountains. The name and size always sit in the same place under the picture.
Your choices are remembered.

**The preview** on the right is the real video. **Play the video** plays it - drag the bar
under it to move through - and **See the whole line-up** shows the last, widest shot, to
check everything is the right size.

How the video moves: the smallest object slides in from the right, braking smoothly into place
over about 2 seconds (never going past it), and its name comes up. The camera then visits
each object in turn, smallest to biggest, and can end on the whole line-up. While it rests on
an object it drifts very slowly, so the picture never looks frozen. **The camera** step sets
all of this - switch the entrance off to start straight on the first object.

**Black holes**: `Sagittarius A* | 23600000 km | blackhole`. The size is the event horizon
and stays what the label says; the black middle you see is its shadow, 2.6 times wider - that
is what a black hole really looks like - with a glowing, turning disc whose far side bends over
the top and under the bottom. Each black hole in a list gets its own colours (gold, ember,
blue-white, violet, rose, in turn), its own tilt and disc size, and some get jets, so no two
look the same. A colour on the line tints the disc (one too dark to glow is left off).
Without "3D preview" the preview shows a rough sketch; the video always has the real thing.

**Microscopic things**: `micro`, then what kind, then a colour (both optional, either order):

```
Red blood cell | 7 µm | micro | cell | #c0392b
Bacterium | 2 µm | micro | bacterium | #7fb069
Influenza virus | 100 nm | micro | virus | #9b59b6
DNA strand | 2.5 nm | micro | helix | #3498db
Hydrogen atom | 0.1 nm | micro | atom | #ecf0f1
Grain of sand | 500 µm | micro | mineral | #d9c7a0
```

Each kind is drawn for you (there are no photos of these to use): a **cell** is a soft disc with
a darker membrane round its edge and a wobbling outline - a red blood cell (by its name) gets the
dimple in the middle; a **bacterium** is a rod with two waving flagella, tumbling; a **virus** is a
20-sided shell covered in spikes, turning; a **helix** is DNA - two strands and coloured rungs,
turning on its long axis; an **atom** is a bright nucleus in a cloud of where its electron might
be (no little balls on orbits); a **mineral** is a tumbling chunk with flat facets, a new shape for
every name. All of them move slowly, catch the light from the upper left and glow very faintly.
The kind on its own is enough (`Phage | 50 nm | virus`); with no kind it is guessed from the name
and the list says so. Without "3D preview" the preview shows a rough sketch.

Measured (180 frames, the object filling the frame; plain circles 9.5 s): atom 18 s, cell 21 s,
helix 30 s, bacterium 34 s, virus 41 s, mineral 42 s. So a video full of viruses or minerals takes
about twice as long to save as one of cells.

**Microscope grid** (The look, off to start with): a faint grid behind micro objects and a scale
bar above the caption that measures the picture as the camera moves (50 pm, 1 nm, 200 µm...).
It fades in and out with the micro objects and never shows for anything else.

**Slide in from the right** (the second button at the top of **The camera**) is the other way of
moving: 0.2 s of empty sky, then each object shoots in from the right and brakes to a stop in
the middle while the one before slides out to the left. The zoom keeps pulling back so each new
one lands big - and the one leaving is seen to shrink beside it. Its own sliders: slide time
(1 s), time on each object (1.5 s) and *Braking* (how hard it slows down). *Keep the one before
at the left edge* leaves it parked there to compare; untick it and it leaves the picture.
*End on everything together* slides them all back into one line-up. The camera styles, keep
in view, travel speed and drift only belong to the travelling camera, so they are hidden;
the hook's Instant start and Sneak peek do nothing here. To watch it without touching your
settings: `node scripts/render-slide-test.mjs` (`--planets`, `--leave`) with the app running.

**Movement effects** (under the camera): motion blur, star streak, speed lines, camera shake
and depth blur, each with its own switch and strength, and one **Intensity** slider that
turns them all up or down together. Motion blur and star streak start on and low; the rest
start off. The star streak only shows with a Stars or Milky Way background.

## Sound (optional)

- **Narration**: choose (or drop in) an MP3. The video becomes exactly as long as it.
- **Music**: choose an MP3. It repeats if it is shorter than the video. The slider sets how
  far under the narration it sits; -18 dB is a good start. With no narration the music plays
  at full volume.
- With no narration, set the length with the **How long the video is** slider (25 seconds
  to start with).

Both sounds are evened out to the same loudness when the video is made, and fade out over
the last second and a half. The preview plays them without that evening-out, so the
balance in the finished video can sound slightly different - trust the finished file.

## Making the video

Press **Make the video**. A bar shows how far along it is. When it is done, the app shows
where the file is (the `scale-maker/output` folder), a **Show it in its folder** button,
and the video itself to play.

**The very first video takes a minute longer**: the app downloads the part that draws the
frames (about 100 MB, once). After that a 25-second video takes about half a minute.

## For whoever works on the code

- `npm run dev` is what the launcher runs: installs if needed, checks ffmpeg, starts the
  engine (port 5193) and the page (port 5194).
- `npm run verify:parse` checks the paste-box reader against every kind of line.
- `npm run verify:camera` checks the camera move and the labels frame by frame.
- `npm run verify:micro` checks the micro lines, their boxes, the mineral shapes and the scale bar; `node scripts/render-micro-test.mjs [--brief] [--grid]` renders all six.
- `npm run verify:direction` checks biggest-to-smallest frame by frame against the same list going up.
- `src/lib/parse.ts` is the ONLY place pasted text is read; `src/lib/layout.ts` the ONLY
  place positions, the camera and the labels are worked out. `src/video/ScaleScene.tsx`
  draws them, both in the page (Remotion Player) and in the export.
- Rendering runs `server/draw-worker.mjs` in its own process, through a junction at
  `%LOCALAPPDATA%\ScaleMaker\app`: webpack refuses paths containing "!". See `render.js`.
