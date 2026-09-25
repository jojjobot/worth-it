// The meme sounds - the stingers every ranking video on the internet is built out of. A
// boom on the reveal, a dun-dun-dun on the suspense, a clang on the one that hurt.
//
// Unlike the cut sounds next door in sfx.js, ffmpeg cannot MAKE any of these: a vine boom
// is a recording, not a waveform you can describe. So each one is FETCHED ONCE from
// myinstants.com - where it is already public and free to play - and kept in data/memes
// for ever after. That folder is git-ignored, which is the point: somebody else's audio
// must never end up committed to a public repo.
//
// Nothing is fetched behind the user's back. The page asks, on a press; if the computer is
// offline it says so in a sentence there and then, rather than letting a render fail hours
// later with a missing file.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, statSync, rmSync } from 'node:fs'
import path from 'node:path'

import { MEMES_DIR } from './paths.js'
import { probeSeconds } from './probe.js'

export { MEMES_DIR }

/**
 * The six jobs a stinger can do in a countdown, in the order they come up while making one.
 *
 * There are forty sounds now, which is far too many to read as one wall of buttons, and
 * sorting them alphabetically would only make somebody read all forty. So each one says
 * what it is FOR and the page shows them under these headings - you go to the heading for
 * the moment you are editing and choose between five, not forty.
 */
export const MEME_GROUPS = [
  { use: 'build', label: 'Building up to a number' },
  { use: 'hit', label: 'On the reveal' },
  { use: 'react', label: 'Somebody reacting' },
  { use: 'bad', label: 'When it goes badly' },
  { use: 'good', label: 'When it goes well' },
  { use: 'end', label: 'For the ending' },
]

/**
 * Every sound on offer. Chosen for a COUNTDOWN rather than for being funny on their own:
 * something for the build-up, the reveal, the impact, the reaction and the let-down.
 *
 * `what` is what the page shows, because "vine boom" means nothing to somebody who has not
 * made one of these videos before - "the deep boom on a reveal" does. `use` puts it under
 * one of the headings above. `from` is the page it lives on, kept so there is always a way
 * back to the source, and `file` is what it is called over there.
 *
 * Every entry here was fetched and measured before it was written down - the length shown
 * beside each one on the page is that measurement. Lengths matter more than they look:
 * these are mixed ON TOP and never trimmed, so a ten-second riser laid on a four-second
 * clip plays straight over the next two. That is a fair thing to do deliberately and an
 * unpleasant surprise by accident, which is why the page prints the seconds.
 */
