# Ranking Video Maker

Makes vertical "Top 5" countdown videos for YouTube Shorts. You drop in clips, put them
in order, add a title and a line about each clip, and it saves a finished MP4 you can upload straight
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

## My videos

The app opens on **My videos** — everything you have made or are still making, newest
first. Each one is saved on its own: its clips, its wording, its music and its look.

- **Start a new video** makes a fresh one and opens it. The one you were on stays exactly
  where it was.
- **Open** carries on with a video from before — it comes back exactly as you left it.
- **Rename** gives it a name you will recognise next month (double-clicking the name works
  too). **Duplicate** makes a second version to try something on without risking the first.
- **Delete** throws one away, along with any clip only that video was using. Videos you have
  already saved into the `output` folder are never touched.

There is no Save button anywhere in this app: the video you have open is written to disk a
moment after every change. **All my videos** at the top left puts it away and takes you back
to the list.

Along the top there are two places you can always get to: **My videos**, and **Take a video
apart** (below).

---

## Making a video

Open a video from the list and the app walks you along eight steps, left to right.

**1. Rankings** - Paste the whole list in at once. This is where the words come from: the
numbers, the titles and the facts, all of it, in one go. It looks like this:

```
#5 - SUPERVOLCANO
Yellowstone erupts and the sun disappears for years.

#4 - GAMMA RAY BURST
One second of radiation. The ozone layer is gone.
```

A number and a title on one line, the fact underneath, a blank line between entries. It is
not fussy about how that is written: a hash or no hash, a dash, a full stop, a bracket or
nothing at all between the number and the title, and any of the three dashes a word
processor might have used. Paste them in any order you like - the cards come out counted
down, 5 first, unless you press *The order I pasted them*.

Press **Make the cards** and you get one card per entry: the number, the title, the fact,
and an empty slot. **The only thing left to do by hand is put the right clip on the right
card** - drag a video file straight from a folder onto its card, drag one that is already
in the video from another card, or press *Choose a file*. Drag a clip from one card to
another and the two swap over. Clips dropped on the big box in step 2 go onto the cards
still waiting, from the top.

Any title or fact can be edited straight on its card afterwards, for a quick tweak.

**Keep the titles short** - about 22 letters. The title is what appears next to its number
in the list down the side, and the list cuts a name short rather than letting it run off the
screen: `A PANDEMIC WE CAN'T STOP` comes out as `A PANDEMIC WE CAN'T ST...`. The page says so
as you type, and again when you paste. The fact underneath is not affected - it has the whole
width of the screen.

If a line cannot be read, nothing is changed at all and the page says **which line** and
what is wrong with it - "Line 4 does not start with a number", and the line quoted back.
It will not build half a list and leave your number four quietly missing.

Pasting again replaces the words but **keeps every clip on the number it was given**, so
rewriting the list after the clips are in place costs you nothing. Take a number out of the
list altogether and its clip is not thrown away: it keeps its own number and waits at the
bottom of the page under *on no card*, ready to be dragged onto another one.

A video made before the paste box existed has its words on the clips themselves. *Make
cards from the clips I already have* turns those into a list you can edit as text.

**2. Clips** — Drag your video files onto the big dashed box, or click *Choose files*.
MP4, MOV and WebM all work. Between 3 and 10 clips is the sweet spot; 10 is the limit.

Each clip becomes a card. The two sliders cut off the boring parts: *Starts at* is where
your bit begins, *Ends at* is where it stops. The green line underneath tells you how much
you are keeping.

*Hide subtitles on this clip* deals with a clip that came with writing already burned into
it — somebody else's captions, which would otherwise sit under your own. Press it and a
little picture of the clip appears with a band you drag over the writing; *Find the writing
for me* has a look through the clip and puts the band on it for you. Four ways to get rid
of it:

- **Take it out** — finds the letters themselves and paints each one over with the picture
  that surrounds it. Everything between and around the letters is left exactly as it
  arrived, so the clip stays sharp instead of going to mush. This is what to reach for
  first, and it is what the band starts on.
- **Blur it out** — smears the whole band until nothing can be read. It always works, but
  the picture in that strip goes with the writing.
- **Cut it off** — throws that strip away and fills the frame again. Nothing is smeared,
  but the picture ends up a little closer in, so it is best when the writing is near an edge.
- **Cover it up** — a solid bar in a colour you pick. Plain, but nothing can show through.

The band is measured on the finished upright frame, which is the frame you are dragging it
over, so what you cover is exactly what goes.

**Show me what it will look like** draws the band twice, as it arrived and as it will be in
the finished video. It is worth pressing, because taking the writing out is the one thing
the phone preview cannot show you honestly — no browser can run those filters, so this
still is drawn by the very thing that makes the video. It also says how much of the band is
being painted over. A few percent means only the letters; if the picture in that strip is
itself full of thin lines — a chain-link fence, a city at night, lines scratched into a
desert — it will say so, and blurring or cutting is the better answer there.

*Take a video apart*, along the top of the app, is the other way to get clips - see below.

**3. Order** — Drag the rows around, or use the ↑ ↓ buttons. *Shuffle the order* mixes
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

*How long it runs* shows the total against a length you pick — 15, 30 or 60 seconds — and
works out what each clip would have to be to land on it. Ranking videos that travel sit
between about fifteen seconds and a minute.

*A slow push into each clip* makes the picture creep slowly bigger while a clip plays, so
nothing ever sits perfectly still. The writing on top never moves, only the clip behind it.
**Alternate** pushes in on one clip and back out on the next; you can overrule any single
clip from its own row. All the way off costs nothing to make.

*The break between clips* puts a short beat between one clip and the next instead of a hard
cut, which gives the name on the side list a moment to be read. **Hold still** freezes the
last frame for a beat. **Go black** drops the picture to black, with your title and list
still on top. **Fade through black** sinks the picture down and brings the next clip up out
of it. **Zoom in** holds the last frame and creeps closer, so the next clip cuts in off a
push. **Zoom out** is the phone-edit whip: the picture rushes outward past the edges of the frame
and goes soft as it does, and then the next clip opens wide and swooshes back out to normal,
so the cut itself is over before your eye can catch it. It never shrinks the picture — there
is no black down the sides, and the softness at the top of the move is the effect, not a
fault. Whichever you pick, only the picture moves — your title and list stay put. You choose
how long the break lasts.

