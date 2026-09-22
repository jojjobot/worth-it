// Proves the meme stingers: WHERE each one lands in the finished video, and what the
// engine does with the sounds themselves.
//
// The placing is arithmetic in src/lib/memes.ts - read by the preview and handed to the
// export - so it is checked here on its own, fast, with esbuild. Whether the sound really
// reaches the MP4 on that beat is verify:render's job.
//
//   npm run verify:memes
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

import {
  MEMES, MEME_GROUPS, isMemeName, memePath, listMemes, readyMemes, MEMES_DIR,
} from '../server/memes.js'
import { probeSeconds } from '../server/probe.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')

let failures = 0
function check(name, ok, detail = '') {
  if (!ok) failures += 1
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const near = (a, b, slack = 0.001) => Math.abs(a - b) <= slack

const out = mkdtempSync(path.join(tmpdir(), 'memes-'))
try {
  await build({
    entryPoints: [path.join(root, 'src/lib/memes.ts'), path.join(root, 'src/lib/playback.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    outdir: out,
    outExtension: { '.js': '.mjs' },
    logLevel: 'silent',
  })
  const { placeMemes, memesOn, groupMemeSounds, MAX_MEMES, MAX_MEME_VOLUME } =
    await import(pathToFileURL(path.join(out, 'memes.mjs')).href)
  const { buildTimeline } = await import(pathToFileURL(path.join(out, 'playback.mjs')).href)

  const clips = [
    { id: 'a', trimStart: 0, trimEnd: 3 },
    { id: 'b', trimStart: 0, trimEnd: 2 },
    { id: 'c', trimStart: 0, trimEnd: 4 },
  ]
  const hit = (id, clipId, at, volume = 1) => ({ id, sound: 'vine-boom', clipId, at, volume })

  console.log('\nwhere a stinger lands')
  {
    const timeline = buildTimeline(clips)
    const placed = placeMemes([hit('1', 'b', 0.5)], clips, timeline)
    check('on the clip it was dropped on, at the second it was set to',
      placed.length === 1 && near(placed[0].at, 3.5), `${placed[0]?.at}s into the video`)
    check('and it remembers which clip that was', placed[0].index === 1)
    check('and how far into it', near(placed[0].into, 0.5))
  }

  console.log('\nit moves with everything else')
  {
    // A cold open pushes the whole video along, and every stinger has to go with it - the
    // same reason the spoken lines are placed off the timeline rather than off a clip.
    const withIntro = buildTimeline(clips, undefined, undefined, 2.5)
    const placed = placeMemes([hit('1', 'b', 0.5)], clips, withIntro)
    check('a cold open in front pushes it along', near(placed[0].at, 6),
      `${placed[0].at}s, was 3.5s`)

    const withGaps = buildTimeline(clips, { kind: 'black', seconds: 0.4 })
    const afterGaps = placeMemes([hit('1', 'c', 0)], clips, withGaps)
    check('so do the breaks between clips', near(afterGaps[0].at, 3 + 0.4 + 2 + 0.4),
      `${afterGaps[0].at}s`)
  }

  console.log('\nit is stuck to its CLIP, not to a place in the countdown')
  {
    const timeline = buildTimeline(clips)
    const before = placeMemes([hit('1', 'c', 1)], clips, timeline)
    // The same three clips, scrambled the way "Mix up the reveal order" scrambles them.
    const mixed = [clips[2], clips[0], clips[1]]
    const after = placeMemes([hit('1', 'c', 1)], mixed, buildTimeline(mixed))
    check('re-ordering the countdown carries it along',
      before[0].index === 2 && after[0].index === 0 && near(after[0].into, 1),
      `clip 3 before, clip 1 after, still 1.0s in`)
    check('...which moves it in the video, as it must', !near(before[0].at, after[0].at),
      `${before[0].at}s before, ${after[0].at}s after`)
  }

  console.log('\nwhat happens when a clip changes under it')
  {
    const timeline = buildTimeline(clips)
    check('a clip that has been taken out drops its stingers',
      placeMemes([hit('1', 'gone', 0.5)], clips, timeline).length === 0)
    const shorter = [clips[0], { ...clips[1], trimEnd: 1 }, clips[2]]
    const squeezed = placeMemes([hit('1', 'b', 1.8)], shorter, buildTimeline(shorter))
    check('one past the end of a trimmed clip stays on that clip',
      near(squeezed[0].into, 1) && squeezed[0].index === 1,
      `${squeezed[0].into}s into a clip that is now 1s long`)
    check('and never before the start of one',
      near(placeMemes([hit('1', 'a', -5)], clips, timeline)[0].into, 0))
  }

  console.log('\nthe rest of the rules')
  {
    const timeline = buildTimeline(clips)
    const many = placeMemes(
      [hit('1', 'c', 2), hit('2', 'a', 0.5), hit('3', 'b', 0)],
      clips, timeline,
    )
    check('they come back in the order they go off',
      many.map((m) => m.key).join('') === '231', many.map((m) => m.key).join(''))
    check('every one keeps its own key, so nothing fires twice',
      new Set(many.map((m) => m.key)).size === 3)
    check('how loud cannot run away',
      placeMemes([hit('1', 'a', 0, 99)], clips, timeline)[0].volume === MAX_MEME_VOLUME)
    check('...or go below silence',
      placeMemes([hit('1', 'a', 0, -3)], clips, timeline)[0].volume === 0)
    check('nothing dropped in means nothing to place', placeMemes([], clips, timeline).length === 0)
    check('a dozen is the most one video takes', MAX_MEMES === 12, String(MAX_MEMES))
    check('the ones on one clip can be listed on their own',
      memesOn([hit('1', 'a', 2), hit('2', 'b', 0), hit('3', 'a', 0.5)], 'a')
        .map((m) => m.id).join('') === '31')
  }

  console.log('\nthe sounds themselves')
  {
    check('there is a proper soundboard of them', MEMES.length >= 40, `${MEMES.length} sounds`)
    check('no two of them answer to the same name',
      new Set(MEMES.map((m) => m.name)).size === MEMES.length)
    check('no two of them are the same file from myinstants',
      new Set(MEMES.map((m) => m.url)).size === MEMES.length)
    check('each one says what it is FOR', MEMES.every((m) => m.what.length > 12))
    check('each one says where it came from',
      MEMES.every((m) => m.from.startsWith('https://www.myinstants.com/')))
    check('...and the file it fetches comes from there too',
      MEMES.every((m) => m.url.startsWith('https://www.myinstants.com/media/sounds/')))
    check('a name it knows is a name it knows', isMemeName(MEMES[0].name))
    check('and one it does not is refused', !isMemeName('not-a-sound'))

    let guarded = false
    try { memePath('../../style') } catch (err) { guarded = err.message === 'UNKNOWN_MEME' }
    check('a made-up name cannot reach outside the sounds folder', guarded)
    check('every sound lives in the memes folder',
      MEMES.every((m) => path.dirname(memePath(m.name)) === MEMES_DIR))

    const listed = await listMemes()
    check('the list can be read without going near the internet',
      listed.length === MEMES.length)
    check('...and says which ones are already here',
      listed.every((sound) => sound.ready === existsSync(memePath(sound.name))),
      `${listed.filter((s) => s.ready).length} of ${MEMES.length} on this computer`)
    check('a sound that is here knows how long it runs',
      listed.every((sound) => !sound.ready || sound.seconds > 0))

    // Forty buttons in one grid is a wall nobody reads, so every sound belongs to one of
    // the moments of a countdown and the page shows them under those headings. A sound
    // whose group the engine does not know would land under a blank heading.
    console.log('\nthe headings they are shown under')
    check('every sound belongs to one of the groups',
      MEMES.every((m) => MEME_GROUPS.some((g) => g.use === m.use)),
      MEMES.filter((m) => !MEME_GROUPS.some((g) => g.use === m.use)).map((m) => m.name).join(', ')
        || 'all of them')
    check('no group is left with nothing in it',
      MEME_GROUPS.every((g) => MEMES.some((m) => m.use === g.use)),
      MEME_GROUPS.map((g) => `${g.label}: ${MEMES.filter((m) => m.use === g.use).length}`).join(', '))
    check('each one carries its heading, so the page joins nothing up',
      listed.every((sound) => sound.useLabel
        === MEME_GROUPS.find((g) => g.use === sound.use)?.label))

    const grouped = groupMemeSounds(listed)
    check('gathering them up loses none of them',
      grouped.reduce((n, g) => n + g.sounds.length, 0) === listed.length)
    check('...and keeps the engine\'s order, not the alphabet',
      grouped.map((g) => g.use).join(',')
        === MEME_GROUPS.filter((g) => MEMES.some((m) => m.use === g.use)).map((g) => g.use).join(','),
      grouped.map((g) => g.label).join(' / '))
    check('a search that matches nothing groups into nothing',
      groupMemeSounds([]).length === 0)

    // A render must never fail over a stinger, and must never be handed a name it cannot
    // place - so both are dropped here rather than passed on to ffmpeg.
    const ready = await readyMemes([
      { sound: 'not-a-sound', at: 1, volume: 1 },
      { sound: MEMES[0].name, at: 2, volume: 1 },
      { sound: MEMES[0].name, at: 0.5, volume: 1 },
    ])
    const have = existsSync(memePath(MEMES[0].name))
    check('a name the app does not know is dropped, not rendered',
      ready.every((r) => r.file !== 'not-a-sound'))
    check('the ones that are really here come back in time order',
      !have || (ready.length === 2 && ready[0].at === 0.5),
      have ? `${ready.length} of them` : 'none are fetched yet, so none came back')

    // A Cloudflare block page saved as an mp3 would be the worst kind of failure: cached
    // for ever, big enough to look "ready", and silent in every render from then on. What
    // stops it is that nothing is kept until ffprobe has found a length in it - so that is
    // what is checked here, on a file of pure junk.
    const junk = path.join(out, 'not-really-a-sound.mp3')
    writeFileSync(junk, Buffer.alloc(4000, 60))
    check('junk is not a sound, however big it is', (await probeSeconds(junk)) === 0)
    check('...while a real one measures', !existsSync(memePath(MEMES[0].name))
      || (await probeSeconds(memePath(MEMES[0].name))) > 0)
  }
} finally {
  rmSync(out, { recursive: true, force: true })
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