export const MEMES = [
  // --- building up to a number ---------------------------------------------------------
  {
    name: 'dun-dun-dun',
    label: 'Dun dun dunnnn',
    use: 'build',
    what: 'The dramatic brass sting. Put it just before a number lands.',
    file: 'dun-dun-dun-sound-effect-brass_8nFBccR.mp3',
    from: 'https://www.myinstants.com/en/instant/dun-dun-dunnnnnnnn-68584/',
    url: 'https://www.myinstants.com/media/sounds/dun-dun-dun-sound-effect-brass_8nFBccR.mp3',
  },
  {
    name: 'drum-roll',
    label: 'Drum roll',
    use: 'build',
    what: 'The roll before a reveal. Start it a second before the number appears.',
    file: 'drum-roll-gaming-sound-effect-hd.mp3',
    from: 'https://www.myinstants.com/en/instant/drum-roll-sound-effect-92004/',
    url: 'https://www.myinstants.com/media/sounds/drum-roll-gaming-sound-effect-hd.mp3',
  },
  {
    name: 'suspense-sting',
    label: 'Suspense sting',
    use: 'build',
    what: 'A short stab of tension. The quick version of the dun-dun-dun.',
    file: 'sudden-suspense-sound-effect.mp3',
    from: 'https://www.myinstants.com/en/instant/sudden-suspense-64030/',
    url: 'https://www.myinstants.com/media/sounds/sudden-suspense-sound-effect.mp3',
  },
  {
    name: 'suspense-riser',
    label: 'Suspense riser',
    use: 'build',
    what: 'A long rising hum, for the run-up to number one. Ten seconds - it runs on.',
    file: 'cinematic-suspense-riser.mp3',
    from: 'https://www.myinstants.com/en/instant/cinematic-suspense-riser-10260/',
    url: 'https://www.myinstants.com/media/sounds/cinematic-suspense-riser.mp3',
  },
  {
    name: 'taco-bell-bong',
    label: 'Taco Bell bong',
    use: 'build',
    what: 'The two-note bong. Everybody knows it, nobody knows why.',
    file: 'taco-bell-bong-sfx.mp3',
    from: 'https://www.myinstants.com/en/instant/taco-bell-bong-42481/',
    url: 'https://www.myinstants.com/media/sounds/taco-bell-bong-sfx.mp3',
  },
  {
    name: 'among-us',
    label: 'Among Us reveal',
    use: 'build',
    what: 'The role-reveal sting. For the entry that is not what it looks like.',
    file: 'among-us-role-reveal-sound.mp3',
    from: 'https://www.myinstants.com/en/instant/among-us-role-reveal-sound-34956/',
    url: 'https://www.myinstants.com/media/sounds/among-us-role-reveal-sound.mp3',
  },

  // --- on the reveal -------------------------------------------------------------------
  {
    name: 'vine-boom',
    label: 'Vine boom',
    use: 'hit',
    what: 'The deep boom on a reveal. The one every ranking video uses.',
    file: 'vine-boom.mp3',
    from: 'https://www.myinstants.com/en/instant/vine-boom-sound-70972/',
    url: 'https://www.myinstants.com/media/sounds/vine-boom.mp3',
  },
  {
    name: 'cinematic-boom',
    label: 'Cinematic boom',
    use: 'hit',
    what: 'The trailer braam. Bigger and slower than the vine boom.',
    file: 'cinematicboom.mp3',
    from: 'https://www.myinstants.com/en/instant/cinematic-boom/',
    url: 'https://www.myinstants.com/media/sounds/cinematicboom.mp3',
  },
  {
    name: 'metal-pipe',
    label: 'Metal pipe',
    use: 'hit',
    what: 'The clang. For the clip where something goes wrong.',
    file: 'metal-pipe-clang.mp3',
    from: 'https://www.myinstants.com/en/instant/metal-pipe-clang-80894/',
    url: 'https://www.myinstants.com/media/sounds/metal-pipe-clang.mp3',
  },
  {
    name: 'air-horn',
    label: 'Air horn',
    use: 'hit',
    what: 'The MLG horn. Loud on purpose - turn it down if it is stealing the clip.',
    file: 'airhorn.mp3',
    from: 'https://www.myinstants.com/en/instant/mlg-airhorn/',
    url: 'https://www.myinstants.com/media/sounds/airhorn.mp3',
  },
  {
    name: 'explosion',
    label: 'Explosion',
    use: 'hit',
    what: 'A bang. For the entry that blows the rest away.',
    file: 'explosion-meme_dTCfAHs.mp3',
    from: 'https://www.myinstants.com/en/instant/explosion-meme-33169/',
    url: 'https://www.myinstants.com/media/sounds/explosion-meme_dTCfAHs.mp3',
  },
  {
    name: 'hitmarker',
    label: 'Hitmarker',
    use: 'hit',
    what: 'The tiny gaming tick. Half a second - good on an exact frame.',
    file: 'hitmarker-sound-effect.mp3',
    from: 'https://www.myinstants.com/en/instant/hitmarker-noise/',
    url: 'https://www.myinstants.com/media/sounds/hitmarker-sound-effect.mp3',
  },
  {
    name: 'bonk',
    label: 'Bonk',
    use: 'hit',
    what: 'A cartoon knock on the head. For a clip that deserved it.',
    file: 'cartoon-bonk.mp3',
    from: 'https://www.myinstants.com/en/instant/cartoon-bonk-87493/',
    url: 'https://www.myinstants.com/media/sounds/cartoon-bonk.mp3',
  },
  {
    name: 'boing',
    label: 'Boing',
    use: 'hit',
    what: 'A spring. Lands well on anything bouncing or falling over.',
    file: 'cartoon-boing_7vRWDlc.mp3',
    from: 'https://www.myinstants.com/en/instant/cartoon-boing-sfx-15600/',
    url: 'https://www.myinstants.com/media/sounds/cartoon-boing_7vRWDlc.mp3',
  },

  // --- somebody reacting ---------------------------------------------------------------
  {
    name: 'bruh',
    label: 'Bruh',
    use: 'react',
    what: 'The one-word reaction. Short enough to drop anywhere.',
    file: 'movie_1.mp3',
    from: 'https://www.myinstants.com/en/instant/bruh/',
    url: 'https://www.myinstants.com/media/sounds/movie_1.mp3',
  },
  {
    name: 'emotional-damage',
    label: 'Emotional damage',
    use: 'react',
    what: 'The Steven He shout. For the entry that hurts to watch.',
    file: 'emotional-damage-steven-he.mp3',
    from: 'https://www.myinstants.com/en/instant/emotional-damage-steven-he-18512/',
    url: 'https://www.myinstants.com/media/sounds/emotional-damage-steven-he.mp3',
  },
  {
    name: 'sheesh',
    label: 'Sheeesh',
    use: 'react',
    what: 'Being impressed, out loud. For the one that is genuinely good.',
    file: 'sheeshsoundeffect1.mp3',
    from: 'https://www.myinstants.com/en/instant/sheeeeesh-35698/',
    url: 'https://www.myinstants.com/media/sounds/sheeshsoundeffect1.mp3',
  },
  {
    name: 'anime-wow',
    label: 'Anime wow',
    use: 'react',
    what: 'The high "wow". The friendliest sound on this list.',
    file: 'anime-wow-sound-effect.mp3',
    from: 'https://www.myinstants.com/en/instant/anime-wow/',
    url: 'https://www.myinstants.com/media/sounds/anime-wow-sound-effect.mp3',
  },
  {
    name: 'oh-my-god-bro',
    label: 'Oh my god bro',
    use: 'react',
    what: 'The disbelief one. Nearly seven seconds, so give it room.',
    file: 'oh-my-god-bro-ah-hell-nah.mp3',
    from: 'https://www.myinstants.com/en/instant/oh-my-god-bro-ah-hell-nah-13310/',
    url: 'https://www.myinstants.com/media/sounds/oh-my-god-bro-ah-hell-nah.mp3',
  },
  {
    name: 'aughhh',
    label: 'Aughhh',
    use: 'react',
    what: 'The TikTok groan. For something painful happening on screen.',
    file: 'aughhhh-tiktok.mp3',
    from: 'https://www.myinstants.com/en/instant/aughhhh-tiktok-40656/',
    url: 'https://www.myinstants.com/media/sounds/aughhhh-tiktok.mp3',
  },
  {
    name: 'roblox-oof',
    label: 'Oof',
    use: 'react',
    what: 'The Roblox death noise. One second, and it says everything.',
    file: 'roblox-death-sound_1.mp3',
    from: 'https://www.myinstants.com/en/instant/roblox-oof/',
    url: 'https://www.myinstants.com/media/sounds/roblox-death-sound_1.mp3',
  },
  {
    name: 'goofy-ahh-running',
    label: 'Goofy running',
    use: 'react',
    what: 'The silly run. Put it under anything moving fast and badly.',
    file: 'goofy-ahh-runnin.mp3',
    from: 'https://www.myinstants.com/en/instant/goofy-ahh-runnin-25331/',
    url: 'https://www.myinstants.com/media/sounds/goofy-ahh-runnin.mp3',
  },
  {
    name: 'laugh-track',
    label: 'Laugh track',
    use: 'react',
    what: 'A sitcom audience. Tells people the clip was the joke.',
    file: 'laughter.mp3',
    from: 'https://www.myinstants.com/en/instant/laugh-track-2/',
    url: 'https://www.myinstants.com/media/sounds/laughter.mp3',
  },
  {
    name: 'applause',
    label: 'Applause',
    use: 'react',
    what: 'A room clapping. Seven seconds, so it carries over a whole entry.',
    file: 'applause-4.mp3',
    from: 'https://www.myinstants.com/en/instant/applause/',
    url: 'https://www.myinstants.com/media/sounds/applause-4.mp3',
  },

  // --- when it goes badly --------------------------------------------------------------
  {
    name: 'sad-violin',
    label: 'Sad violin',
    use: 'bad',
    what: 'The tiny violin. For the entry nobody feels sorry for.',
    file: 'tf_nemesis.mp3',
    from: 'https://www.myinstants.com/en/instant/sad-violin-the-meme-one/',
    url: 'https://www.myinstants.com/media/sounds/tf_nemesis.mp3',
  },
  {
    name: 'sad-trombone',
    label: 'Sad trombone',
    use: 'bad',
    what: 'Womp womp. The kind way of saying somebody failed.',
    file: 'sadtrombone.swf.mp3',
    from: 'https://www.myinstants.com/en/instant/sad-trombone/',
    url: 'https://www.myinstants.com/media/sounds/sadtrombone.swf.mp3',
  },
  {
    name: 'crickets',
    label: 'Crickets',
    use: 'bad',
    what: 'Silence, with insects in it. For the entry nobody reacted to.',
    file: 'crickets-chirping.mp3',
    from: 'https://www.myinstants.com/en/instant/crickets-chirping/',
    url: 'https://www.myinstants.com/media/sounds/crickets-chirping.mp3',
  },
  {
    name: 'wrong-buzzer',
    label: 'Wrong buzzer',
    use: 'bad',
    what: 'The game-show no. Good over a claim you are about to knock down.',
    file: 'wrong-answer-buzzer.mp3',
    from: 'https://www.myinstants.com/en/instant/wrong-answer-buzzer-6983/',
    url: 'https://www.myinstants.com/media/sounds/wrong-answer-buzzer.mp3',
  },
  {
    name: 'windows-error',
    label: 'Windows error',
    use: 'bad',
    what: 'The XP ding of doom. For when something breaks.',
    file: 'erro.mp3',
    from: 'https://www.myinstants.com/en/instant/windows-xp-error/',
    url: 'https://www.myinstants.com/media/sounds/erro.mp3',
  },
  {
    name: 'gta-wasted',
    label: 'Wasted',
    use: 'bad',
    what: 'The GTA death sting. The funniest way to say it ended there.',
    file: 'gta-v-wasted-death-sound.mp3',
    from: 'https://www.myinstants.com/en/instant/gta-v-wasted-death-sound-8038/',
    url: 'https://www.myinstants.com/media/sounds/gta-v-wasted-death-sound.mp3',
  },
  {
    name: 'record-scratch',
    label: 'Record scratch',
    use: 'bad',
    what: 'The stop-everything scratch. Put it on the moment it all turns.',
    file: 'record-scratch.mp3',
    from: 'https://www.myinstants.com/en/instant/record-scratch/',
    url: 'https://www.myinstants.com/media/sounds/record-scratch.mp3',
  },
  {
    name: 'fart-reverb',
    label: 'Fart with reverb',
    use: 'bad',
    what: 'Exactly what it says. Use once per video, at most.',
    file: 'fart-with-reverb.mp3',
    from: 'https://www.myinstants.com/en/instant/fart-with-reverb-17715/',
    url: 'https://www.myinstants.com/media/sounds/fart-with-reverb.mp3',
  },
  {
    name: 'censor-beep',
    label: 'Censor beep',
    use: 'bad',
    what: 'A quarter-second beep, for a word you would rather nobody heard.',
    file: 'censor-beep-1.mp3',
    from: 'https://www.myinstants.com/en/instant/censor-beep-1/',
    url: 'https://www.myinstants.com/media/sounds/censor-beep-1.mp3',
  },

  // --- when it goes well ---------------------------------------------------------------
  {
    name: 'correct-ding',
    label: 'Correct ding',
    use: 'good',
    what: 'The game-show yes. The other half of the wrong buzzer.',
    file: 'ding-sound-effect.mp3',
    from: 'https://www.myinstants.com/en/instant/correct-ding-gameshow/',
    url: 'https://www.myinstants.com/media/sounds/ding-sound-effect.mp3',
  },
  {
    name: 'mario-coin',
    label: 'Coin',
    use: 'good',
    what: 'The Mario coin. Three quarters of a second of pure reward.',
    file: 'super-mario-coin-sound.mp3',
    from: 'https://www.myinstants.com/en/instant/coin-mario/',
    url: 'https://www.myinstants.com/media/sounds/super-mario-coin-sound.mp3',
  },
  {
    name: 'hallelujah',
    label: 'Hallelujah',
    use: 'good',
    what: 'A choir, briefly. For the one entry that got it right.',
    file: 'hallelujahshort.swf.mp3',
    from: 'https://www.myinstants.com/en/instant/hallelujah/',
    url: 'https://www.myinstants.com/media/sounds/hallelujahshort.swf.mp3',
  },
  {
    name: 'rimshot',
    label: 'Ba dum tss',
    use: 'good',
    what: 'The drummer landing a joke. Straight after the punchline, not on it.',
    file: 'badumtss.swf.mp3',
    from: 'https://www.myinstants.com/en/instant/rimshot/',
    url: 'https://www.myinstants.com/media/sounds/badumtss.swf.mp3',
  },
  {
    name: 'discord-ping',
    label: 'Discord ping',
    use: 'good',
    what: 'The notification blip. Half a second - makes people check their phone.',
    file: 'discord-notification.mp3',
    from: 'https://www.myinstants.com/en/instant/discord-notification-38119/',
    url: 'https://www.myinstants.com/media/sounds/discord-notification.mp3',
  },

  // --- for the ending ------------------------------------------------------------------
  {
    name: 'to-be-continued',
    label: 'To be continued',
    use: 'end',
    what: 'The roundabout riff. Put it on the last clip and end on a cliffhanger.',
    file: 'yes-roundabout.mp3',
    from: 'https://www.myinstants.com/en/instant/-to-be-continued/',
    url: 'https://www.myinstants.com/media/sounds/yes-roundabout.mp3',
  },
  {
    name: 'curb-your-enthusiasm',
    label: 'Curb your enthusiasm',
    use: 'end',
    what: 'The awkward piano. Fourteen seconds - it is meant to play you out.',
    file: 'curb-your-enthusiasm.mp3',
    from: 'https://www.myinstants.com/en/instant/curb-your-enthusiasm-26943/',
    url: 'https://www.myinstants.com/media/sounds/curb-your-enthusiasm.mp3',
  },

  // --- twenty more, 2026-09-25 -----------------------------------------------------------
  // Same rules as the forty: each one downloaded, measured with ffprobe, checked against the
  // others for being the same file twice, and its `from` page fetched to confirm it plays
  // this `url`. Two were swapped for shorter cuts once measured - a 61s clock and an 11.8s
  // Inception horn - because a stinger is never trimmed. Jeopardy (15s) was left out.
  // They sit at the end, and each still lands under its own heading: groups are gathered by
  // `use`, not by where an entry is in this list.
  {
    name: 'inception-horn',
    label: 'Inception horn',
    use: 'build',
    what: 'The huge BRAAAM. Three seconds of pure weight before a big number.',
    file: 'inceptionbutton.mp3',
    from: 'https://www.myinstants.com/en/instant/inception-button/',
    url: 'https://www.myinstants.com/media/sounds/inceptionbutton.mp3',
  },
  {
    name: 'clock-ticking',
    label: 'Clock ticking',
    use: 'build',
    what: 'Ticking under the wait. Eight seconds - start it early, it runs over the cut.',
    file: 'clock-ticking-sound-effect_tAETVYt.mp3',
    from: 'https://www.myinstants.com/en/instant/tickingteo-5143/',
    url: 'https://www.myinstants.com/media/sounds/clock-ticking-sound-effect_tAETVYt.mp3',
  },
  {
    name: 'fbi-open-up',
    label: 'FBI open up',
    use: 'hit',
    what: 'The door getting kicked in. For a number that should not be allowed.',
    file: 'fbi-open-up-sfx.mp3',
    from: 'https://www.myinstants.com/en/instant/fbi-open-up-3322/',
    url: 'https://www.myinstants.com/media/sounds/fbi-open-up-sfx.mp3',
  },
  {
    name: 'whip-crack',
    label: 'Whip crack',
    use: 'hit',
    what: 'The Johnny Test whip. A snappy crack right on the cut.',
    file: 'johnny-test-whip-crack.mp3',
    from: 'https://www.myinstants.com/en/instant/johnny-test-whip-crack/',
    url: 'https://www.myinstants.com/media/sounds/johnny-test-whip-crack.mp3',
  },
  {
    name: 'slap',
    label: 'Slap',
    use: 'hit',
    what: 'One hard slap. Lands on the exact frame something hits.',
    file: 'slap-soundmaster13-49669815_4L20wGP.mp3',
    from: 'https://www.myinstants.com/en/instant/slap-hard-84097/',
    url: 'https://www.myinstants.com/media/sounds/slap-soundmaster13-49669815_4L20wGP.mp3',
  },
  {
    name: 'anime-punch',
    label: 'Anime punch',
    use: 'hit',
    what: 'The big cartoon-fight impact. Heavier than the slap.',
    file: 'strongpunch.mp3',
    from: 'https://www.myinstants.com/en/instant/anime-punch/',
    url: 'https://www.myinstants.com/media/sounds/strongpunch.mp3',
  },
  {
    name: 'owen-wilson-wow',
    label: 'Owen Wilson wow',
    use: 'react',
    what: 'Half a second of "wow". The quickest reaction there is.',
    file: '6_1Njp68r.mp3',
    from: 'https://www.myinstants.com/en/instant/owen-wilson-wow-80640/',
    url: 'https://www.myinstants.com/media/sounds/6_1Njp68r.mp3',
  },
  {
    name: 'huh-cat',
    label: 'Huh? cat',
    use: 'react',
    what: 'The confused cat. For the number that makes no sense.',
    file: 'huh-cat.mp3',
    from: 'https://www.myinstants.com/en/instant/huh-cat-21280/',
    url: 'https://www.myinstants.com/media/sounds/huh-cat.mp3',
  },
  {
    name: 'oh-no-laugh',
    label: 'Oh no no no (laugh)',
    use: 'react',
    what: 'The "oh no, no no no" giggle. Eleven seconds - it plays on into the next clip.',
    file: 'oh-no-no-no-no-laugh.mp3',
    from: 'https://www.myinstants.com/en/instant/oh-no-no-no-laugh-56694/',
    url: 'https://www.myinstants.com/media/sounds/oh-no-no-no-no-laugh.mp3',
  },
  {
    name: 'nani',
    label: 'Omae wa mou... NANI',
    use: 'react',
    what: 'The anime "NANI?!" - loud. For a total shock.',
    file: 'nani_Pmxf5n3.mp3',
    from: 'https://www.myinstants.com/en/instant/omae-wa-mou-shindeiru-nani-494/',
    url: 'https://www.myinstants.com/media/sounds/nani_Pmxf5n3.mp3',
  },
  {
    name: 'crowd-gasp',
    label: 'Crowd gasp',
    use: 'react',
    what: 'A whole room gasping. One second, right on the reveal.',
    file: 'gasp_SJHmiqB.mp3',
    from: 'https://www.myinstants.com/en/instant/crowd-gasp-45750/',
    url: 'https://www.myinstants.com/media/sounds/gasp_SJHmiqB.mp3',
  },
  {
    name: 'mlg-wow',
    label: 'MLG wow',
    use: 'react',
    what: 'The MLG montage "WOW". Quiet - turn it up on its hit.',
    file: 'wow-mlg-sound-effect.mp3',
    from: 'https://www.myinstants.com/en/instant/wow-mlg/',
    url: 'https://www.myinstants.com/media/sounds/wow-mlg-sound-effect.mp3',
  },
  {
    name: 'price-is-right-fail',
    label: 'Price is Right fail',
    use: 'bad',
    what: 'The game-show losing horn. For the worst one on the list.',
    file: 'the-price-is-right-losing-horn.mp3',
    from: 'https://www.myinstants.com/en/instant/the-price-is-right-losing-horn/',
    url: 'https://www.myinstants.com/media/sounds/the-price-is-right-losing-horn.mp3',
  },
  {
    name: 'spongebob-disappointed',
    label: 'SpongeBob disappointed',
    use: 'bad',
    what: 'The let-down sting from SpongeBob.',
    file: 'spongebob-disappointed-sound-effect.mp3',
    from: 'https://www.myinstants.com/en/instant/spongebob-disappointed-7369/',
    url: 'https://www.myinstants.com/media/sounds/spongebob-disappointed-sound-effect.mp3',
  },
  {
    name: 'mission-failed',
    label: 'Mission failed',
    use: 'bad',
    what: '"Mission failed, we\'ll get em next time." For the one that did not work out.',
    file: 'mission-failed-well-get-em-next-time.mp3',
    from: 'https://www.myinstants.com/en/instant/mission-failed-well-get-them-6/',
    url: 'https://www.myinstants.com/media/sounds/mission-failed-well-get-em-next-time.mp3',
  },
  {
    name: 'minecraft-level-up',
    label: 'Minecraft level up',
    use: 'good',
    what: 'The level-up chime. For a number that is an upgrade.',
    file: 'levelup.mp3',
    from: 'https://www.myinstants.com/en/instant/minecraft-level-up-sound/',
    url: 'https://www.myinstants.com/media/sounds/levelup.mp3',
  },
  {
    name: 'cha-ching',
    label: 'Cha-ching',
    use: 'good',
    what: 'The cash register. For anything about money, or a win.',
    file: 's1_c5-online-audio-converter.mp3',
    from: 'https://www.myinstants.com/en/instant/sonic-cash-register-cha-ching-67171/',
    url: 'https://www.myinstants.com/media/sounds/s1_c5-online-audio-converter.mp3',
  },
  {
    name: 'victory-fanfare',
    label: 'Victory fanfare',
    use: 'good',
    what: 'The Final Fantasy win music. Ten seconds - made for number one.',
    file: 'final-fantasy-vii-victory-fanfare-1.mp3',
    from: 'https://www.myinstants.com/en/instant/final-fantasy-victory-fanfare/',
    url: 'https://www.myinstants.com/media/sounds/final-fantasy-vii-victory-fanfare-1.mp3',
  },
  {
    name: 'few-moments-later',
    label: 'A few moments later',
    use: 'end',
    what: 'The SpongeBob time-skip card voice. Works between clips too.',
    file: 'a-few-moments-later-hd.mp3',
    from: 'https://www.myinstants.com/en/instant/spongebob-a-few-moments-later-/',
    url: 'https://www.myinstants.com/media/sounds/a-few-moments-later-hd.mp3',
  },
  {
    name: 'thats-all-folks',
    label: "That's all folks",
    use: 'end',
    what: 'Porky Pig signing off. The last thing in the video.',
    file: 'thats-all-folks-porky.mp3',
    from: 'https://www.myinstants.com/en/instant/thats-all-folks-porky-44507/',
    url: 'https://www.myinstants.com/media/sounds/thats-all-folks-porky.mp3',
  },
]