*How it finishes* decides what happens after the last clip. **Hold the last moment** freezes
on the final frame so your #1 lands and the whole list can be read. **Loop back to the
start** puts the opening of the first clip on the end, so when a Short plays again you
cannot see the join.

**4. Title** — One line across the whole video, like `RANKING THE CRAZIEST POOL MOMENTS`.

*Make it look like the ones that work* sits at the very top of this step, and it is the
short way to do the whole of this page. One press and every setting goes onto the format
the ranking videos that travel nearly all share: big block capitals on a solid black band
across the top, the countdown running down the left, nothing underneath saying the same
thing a second time, a short freeze on each cut with a whoosh over it, a slow push into
each clip, the music tucked under, and a loop back to the opening so a replay cannot be
seen to start. Anything you have written about a clip in step 1 is *kept* — it is your own
words, not a repeat of the list — sized to the longest one and given room along the bottom,
with the side list moved up out of its way.

It is not a fixed set of numbers. The sizes are measured against **your** title and
**your** clips - the title comes out as big as it can be without spilling onto a third
line, the black band is made exactly tall enough to hold it, and the side list is sized and
placed in whatever room is left underneath, so nothing ever lands on top of anything else.
It also switches the fitting on for both, so the next time you change the wording they
re-fit themselves instead of needing this press again.

It then tells you two things: what it changed, line by line, and what is still down to you
- a teaser line, names for the side list, some music, a video that is not too long. Nothing
is hidden, and **Put it back how it was** returns every setting exactly as it was if you
disagree. Everything on the rest of this page still works afterwards; it is a starting
point, not a lock.

Underneath the box, every word you typed turns into a button. **Tap the words you want to
colour, then pick a colour** from the row of swatches (or the one on the end for any other
colour). Every word can be a different colour — the big ranking channels usually pick out
one or two, like white writing with one word in red and another in yellow. **Back to plain**
puts a word back to the ordinary colour. Then set the size, the colours, how thick the dark
outline is, and how far down the screen it sits.

**When the title is too long** is the switch that decides what happens when you write more
than fits. On *Shrink it to fit* — how it starts — a title too long for two lines is drawn
a little smaller, and the black band behind it grows to hold it, so the writing can never
spill over the band and down onto your clip. It only ever goes SMALLER than the size you
set, never bigger, so a short title looks exactly the way you left it. You can say how many
lines it may use before it starts shrinking, and the panel tells you the size it is really
being drawn at. *Leave it the size I set* is the old behaviour, for when you want the title
big whatever it costs.

*The line underneath* is the small teaser that sits below the title — "the last one is
insane", "wait for number 1". It runs for the whole video and it is the thing that makes
somebody stay past the first clip. *The line along the bottom* is the same idea down at the
foot of the screen — "don't try this at home", or your channel name. Both have their own
show/hide switch and their own size, colour and position.

*Saved looks* sits at the top of this step. Once a video looks the way you want, give the
look a name and save it. **Use this look** drops all those settings onto the video you are
working on now. **New video from it** does the same and clears the clips as well, so you
can start the next one — which is how a channel posts the same look over and over. Your
clips are never part of a saved look; your music is kept.

*The block behind the title* puts a solid strip across the video with the title on top of
it — the look most ranking videos use. You choose how wide, how tall, how solid (all the
way up is properly black, lower lets the clip show through), how rounded the corners are,
and what colour it is. It follows the title, so moving the title moves the block with it.

Another panel does the same for the big **#3** rank number, including hiding it.

*The list down the side* is the 1-2-3-4-5 running down the edge of the video. Every number
sits there the whole way through, and a clip's name appears next to its number the moment
that clip starts — so someone watching always knows where they are in the countdown. You
choose the side, whether 1 sits at the top or the bottom, whether names already shown stay
up or vanish, the colours, and how dark the strip behind it is.

**How does it get its size?** is the answer to *my title got longer and now everything has
to be smaller*. On *Fit it to the screen for me* — how it starts — the list takes the
biggest size that fits in the room your title leaves, and sits itself in the middle of that
room. Write a longer title and it has already re-fitted by the time you stop typing. When
room runs short it gives things up in this order, and the order is the point:

1. **the gaps between the rows** close up first,
2. then **the names** beside the numbers get smaller,
3. and only when neither of those is left do **the numbers themselves** come down.

That is what keeps the countdown big and readable under a title that used to force you to
shrink the lot. Three sliders say what it is allowed to do: *how big may the numbers get*
(it uses that size or less, never more), *how big are the names* (it may go below this to
save a long name from being cut short with dots, never above), and *how wide may the list
get* (the clip needs the rest of the screen). The panel tells you what it actually came out
at each time, so you are never tuning blind. It also steps around the big **#3** badge if
you have that on — it takes the taller piece of screen the badge leaves rather than sitting
underneath it.

*I'll set it myself* goes back to plain size, position and spacing sliders, exactly as they
were, and the list then stays put whatever the title does.

*The cold open* - the few seconds in front of the video with this title sharp over a
scrambled picture - is set up on the **Voice** step now, because it is built round the hook.
*Grab the eye in the first second* draws a **ring round something, or an arrow pointing at
it**, over the opening of the video — the thing that stops a thumb scrolling past. It is
there for about a second and then gone, so it never sits on top of your clip. Tap the little
screen to say where it goes, and choose the size, how fat the pen is, the colour, which side
an arrow comes in from, and how long it stays (never longer than your first clip). Both are
drawn by hand rather than stamped on — the ring overshoots where it started and wobbles as it
goes, and the arrow tapers from a thin start to a fat head — because a perfect circle reads
as a watermark and the eye skates straight over it. There is a black edge under the pen, so
it shows up on a bright clip too. Changing anything here takes the preview back to the
opening, which is the only place the mark lives.

The mark **springs in** rather than simply being there: a soft blob bursts out behind it and
the mark lands past its own size before settling back, with a slow breath afterwards so it is
never quite still. That is the difference between a mark somebody notices and a mark they
have already finished reading — a thumb stops for movement, not for a shape. It ducks away
again at the end instead of blinking out. You can turn all of it off with *It is just there*,
and while you are placing the mark it is always shown standing still at its real size — press
play to watch it arrive.

It can also **land on a sound**: a swoosh, a pop or a sparkle. Click one to hear it; that is
the real file, made by the engine and used by the finished video, not a stand-in. Set how
loud it is, or choose *No sound* if the video already has enough going on.

