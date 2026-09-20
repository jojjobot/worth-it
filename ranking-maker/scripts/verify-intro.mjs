// Proves the sums behind the cold open: how long it runs, where it pushes everything else
// to, where the hook is spoken, and when each lump of it appears on screen.
//
// None of that touches ffmpeg or a canvas - it is arithmetic in src/lib, read by the
// preview and handed to the engine - so it is checked here on its own, fast, with the two
// files bundled by esbuild. What the picture actually comes out like is verify:render's
// job; this is about the clock.
//
//   npm run verify:intro
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')

let failures = 0
function check(name, ok, detail = '') {
  if (!ok) failures += 1
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const near = (a, b, slack = 0.001) => Math.abs(a - b) <= slack

const out = mkdtempSync(path.join(tmpdir(), 'intro-'))
try {
  await build({
    entryPoints: [path.join(root, 'src/lib/playback.ts'), path.join(root, 'src/lib/voice.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    outdir: out,
    // Plain .js in a folder with no package.json would be read as the old kind of module.
    outExtension: { '.js': '.mjs' },
    logLevel: 'silent',
  })
  const playback = await import(pathToFileURL(path.join(out, 'playback.mjs')).href)
  const voice = await import(pathToFileURL(path.join(out, 'voice.mjs')).href)
  const {
    INTRO_LEAD, INTRO_TAIL, MAX_INTRO, buildTimeline, introSeconds, locate, markLife,
  } = playback
  const { buildOwnPlan, chunkAt, sayingChunks } = voice

  const clips = [
    { id: 'a', trimStart: 0, trimEnd: 3, caption: '', label: 'ONE' },
    { id: 'b', trimStart: 0, trimEnd: 2, caption: '', label: 'TWO' },
  ]
  const on = { on: true, background: 'clip', pixels: 46, length: 'voice', seconds: 3 }
  const style = { voice: { on: true, volume: 1, duck: 0.55 } }

  // The lines are files brought in, so their lengths are known here rather than spoken for.
  const line = (name, seconds) => ({ sound: `own-${name}`, seconds, name })
  const own = {
    hook: line('11111111-1111-1111-1111-111111111111', 2),
    outro: null,
    clips: { a: line('22222222-2222-2222-2222-222222222222', 1) },
  }
  const rankOf = (i) => i + 1

  console.log('\nhow long the cold open runs')
  {
    check('off, it is not there at all', introSeconds({ ...on, on: false }, 2) === 0)
    check(
      'as long as the voice takes, plus a beat either side',
      near(introSeconds(on, 2.4), INTRO_LEAD + 2.4 + INTRO_TAIL),
      `${introSeconds(on, 2.4).toFixed(2)}s for a 2.40s line`,
    )
    check(
      'nothing spoken yet falls back to the set length',
      introSeconds(on, 0) === 3,
      `${introSeconds(on, 0)}s`,
    )
    check(
      'a set length ignores the voice entirely',
      introSeconds({ ...on, length: 'set', seconds: 4 }, 9) === 4,
    )
    check(
      'and nothing can run away with the video',
      introSeconds(on, 600) === MAX_INTRO,
      `${introSeconds(on, 600)}s`,
    )
  }

  console.log('\nwhere it puts everything else')
  {
    const head = introSeconds(on, 2)
    const timeline = buildTimeline(clips, { kind: 'none', seconds: 0 }, { mode: 'off' }, head)
    check('the intro is on the timeline', near(timeline.intro, head), `${head.toFixed(2)}s`)
    check('the first clip starts after it', near(timeline.starts[0], head))
    check('and so does everything behind it', near(timeline.starts[1], head + 3))
    check('the whole thing is that much longer', near(timeline.total, head + 5))

    const plain = buildTimeline(clips, { kind: 'none', seconds: 0 }, { mode: 'off' })
    check('no intro asked for, nothing changes', plain.intro === 0 && plain.starts[0] === 0)
    const empty = buildTimeline([], { kind: 'none', seconds: 0 }, { mode: 'off' }, head)
    check('and no clips means no intro to put in front of them', empty.intro === 0)

    check('before it, we are in the intro', locate(timeline, head / 2).inIntro === true)
    const after = locate(timeline, head + 0.1)
    check('after it, we are on clip one', !after.inIntro && after.index === 0 && near(after.into, 0.1))
    check(
      'and the mark cannot outlast the intro it lives in',
      markLife({ show: true, seconds: 9 }, head, 30) === head,
      `${head.toFixed(2)}s`,
    )
  }

  console.log('\nwhat gets said, and when')
  {
    const head = introSeconds(on, 2)
    const timeline = buildTimeline(clips, { kind: 'none', seconds: 0 }, { mode: 'off' }, head)
    const { lines } = buildOwnPlan({ clips, timeline, style, own, rankOf })
    const hook = lines.find((l) => l.part === 'hook')
    check('the hook is spoken in the intro, a beat in', near(hook.at, INTRO_LEAD), `${hook.at}s`)
    check(
      'and the first clip gets its number back',
      lines.some((l) => l.part === 'clip' && l.index === 0),
      lines.filter((l) => l.part === 'clip').map((l) => l.text).join(' / '),
    )

    const plain = buildTimeline(clips, { kind: 'none', seconds: 0 }, { mode: 'off' })
    const { lines: before } = buildOwnPlan({ clips, timeline: plain, style, own, rankOf })
    check('with no intro the hook is still at the very top', before.find((l) => l.part === 'hook').at === 0)
    check(
      'and it still owns the first clip',
      !before.some((l) => l.part === 'clip' && l.index === 0),
    )
  }

  console.log('\nthe hook, written up as it is said')
  {
    const text = 'Number one is not what you think it is'
    const chunks = sayingChunks(text, 3, 3)
    check('it is cut into lumps of the size asked for', chunks.length === 3, `${chunks.length} lumps`)
    check(
      'the words all survive, in order',
      chunks.map((c) => c.text).join(' ') === text,
      chunks.map((c) => c.text).join(' | '),
    )
    check('the first lump is on screen from the first word', chunks[0].from === 0)
    check('the last one runs to the very end of the line', near(chunks[chunks.length - 1].to, 3))
    const gaps = chunks.slice(1).every((c, i) => near(c.from, chunks[i].to))
    check('and there is never a moment with nothing on screen', gaps)
    const longer = chunks.find((c) => c.text === 'Number one is')
    check(
      'a lump of longer words is on screen for longer',
      longer.to - longer.from > (chunks[1].to - chunks[1].from) * 0.9,
    )

    check('one word at a time is one lump per word', sayingChunks(text, 3, 1).length === 9)
    check('nothing written, nothing shown', sayingChunks('', 3, 3).length === 0)
    check('nothing spoken yet, nothing shown', sayingChunks(text, 0, 3).length === 0)

    check('the right lump is found for a moment', chunkAt(chunks, 0.01)?.text === chunks[0].text)
    check('and none at all once the line is over', chunkAt(chunks, 3.5) === null)
  }
} finally {
  rmSync(out, { recursive: true, force: true })
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