const BY_NAME = new Map(MEMES.map((meme) => [meme.name, meme]))
const GROUP_LABEL = new Map(MEME_GROUPS.map((group) => [group.use, group.label]))

/** One this app knows about - which is all the page is ever allowed to ask for by name. */
export const isMemeName = (name) => BY_NAME.has(String(name ?? ''))

/** Where a sound is kept. Always inside the memes folder, whatever was asked for. */
export function memePath(name) {
  const meme = BY_NAME.get(String(name ?? ''))
  if (!meme) throw new Error('UNKNOWN_MEME')
  return path.join(MEMES_DIR, `${meme.name}.mp3`)
}

/** Already here and big enough to be a sound rather than an error page. */
const here = (file) => existsSync(file) && statSync(file).size > 2000

const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  + ' (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36'

/**
 * **It has to be curl.** The site sits behind Cloudflare, and Cloudflare does not only
 * read the headers - it fingerprints the TLS handshake underneath them. Node's own `fetch`
 * and ffmpeg's http reader both get a flat **403** from this URL with byte-identical
 * browser headers; curl, with the same headers, gets the file. So this is not a preference
 * and it is not laziness: swap it back to `fetch` and every one of these downloads stops
 * working. Windows 10 and 11 ship curl.exe in System32, and macOS and Linux have had it
 * for ever, so it is no more of an ask than ffmpeg already is.
 */