**5. Describe** - How that per-clip writing LOOKS. The words themselves come from the paste
box in step 1 - the fact under each title - and this page shows what every clip ends up
saying so you can check it against the preview. Click any row to jump the preview to it,
and *Go and edit the wording* takes you back to the cards.

The fact is what shows across the video while that clip plays; it goes again when the next
one starts. It is optional for every entry: leave one blank and that clip simply gets no
writing, and a long one wraps onto a second line by itself. The **name** beside it is the
short one that appears next to this clip's number in the list down the side - that is the
entry's title, so keep titles to a couple of words.

If the list down the side already says everything, that writing is just saying it twice —
so there is a **Hide it** switch for the lot. Anything you have written is kept either way,
and if you write something while it is hidden the page says so and offers to switch it back
on, rather than leaving you wondering where it went. The big **#3** number in the middle has
the same switch, over in step 4.

**6. Voice** — Have the video read out loud. It starts **off**, and off leaves your video
exactly as it was.

**This app does not do the talking.** It used to, and both ways of doing it were worse than
the thing they stood in for: the voices built out of whatever Windows had installed sounded
like an office PC reading a list, and fetching one from ElevenLabs meant an API key, an
account and a bill for something you can get in better quality by going there yourself and
pressing download. So the step is now the three parts of the job, in the order you do them.

**1. Write what it says.** The hook is the line over the opening — the one that decides
whether anybody stays. Type your own or pick one of the suggestions. The line at the end is
the ask for the follow. The lines through the countdown are written for you out of the list
you pasted in step 1: *"Number five."* and then that entry's fact.

**2. Have it said, wherever you like.** The whole script is listed for you, one line at a
time, each with a **Copy** button, and a *Copy the whole script* button for the lot. Open
**elevenlabs.io**, pick the voice you want — Snap is the one this format is usually read in
— paste a line, press download. One file per line. MP3 is fine.

**3. Bring the files back.** Drop them onto the big box and they fill the slots below in
order, top to bottom: the hook, then one per clip, then the line at the end. Or drop a file
straight onto one slot, or press *Put one here*. A slot left empty is simply silent — you do
not have to fill them all.

Nothing is generated by this app, nothing is sent anywhere, and there is no key or account
for it to keep. Two things it does do for you, which is the reason to bring the files in
here rather than lay them over the video yourself:

- **Every recording is levelled** on the way in. A download arrives at whatever loudness that
  website felt like, and would otherwise be the one line too quiet to hear under your music.
- **The timing is worked out for you**, so the numbers land with their clips, no two lines
  talk over each other, the closing line is pulled back to finish on the last frame, and the
  music drops out of the way under each one. Because a file's length is known the moment it
  lands, all of that is exact straight away, with no waiting at all.

Where a hook is there, the first clip does not also get a *"number five"* on top of it — two
lines fighting over the same second is the one arrangement that always sounds wrong. Turn the
cold open on in step 4 and the hook gets a place of its own, and clip one gets its line back.

Each clip's recording is remembered **by the clip**, so re-ordering the countdown — or *Mix
up the reveal order* — carries each line along with its clip. The two sliders at the bottom
are how loud the voice is and how far the music drops under it.

### The cold open

Underneath the recordings, on the same step, because it is built round the hook: a few
seconds up front where the picture is **pixelated out**, your title is the only thing anybody
can read, and the hook is read over it. Then the video starts for real from its first frame —
so you see the opening **twice**, but only the first time is it scrambled and spoken over.
That second look is the point: the first one buys the three seconds, the second pays them
back.

**You pick which bit of the video it shows.** A row of your clips appears — click one, then
slide to the moment inside it you want. It does not have to be the opening, and it does not
have to be clip one: pick the best two seconds you have, scramble those, and the video still
starts from its own beginning afterwards. That is what stops the hook getting in the way of
the video. Every change jumps the preview back to the top so you are looking at what you are
setting, and *Show me* does it on demand. The moment is remembered **by the clip**, so
re-ordering the countdown carries it along; take that clip out of the video and it quietly
goes back to the opening.

**Or bring in a clip of its own.** Drop a video onto *Where does that picture come from?* and
THAT is what plays under the hook — a piece of footage seen there and nowhere else. It gets
its own trim, so "let it run for about three seconds" is two sliders. It is **not** part of
the countdown: no number, no row on the side list, no spoken line, and it does not use up one
of your ten clips — a top five with one of these is still five clips, plus an opening. The
page tells you how its length compares with how long the opening actually runs (the picture
simply holds if it runs short), and *Run the opening for exactly this long* makes the two
match in one press. *Take it out* puts the moment-of-the-video picker back.

Because footage brought in for the opening is never seen again, there is nothing to give
away by hiding it — so **the scramble can be switched off** and it plays as it is. (Leave a
clip of its own scrambled and the page says so, with a one-click fix.) A moment of the
countdown wants the scramble; a clip of its own usually does not.

Behind it can also be *one frame of it, held still* (gives away the least of all) or *black*.
How scrambled is a slider, from a light mosaic to blocks the size of a fist. It runs for **as
long as the hook takes**, measured from the recording you brought in, or a set number of
seconds. The hook is also **written up on screen as it is said**, a word or three at a time,
because most people watch the first seconds with the sound off; that has its own show/hide,
size, colour and position.

Two things move into the intro while there is one. The **opening ring or arrow** is drawn
there rather than over the video, because marking the same opening twice only points out that
it is the same opening. And the **hook** plays there, which gives your first clip its "number
five" back — the two are no longer fighting over the same second. Nothing of the clip is heard
under the intro; the music carries on and ducks for the voice as usual.

**7. Sound** — Drop in a music file (MP3, M4A, WAV or OGG) and it runs the whole way
through, underneath your clips. A track shorter than the video simply starts again, and it
fades out at the end. Two sliders set how loud the music is and how loud the clips
themselves are, so you can have the music leading or sitting right under.

*The sound on every cut* is a short hit at the moment each new clip appears — a whoosh, a
ding, a pop or a thud. It is the thing that makes a countdown feel edited rather than just
joined together. Click one to hear it: that is the real sound, the same file that goes into
your video.