function curlCommand() {
  if (process.platform === 'win32') {
    const system32 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe')
    if (existsSync(system32)) return system32
  }
  return 'curl'                                  // on the PATH everywhere else
}

/**
 * Fetch one, if it is not already on the computer, and hand back where it is.
 *
 * It lands under a temporary name and is only moved into place once ffprobe has agreed it
 * is really a sound. Without that, a Cloudflare block page saved as `vine-boom.mp3` would
 * sit in the cache for ever, quietly ruining every render that used it - and `here()` would
 * cheerfully report it as ready.
 */
export async function ensureMeme(name) {
  const meme = BY_NAME.get(String(name ?? ''))
  if (!meme) throw new Error('UNKNOWN_MEME')

  mkdirSync(MEMES_DIR, { recursive: true })
  const file = memePath(meme.name)
  if (here(file)) return file

  // Two presses in a row, or a press while the page is playing one, must not have two curls
  // writing the same `.part` file. Whoever asked second waits on the first one's promise.
  const already = FETCHING.get(meme.name)
  if (already) return already
  const fetching = fetchMeme(meme, file).finally(() => FETCHING.delete(meme.name))
  FETCHING.set(meme.name, fetching)
  return fetching
}

/** The downloads in flight right now, by name. See `ensureMeme`. */
const FETCHING = new Map()

async function fetchMeme(meme, file) {
  const partly = `${file}.part`
  await new Promise((resolve, reject) => {
    const child = spawn(curlCommand(), [
      '-sS', '--fail', '--location', '--max-time', '30',
      '-A', BROWSER,
      '-e', 'https://www.myinstants.com/',
      '-o', partly,
      meme.url,
    ], { windowsHide: true })
    child.on('error', () => reject(new Error('MEME_OFFLINE')))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('MEME_REFUSED'))))
  }).catch((err) => {
    try { rmSync(partly, { force: true }) } catch { /* nothing to clean up */ }
    throw err
  })

  const seconds = here(partly) ? await probeSeconds(partly) : 0
  if (!seconds) {
    try { rmSync(partly, { force: true }) } catch { /* nothing to clean up */ }
    throw new Error('MEME_REFUSED')
  }
  renameSync(partly, file)
  return file
}

/**
 * How long each sound runs, remembered.
 *
 * Measuring is a whole ffprobe process, and the page asks for the list every time the step
 * is opened. With forty sounds that was forty processes for an answer that cannot change:
 * these files are written once and never touched again. So it is kept against the file's
 * size and date, which means a file that IS replaced is measured again rather than trusted.
 */
const MEASURED = new Map()

async function lengthOf(file) {
  const { size, mtimeMs } = statSync(file)
  const key = `${file}|${size}|${mtimeMs}`
  const known = MEASURED.get(key)
  if (known !== undefined) return known
  const seconds = await probeSeconds(file)
  MEASURED.set(key, seconds)
  return seconds
}