**8. Memes** — The stingers every ranking video is built out of, **sixty of them**: a
**vine boom** on a reveal, **dun dun dunnnn** just before a number lands, a **metal pipe**
clang on the clip where it went wrong, **emotional damage**, **sheeesh**, a **wrong
buzzer**, the **sad violin**, **to be continued** on the last clip. Pick one, then pick the
clip it goes on; a slider moves it to the exact moment inside that clip, and another sets
how loud it is. They are listed in the order they go off, so the rhythm of the video is
readable at a glance, and *Show me* takes the preview straight to one.

Sixty buttons would be a wall, so they are **grouped by the moment they are for** —
building up to a number, on the reveal, somebody reacting, when it goes badly, when it goes
well, for the ending — and there is a search box that looks at what each sound is FOR as
well as what it is called, so typing "wrong" finds the buzzer and the clang. Every one
shows **how long it runs**, which matters more than it looks: a stinger is never cut short,
so the ten-second suspense riser dropped on a four-second clip plays straight over the next
one. Sometimes that is exactly what you want; it should never be a surprise.

They sit **on top** of everything else — the music and your clips carry on underneath, which
is what makes a stinger read as an edit rather than as part of the footage. A sound is stuck
to its **clip**, so re-ordering the countdown (or *Mix up the reveal order*) carries it along.
Twelve in one video is the limit; past that it stops being editing and starts being a
soundboard.

The sounds come from **myinstants.com**, where they are free to play. The app fetches each
one **once**, on a press of *Get the sounds*, and keeps it on your computer — so this is the
only part of the whole app that touches the internet, and only until you have them. What you
hear when you press one is the very file that goes into the MP4.

**9. Save video** — Press **Make my video** and watch the bar fill up. When it finishes it
shows you exactly where the file is and **how big it came out in MB**, and gives you an
**Open the folder** button, plus a player so you can watch it back before uploading. The
size is read off the finished file itself, so it is the same number your computer shows
next to it — handy for knowing what you are about to upload.

---

## Take a video apart

This is the other way to get clips, and it has a place of its own along the top — reach it
whether or not a video is open. Drop in a **finished ranking video** and the app hands you
back the clips it was made from, one file each, with the writing cut off them.

It looks through the video and works out two things for you:

- **Which part of the screen is picture.** The title band, the list down the side and the
  caption are painted on top, and the give-away is that they never move while the clips
  change underneath. You get a box over the part that is only ever picture — drag its edges
  if you disagree, or press *Keep the full width* to keep more and deal with the leftovers
  afterwards. The little picture behind the box is the whole video averaged into one frame,
  so anything painted on shows up sharp against a blur of everything that moved.
- **Where the cuts are.** Every clip is listed with its length and a *Watch* button, and
  nothing is ever looked through twice — the list answers as you change your mind.

  The thing to know is that no app can be certain here, and it is not for want of trying:
  the clips somebody built their video from often have cuts of their own inside them, and a
  cut inside a clip looks exactly like the join between two clips. So there are three ways
  to get to the right answer, in the order worth reaching for them:

  1. **Say how many clips it is made of.** Most of these videos say so in the title — a top
     5 is five clips. Told that, the app takes the five strongest, best-spread pieces and
     stops, and the *Split at* slider disappears because it is no longer guessing.
  2. **The slider**, for a video whose length you do not know. Towards "every change" splits
     more, towards "big cuts only" splits less.
  3. **By hand**, which beats both. *Join to next* puts two pieces back together; press
     *Watch*, pause where a clip really starts, and *Split here* cuts it there. *Undo my
     changes* puts it all back.

  Where a piece says **the rank changed here**, the number or the list painted on the video
  changed at that moment too — which is the strongest sign there is that a new clip really
  did start, because those only change when one does.

Then *Cut out the clips* saves them into a folder of their own. From there, **Start a new
video with these** makes a whole new video out of them and opens it, and — if you had one
open already — *Add them to "..."* drops them into that one instead. Two things it cannot do: the music that was
playing over the finished video comes with the clips, and anything that was painted **over**
the picture is gone for good — cutting it off is the only honest answer, which is why you
can see exactly what is being kept.

---

## Find TikToks

*Find TikToks*, along the top of the app, looks for footage before you have any. Type what
you are after - `funny football moments`, `crazy street interviews`, `satisfying cleaning
videos` - press **Search**, and you get the five TikToks that match it best, each with its
picture, caption, creator, views, likes, comments, shares, length and when it went up, plus
**Open on TikTok** and **Copy link** (paste that link into TikTok Saver to keep the video).

**The five are chosen, not just sorted by views.** A video has to actually be about what you
typed - its caption has to mention it, or TikTok's own search has to have put it near the top
with a caption that does not say it is about something else. Of those, the ones more people
watched come first, and newer ones win a tie. So a 90-million-view cat video never shows up
for "funny football", however popular it is. Each card says which of your words it mentions
and where TikTok itself ranked it. If fewer than five really match, you get fewer, and the
page says so rather than padding the list out.

**Setting it up, once.** TikTok does not let other apps search it, so the searching is done
by a service called ScrapeCreators. Make a free account at
[scrapecreators.com](https://scrapecreators.com) - 100 free searches, no card - copy the API
key from your dashboard, paste it into the box on the Find TikToks screen and press *Keep it*.
It stays on this computer, in `data/scrapecreators.json`. (If you would rather set it up the
technical way, an environment variable called `SCRAPECREATORS_API_KEY` is used instead of the
box when it is set.)

**What it costs.** Each search is one ScrapeCreators credit - occasionally two, when the first
page of results is thin and a second is fetched. Nothing is ever searched while you type; only
the Search button spends anything. Searching the same words again within six hours is free:
the answer is kept, and the page says so. After you have used the free 100, ScrapeCreators is
pay as you go, and the credits never run out on a date. The page shows how many you have left
after each search.

---

## Things worth knowing

**The preview is honest.** The writing you see in the phone frame on the right is drawn by
the same code that burns it into the finished video, so what you see really is what you
get.

**Your look is remembered.** A new video starts out looking like the last one you worked
on, so you set your style once rather than every time. After that the look belongs to that
video — changing the colours on one never reaches another.

**Your work is saved as you go.** Refresh the page or come back tomorrow; every video is
where you left it, clips, trims, title and captions and all. Nothing is ever cleared to
make room for the next one — the next one is simply a new video in the list.

**Downloaded clips work.** A clip saved off TikTok, Instagram, YouTube or anywhere else
imports and exports normally, whatever it was saved as. Occasionally one arrives in a
format your browser cannot *display* (usually called HEVC, common from iPhones). The
finished video is unaffected, but the preview would be black - so the app spots it, tells
you, and offers a button that re-saves that clip in a few seconds so you can see it.

**Writing burned into a clip can be hidden.** Somebody else's subtitles are part of the
picture, so they cannot be deleted the way a subtitle file could - but the Clips step will
blur, cut or cover the strip they sit in, which is what everybody making these videos
actually does. A watermark in a corner can be dealt with the same way. The app will have a
look for the writing itself if you ask it to, and says so plainly when it cannot see any.

**Wide clips get cropped, not squashed.** A normal landscape clip is scaled up and the
middle is kept, so the important part should sit near the centre of the frame.

**Sound is kept and levelled.** Each clip brings its own audio, adjusted so one loud clip
does not blow out the others. Clips with no sound are fine — they get silence. Music and
the cut sounds are laid over the top of that, never in place of it.

**The cut sounds are made, not shipped.** There are no sound files in this folder. The
first time you pick a whoosh, ffmpeg builds it and keeps it in `data/sfx`. That is also the
file the page plays when you click it, so the thing you hear while choosing is exactly the
thing that ends up in the MP4.

**Where things live**

| Folder | What is in it |
|---|---|
| `output` | Your finished videos, and the clips taken out of any video you took apart. |
| `media` | Copies of the clips you imported, and any music you added. Safe to empty when you're done with a video. |
| `data` | Your saved looks and settings, and `projects`, where every video you have made is kept - one small file each. |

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
- **Every video is one file under `data/projects`** (`server/projects.js`), holding its
  clips, its wording AND its style. `data/style.json` is no longer "the" look — it is only
  the look a brand new video starts from, i.e. the last one you used, which is what lets an
  old video come back on screen exactly as it was left. The page opens on the list and holds
  no video until you pick one; the autosave writes to the open video's own file, and
  switching or closing flushes whatever was still waiting first, so the last keystrokes
  cannot go with the screen.
- The single `data/project.json` from before this existed is brought across on first start
  (`bringOldProjectAcross`) and becomes the first video in the list. It is READ, never
  written or deleted, and a marker file stops it being brought across twice.
- Deleting a video removes any clip or music file **no other video is using** — duplicating
  a video shares its clip files rather than copying them, so that check is what keeps a
  duplicate and its original from breaking each other.
- `npm run verify:projects` checks all of the above: saving, opening, renaming (an autosave
  cannot undo a rename), duplicating, deleting, shared files, the migration, and that a
  made-up id cannot reach outside the folder. It cleans up after itself.
- **The paste box: entries own the words and the numbers, clips own the picture.**
  `src/lib/rankparse.ts` is the only thing that reads pasted text, the way `playback.ts` is
  the only thing that decides timing - so a list cannot mean one thing on screen and another
  once it is saved. It returns entries AND problems, and the page applies nothing while a
  problem stands: a paste is all-or-nothing, because a countdown missing its number four is
  worse than one that will not load. Every problem carries the 1-based line number counted
  on the text exactly as pasted.
  A `RankEntry` (number, title, fact, and the clip it has been given, or null) lives on the
  project next to the clips. Three little functions in `ProjectContext.tsx` are the ONLY
  place the two meet: `writeWords` puts an entry's title, fact and number onto its clip's
  `label`, `caption` and `rank`; `inCardOrder`/`placed` put the clips into the play order the
  cards imply; and `unclash` guarantees no two clips wear the same number - a clip whose card
  is deleted keeps its own number and goes to the "on no card" tray rather than colliding
  with somebody else's. Everything downstream - the overlay, the side list, the voice,
  `render.js` - goes on reading clips exactly as it always has, which is why a whole new way
  of writing a video could be added without touching a line of the export.
  A header is read stepwise rather than by one regular expression, and a number is only a
  header when it is followed by a hash, punctuation or a space - so `2026 was a bad year`
  under an entry stays part of that entry's fact instead of becoming entry 202.
  `npm run verify:paste` bundles `rankparse.ts` with esbuild and runs it against the real
  list from the brief, fourteen ways of writing a header line, CRLF, jumbled paste order,
  and every refusal - checking each one names the right line.
- `src/lib/proven.ts` is the one-press look. The fixed part of it is the format; the rest is
  fitted by measuring - `measureTextLines` and `measureRail`, exported from `overlay.ts`, use
  the same font, wrapping and row maths the drawing does, so a size that measures as fitting
  is the size that gets drawn. It returns the new settings plus a plain-English list of what
  it changed and what it could not do for the user, and the panel keeps the old settings so
  one button puts them all back.
- **All overlay drawing happens in one file, `src/lib/overlay.ts`.** The preview draws to a
  canvas on screen; the export draws the same thing to an off-screen 1080×1920 canvas per
  clip and posts it as a transparent PNG, which ffmpeg composites with `overlay`. That is
  why the preview matches the export exactly, and why per-word highlight colours are easy.
- **Nothing fitted is ever stored.** `fitStyle()` in `overlay.ts` is called at the top of
  `drawOverlay`, so the title's size, the band's height and the whole side list are worked
  out from the room actually on screen every time the overlay is drawn - by the file that
  draws it. That is why the preview and the MP4 cannot disagree: there is no second,
  fitted copy of the style for them to fall out of step over. The one-press tune-up in
  `proven.ts` calls the same `fitTitleSize` / `fitRailIntoRoom`, so a pressed look and a
  live fit are the same maths. Two rules hold it together: the title only ever shrinks
  (so switching the fitting on can never blow a look up bigger than was asked for), and
  the writing along the bottom is allowed for at TWO lines whatever any one clip says, so
  the list cannot shuffle up and down between clips. Room is given up in a fixed order -
  row spacing, then name size, then the numbers, and the numbers by no more than
  `WIDTH_GIVES` - and the `#number` badge is stepped around vertically when it leaves a
  tall enough piece of screen, squeezed past on width only when it does not.
  `npm run verify:fit` bundles `overlay.ts` with esbuild, hands it a stand-in canvas and
  checks all of that; run it after touching the fitting.
- **The cold open is one more segment, in front of the clips.** Its picture is ANY moment of
  the video the user picks - `Project.introFrom` is `{ clipId, at }`, kept on the project and
  keyed by clip id for the same two reasons the brought-in recordings are (a saved look must
  not point at somebody else's footage; re-ordering must not change which moment shows).
  `introShows` in ProjectContext resolves it against the clips as they stand, so a clip that
  has been removed quietly means "the opening" - and the preview, the export and the picker
  all read that one resolved answer. The page hands the engine a `from: { file, at, end }`;
  the engine only checks the name is one of its own files. Default (null) is the first clip
  from its trim point, exactly as before.
  **`Project.introClip` beats it outright**: a whole `Clip` brought in for the opening alone,
  living OUTSIDE `clips` - no number, no card, no rail row, no spoken line, not counted
  towards `MAX_CLIPS`. That is the one rule that keeps it an opening rather than a sixth
  entry, and it is why `introShows` answers `own: true` for it: its own trim IS the choice of
  moment, so there is nothing left to resolve. `end` is sent BECAUSE of it - that file is in
  no countdown, so the engine has no clip to look a trim up in - and a `from` naming a file
  that has gone falls back to clip one rather than losing a whole render. The preview gives
  it a `<video>` of its own for the same reason the export gives it its own input: the clip
  player is busy holding clip one ready. `style.intro.scramble` can switch the mosaic OFF,
  which is what footage seen only here wants; on is the default and what an older page gets.
  When it is on it is `scale=small:flags=area`
  then `scale=1080x1920:flags=neighbor` - averaging on the way DOWN is what makes a block a
  block; sampling with `neighbor` both ways leaves fine detail perfectly readable, and is
  not what a canvas does either. That same sum is `mosaicSize` in `overlay.ts`, because the
  preview scrambles its picture with a canvas: change one, change both. Over it go the same
  two layers the rest of the overlay uses - ONE still PNG for the title, and a run of PNGs
  (one per frame, `-framerate` before the `-i`) for the hook being written up and the mark
  springing in. Its audio is silence: the voice has the intro to itself. How long it runs is
  `introSeconds()` in `playback.ts`, read by the preview and added to the timeline, which
  shifts every clip, every stinger and every spoken line along with it - and the hook moves
  into the intro, which is what gives clip one its own line back. `npm run verify:intro`
  proves the clock and the subtitle timings without ffmpeg; `verify:render` renders the
  thing and measures that the intro really is pixelated (a checkerboard goes from 255
  dark-to-light to 4), that with the scramble off it is left alone (254 against 254), that a
  clip in NO countdown can be the picture (197 bright against the countdown's 81), that the
  clip plays behind it, and that the video then starts again from its first frame.
- **The meme stingers are one of the two things in this app that come off the internet**, and the
  only thing it cannot make itself: a vine boom is a recording, not a waveform you can
  describe to ffmpeg the way `sfx.js` describes a whoosh. `server/memes.js` holds a list of
  forty - name, which moment of a countdown it is FOR, the file, and the page it came from -
  fetches each one ONCE on a press (five at a time, which turns most of a minute of waiting
  into about three seconds), checks it with ffprobe before keeping it, and stores it in
  `data/memes`, which is git-ignored: somebody else's audio must never reach a public repo.
  Nothing is fetched on page load, and a render never waits on the network - `readyMemes()`
  simply drops a hit whose sound is not on the disk, the same bargain the spoken lines get.
  Each entry carries a `use` putting it under one of six headings on the page, and how long
  it runs is measured once and remembered against the file's size and date - forty ffprobes
  every time the step was opened was forty processes for an answer that cannot change.
  **It has to be curl.** Cloudflare fingerprints the TLS handshake, not just the headers:
  Node's own `fetch` and ffmpeg's http reader both get a flat 403 from these URLs with
  byte-identical browser headers, and curl with the same headers gets the file. Swap it
  back to `fetch` and every download stops working.
  WHERE each one lands is `placeMemes()` in `src/lib/memes.ts` - read by the preview and
  handed to the export, the same discipline as `playback.ts` and `voice.ts`. A hit is kept
  by CLIP ID, so re-ordering the countdown carries it along; one whose clip has gone is
  dropped rather than slid onto its neighbour. In the mix they are laid over everything with
  `adelay` + `volume` and they neither duck nor are ducked - a stinger is meant to land on
  top, which is what makes it read as an edit. `npm run verify:memes` proves the placing
  (and that junk saved under a sound's name is never counted as ready); `verify:render`
  measures that a boom put 2.5s in really is -91 dB just before it and -7.8 dB on it.
- **Find TikToks is `server/tiktok.js`**, and it is the other thing that reaches the internet
  - the only one that can cost money. TikTok has no search a program may use, and every free
  route was tried on 2026-09-25 and is shut (tiktok.com 403s anything but its own signed web
  app, yt-dlp has no TikTok search and marks `tiktok:tag` broken, tikwm sits behind a
  Cloudflare challenge, DuckDuckGo says "anomaly", Bing returns one result). So it uses
  ScrapeCreators' `GET /v1/tiktok/search/keyword` with `x-api-key`, `sort_by=relevance`
  and `date_posted` - one credit a call, plain Node `fetch` (no Cloudflare there, unlike
  myinstants). The key is `SCRAPECREATORS_API_KEY`, else `data/scrapecreators.json` pasted in
  from the page; only the last four characters ever go back. `normalise()` reads both answer
  shapes (`{ aweme_info }` and the flat "trim" one in their docs), turns `video.duration`
  MILLISECONDS into seconds, and skips `.heic` covers a browser cannot show. `rankVideos()`
  chooses: relevance 0.55 (caption match 0.6 + TikTok's own place on a 1/(1+i/5) curve 0.4),
  views on a log scale 0.30, recency 0.10 (one-year half-life), likes-per-view 0.05; a
  video must match a third of the search, or sit in TikTok's top five with a caption that
  matches something or says nothing; at most two per creator. Answers are kept six hours
  under their own words (thumbnails are signed links that expire). `npm run verify:tiktok`
  proves the reading, the choosing and every failure against a stand-in server - no credit
  is spent, and `SCRAPECREATORS_URL` exists only so the page can be driven against one too.
- Render output: H.264 High / yuv420p, 1080×1920, 30fps, AAC 48kHz stereo, `+faststart`.
  Per clip: `trim` → `scale=…:force_original_aspect_ratio=increase` → `crop` → `overlay`,
  audio `atrim` → `loudnorm` → `apad`/`atrim` to an exact length, then one `concat`.
- Progress comes from ffmpeg's own `-progress pipe:1`, measured against the summed trim
  length, breaks and ending included.
- **Hiding burned-in subtitles lives in `server/subtitles.js`**, with the same sums in
  `src/lib/subtitles.ts` for the preview — change one and you must change the other. The band
  is in shares of the finished 1080×1920 frame, so the patch is applied *after* the clip has
  been framed and *before* any push, which is why it travels with the writing instead of
  sliding off it. `cut` is `crop` then a re-fill, `block` is `drawbox=t=fill`, `blur` is
  `split` → `crop` → `boxblur` (power 2) → `overlay` back in place. A loop-back ending
  re-renders the first clip, so it gets the same patch or the writing would flash back at the
  very end. The preview reproduces the cut with a CSS transform and the blur with a
  `backdrop-filter` band — a browser has no box blur, so that one is a close cousin rather
  than the identical filter, but the writing is unreadable in both.
- **`clean` takes the writing OUT rather than smearing over it**, and is the default. Two
  halves: find the letters, then fill them.
  - *Finding* is a top-hat and a bottom-hat — the band, less the band with thin bright things
    removed (`erosion`×n then `dilation`×n), and the same for thin dark things — `lighten`ed
    together, thresholded, grown past the stroke and feathered. That catches white letters,
    their black outline, and coloured text, because all of them are thin strokes and almost
    nothing else in a picture is.
  - *Filling* is `boxblur` → `alphamerge` with the mask → `overlay`, five times over. Each
    pass creeps the surrounding picture a little further into the letters, so what is left of
    them fades by a fraction each time, and nothing can leave the range a pixel is allowed.
    Normalising instead (blur the picture times the mask, divide by the blurred mask) is
    sharper and was tried, but it blows the band out to white wherever the letters cover most
    of it — which is exactly the busy clip you most want this for.
  - **Every branch that carries picture is pinned with `format=yuv420p`.** A `split` hands all
    of its outputs one format and the mask asks for `gray` part-way down one of them, so
    without the pins ffmpeg quietly settles on gray for the whole split and the finished clip
    comes out black and white. `verify:clean` measures saturation for exactly that reason.
  - A browser cannot run any of this, so there is no page-side stand-in. `coverPreview()`
    renders one frame of the band before and after instead, and `measureCover()` reports what
    share of the band the mask covers so the page can warn when the picture is too busy.
  - `npm run verify:clean` burns subtitles into a clip it kept a clean copy of and measures
    how close each way gets back to it: blur ~20 dB, taking it out ~26 dB, and everything
    outside the band untouched at 50+ dB. Run it after touching `server/subtitles.js`.
- **Taking a finished video apart is `server/takeapart.js`**, with the piece-building in
  `src/lib/takeapart.ts`. Three measurements, and they must run in SEPARATE BRANCHES of one
  decode (`split=3`): `blackdetect`/`freezedetect` sit between the frames and `select`'s
  scene score, and a cut that scores 0.29 on its own comes out at 0.02 through them — a real
  cut simply vanishes. The engine returns EVERY candidate with its scores, so the controls on
  the page re-decide without looking through the video again.
- **The picture is scored INSIDE THE CROP, and the writing through a mask of everything
  outside it.** Scoring the whole screen sounds safer and is not: the painted-on parts never
  change, so they quieten every frame equally and drag every real cut down towards the noise.
  On the video this was built against, the cuts score 0.23–0.32 across the whole screen —
  with a bar at 0.25, three of them are missed — and 0.33–0.42 inside the picture, clear of
  everything else. The writing is the second signal because a rank badge and a side list
  change **only** when a new clip starts, which is the one thing that tells a ranking video's
  own cuts from cuts that were already inside somebody's stock footage. It is weighted ×3
  (`WRITING_COUNTS`) because it moves a much smaller number, and it is evidence rather than
  proof — plenty of videos have none, and then the picture decides alone.
- The mask handed to that branch is a **27×48 PGM**, written by hand: a header and 1296
  bytes, which beats adding an image library. ffmpeg for both scene scans is run with the
  scan folder as its **working directory** so `metadata=print:file=` can take a bare name —
  a path inside a filter graph has to escape its colons, backslashes and commas, and this
  app lives in a folder called `claude code !!!!!!!!!!!!!!!!!!` on a `C:` drive.
- **Candidates are taken strongest-first, not in time order.** A swoosh, a flash and the real
  join all score within a second of each other, and the first of them is usually the swoosh.
  Told how many clips the video has, the picking relaxes one thing at a time: confident joins
  spread out the way real clips are, then confident joins anywhere, then anything. Without
  the first rung one flashy clip takes every place (5 clips came back as 20.2s, 1.6, 1.8, 2.1,
  7.5); without the last, a strong join is turned down for being a second too close and a much
  weaker one elsewhere takes it.
- The overlay is found by how little it MOVES. Each cell of a 27x48 grid is scored for how
  much it changes across 48 sampled frames and for how thick it is with letter strokes, both
  measured against what is usual for that video; then the biggest rectangle of clean cells is
  the suggested crop (largest-rectangle-under-a-histogram, one row at a time). A second
  suggestion keeps the full width and takes off only the bands top and bottom, which keeps
  far more picture at the price of leaving a side list on.
- A break between clips leaves black or frozen frames on the join, and those are trimmed off
  each piece — but only when the piece really does BEGIN or END inside one. Slow footage
  holds still for a moment all the time; an earlier rule that trimmed any still stretch near
  a join ate 1.4 seconds out of a real clip.
- Scene detection compares how much of the picture stopped matching, **not what colour it
  is**: two flat colours cut together score zero. That is why the test fixtures in
  `verify:takeapart` are a panning test pattern rather than plain colour washes, and why a
  video of very similar clips may need the slider.
- `npm run verify:takeapart` builds a finished video out of four clips of known colour and
  known length, with a title band and a side list painted over them, then takes it apart
  again and checks the crop clears the band, that every clip is found, that both measurements
  reach the page, that asking for a set number of clips returns that many AND lands on the
  right joins, that the break is left out, and that each finished file is the right piece —
  by its colour. Run it after touching `server/takeapart.js`.
- `findBand()` in the same file is the *Find the writing for me* button. It samples 12 frames
  as small grey pictures and scores each ROW by how much of it is **thin stroke** — pixels
  brighter than what is on *both* sides of them, or darker than both. A tree against the sky
  is an edge, not a stroke, so it never counts; a white letter on a pale sky does, even with
  no dark outline. A row only counts if its strokes also leave both side margins alone, which
  is what tells a line of writing from a rocky shoreline. The bar a row has to clear is set
  from the clip itself (three times the middling row), the band is *found* at the pitch of its
  strongest rows and then *followed out* to the quieter tops and tails of the letters, and
  when nothing stands out it returns null and the page says so rather than guessing.
- **Timing lives in `src/lib/playback.ts`** — how long each clip runs, the break after it,
  and the ending. The preview and the render both read it, so a break cannot land in one
  place on screen and somewhere else in the file.
- The push into a clip is `zoompan` on the base picture only, after a 1.5× prescale to stop
  it juddering. The overlay PNG is laid on afterwards, so it stays one still image per clip
  and never moves with the zoom. Amount 0 skips the filter entirely.
- Breaks are `tpad` on the end of a clip — `stop_mode=clone` to hold the frame,
  `stop_mode=add:color=black` to go black — so `concat` still works unchanged. A fade adds
  `fade=t=out` over the padded tail and a short `fade=t=in` on the next clip. Because the
  overlay goes on *after* the pad, the title and the list stay solid while only the picture
  sinks.
- The opening ring or arrow is the **one overlay that is not on screen for a whole clip**, so
  it is not baked into the clip's overlay PNG: the page draws it on its own, and the engine
  lays it over the first clip with `overlay=...:enable='lt(t,SECONDS)'`. Both halves clamp it
  to the first clip's length (`openerSeconds` in `playback.ts`, mirrored in `render.js`) — a
  mark still up after the cut would be pointing at something else entirely.
- **A mark that springs in cannot be one picture**, so with the spring on the page draws it
  once per frame and sends a *run* of pictures, which the engine takes as an image sequence
  (`-framerate 30` **before** the `-i`, or ffmpeg reads images at 25 and the spring lands late
  and slow) and composites with `eof_action=pass` — a still is told to `repeat`, a sequence
  must be told the opposite or its last frame would stick for the rest of the clip. With the
  spring off it is still one still picture, exactly as before. Every beat of the movement is
  worked out by `openerBeat()` in `overlay.ts` and nowhere else, so the spring lands in the
  MP4 exactly where it lands on screen.
- For the same reason the mark has **its own canvas in the preview**, under the writing: it is
  the one part of the overlay that moves while a clip plays, and animating it inside the main
  overlay would mean redrawing every word of the title thirty times a second. Paused, it is
  drawn settled — you cannot place a mark you are only ever seeing mid-flight.
- The mark's sound is generated like the cut stingers (`server/sfx.js`), and **each sound's
  file on disk is named after its recipe**, so changing how one is made can never leave the
  old one cached on somebody's computer. The preview matches that by drawing its black *underneath* the overlay
  (`OverlayInput.dim`), which is why the export must never pass `dim`.
- The two **zoom breaks** are a second `zoompan` over the padded tail, so they stack with any
  push the clip already had. `zoompan` can only zoom *in*, so zooming out first pads the
  picture onto a black canvas exactly big enough for the whole travel and eases the zoom back
  from that canvas' own value to 1.
- **Zoom out is three things, not one**, which is what makes it read as a phone-editor whip
  rather than a wobble: the break *magnifies* the held frame on a squared curve, so it opens
  on the very frame it cut from and is fastest as the next clip lands; the next clip then
  opens `from` wider and swooshes back out over `settle` seconds; and a `gblur` smears both
  halves, strongest at the join. `gblur` takes no expression, so the level is stepped by
  `sendcmd` — which is why that pair sits at the very *end* of a clip's chain, where the
  break's own frames exist to carry the clock. All four numbers are `ZOOM_OUT` in
  `src/lib/playback.ts`, copied into `server/render.js`; change them together.
- Neither zoom ever goes **below 1**, so the picture always fills the frame. Zoom out is also
  deliberately *not* prescaled: magnifying the frame itself is what makes it go soft as it
  rushes out, and `verify:render` checks a corner of the frame mid-break to prove no black
  bars ever appear.
- Music is a `-stream_loop -1` input trimmed to length; the cut sounds are one input per
  join, positioned with `adelay`. Everything meets the clip audio at a single `amix` with
  `normalize=0` — without that, adding a quiet stinger would duck the whole video.
- `npm run verify:render` builds throwaway clips and renders every combination the page can
  ask for, checking each comes out the right length, that a black break really is black, that
  a push really zooms, and that the music and stingers really reach the mix. Run it after
  touching `server/render.js`.
- **This app does not speak** (`server/voice.js`). Two ways of making it speak were built
  and both were removed: five voices recreated out of whatever Windows had installed, and
  one fetched from ElevenLabs with the user's own key. The Windows ones were band-limited
  and hard-compressed to pass as a TikTok read, and still sounded like an office PC; the
  fetched one meant a key to store, an account, a bill, and a rule about never re-speaking a
  line on a typing pause. Both are gone, along with `eleven.js`, `voice.ps1`, the key store
  and the recipe-hash cache. The user goes to ElevenLabs, downloads the file, and brings it
  in - and the app is better for owning less.
- **What is left is worth more than what went.** `bringInOwnLine` RE-MAKES an imported file
  rather than copying it: the same `loudnorm` every line gets, into `data/voice` as
  `own-<uuid>.wav`. That is what stops one line exported quietly and another loudly from
  being unmixable, and it means the render sees one kind of line and not two. A file's
  length is known the moment it lands, so every timing is exact immediately - no request, no
  wait, no cache.
- **The page decides every timing, the engine only places them** (`src/lib/voice.ts`) -
  the same bargain as `playback.ts`, so a line cannot land in one place in the preview and
  somewhere else in the MP4. The hook owns the first clip unless there is a cold open;
  recordings are keyed by CLIP ID so re-ordering the countdown carries each voice with its
  clip; and the music ducks around each line from one shared set of numbers held in both
  `src/lib/voice.ts` and `server/render.js`.
- The Voice step writes the SCRIPT for the user to take away (`VoicePanel.tsx`), built from
  the same `numberWord` and the same captions the video itself uses - so what they have said
  elsewhere is exactly what the video would have said.
- `npm run verify:voice` brings in a real file, measures in dB that it is levelled on the
  way in, that its length is known without anything being spoken, then builds a throwaway
  video and measures that the line reaches the mix, that the music ducks for it and comes
  back up, and that a line whose file has gone missing does not lose you the video.