/**
 * The whole list for the page: what each one is, what it is for, how long it runs, and
 * whether it is already on this computer. Nothing is fetched here - the list has to be
 * readable offline, or the step could not even tell you what it was missing.
 */
export async function listMemes() {
  const list = []
  for (const meme of MEMES) {
    const file = memePath(meme.name)
    const ready = here(file)
    list.push({
      name: meme.name,
      label: meme.label,
      use: meme.use,
      // The heading travels WITH the sound rather than as a second list the page has to
      // join up: the engine decides what the groups are called, exactly as it decides what
      // each sound is called, and the page only has to put like with like.
      useLabel: GROUP_LABEL.get(meme.use) ?? '',
      what: meme.what,
      from: meme.from,
      ready,
      seconds: ready ? await lengthOf(file) : 0,
    })
  }
  return list
}

/**
 * Place every meme hit a video asks for, dropping any whose sound is not on the computer.
 *
 * Same bargain as the spoken lines: a whole video is never worth failing to render over
 * one missing stinger. Nothing is fetched from here either - a render must never wait on
 * the internet.
 */
export async function readyMemes(hits) {
  const made = []
  for (const hit of Array.isArray(hits) ? hits : []) {
    if (!isMemeName(hit?.sound)) continue
    const file = memePath(hit.sound)
    if (!here(file)) continue
    made.push({
      file,
      at: Math.max(0, Number(hit?.at) || 0),
      volume: Math.max(0, Math.min(2, Number(hit?.volume ?? 1) || 0)),
    })
  }
  return made.sort((a, b) => a.at - b.at)
}
