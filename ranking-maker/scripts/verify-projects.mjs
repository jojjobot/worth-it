// Proves that saving videos side by side works: one file each, opened and saved on its
// own, renamed, duplicated and deleted - and that the one video from before this screen
// existed is brought across rather than lost.
//
// It works in the real data folder, but only ever touches videos it made itself, and
// deletes them again at the end. Run it with: npm run verify:projects
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { DATA_DIR } from '../server/paths.js'
import {
  listProjects, readProject, writeProject, createProject,
  renameProject, copyProject, deleteProject, bringOldProjectAcross,
} from '../server/projects.js'

let checks = 0
let bad = 0
const made = []

function ok(what, pass, detail = '') {
  checks++
  if (pass) return
  bad++
  console.log(`  FAILED: ${what}${detail ? ` - ${detail}` : ''}`)
}

function tidyUp() {
  for (const id of made) {
    try { deleteProject(id) } catch { /* already gone */ }
  }
}

try {
  console.log('\nSaving videos side by side\n')

  // --- the one video from before -----------------------------------------------
  const legacy = path.join(DATA_DIR, 'project.json')
  const marker = path.join(DATA_DIR, 'projects', '.brought-across.json')
  bringOldProjectAcross()
  ok('the old single project has been looked at exactly once', existsSync(marker))
  if (existsSync(legacy)) {
    ok('the old project file is left where it is', existsSync(legacy))
    const old = JSON.parse(readFileSync(legacy, 'utf8'))
    const note = JSON.parse(readFileSync(marker, 'utf8'))
    if ((old.clips ?? []).length > 0) {
      ok('it came across as a saved video', Boolean(note.broughtAcross))
      const brought = readProject(note.broughtAcross)
      ok('with every clip', brought.clips.length === old.clips.length,
        `${brought.clips.length} of ${old.clips.length}`)
      ok('with the wording', brought.title === (old.title ?? ''))
      ok('and a look of its own', Boolean(brought.style?.title))
    }
  }
  const before = listProjects().length
  bringOldProjectAcross()
  ok('running again brings nothing across twice', listProjects().length === before)

  // --- a new video --------------------------------------------------------------
  const one = createProject({ name: 'Verify - first' })
  made.push(one.id)
  ok('a new video is saved in a file of its own', existsSync(path.join(DATA_DIR, 'projects', `${one.id}.json`)))
  ok('it starts from the look you were last using', Boolean(one.style?.rail))
  ok('and it is in the list', listProjects().some((p) => p.id === one.id))

  // --- a new video started FROM clips (what taking a video apart does) ------------
  const fromApart = createProject({
    name: 'Verify - from a video taken apart',
    clips: [
      { id: 'verify-x', file: 'verify-x.mp4', name: 'piece 1.mp4', duration: 4, width: 1080, height: 1920, hasAudio: true, trimStart: 0, trimEnd: 4, caption: '', label: 'piece 1', rank: 2 },
      { id: 'verify-y', file: 'verify-y.mp4', name: 'piece 2.mp4', duration: 6, width: 1080, height: 1920, hasAudio: true, trimStart: 0, trimEnd: 6, caption: '', label: 'piece 2', rank: 1 },
    ],
  })
  made.push(fromApart.id)
  ok('clips cut out of a video can start a new one', readProject(fromApart.id).clips.length === 2)
  ok('and they keep their numbers', readProject(fromApart.id).clips[1].rank === 1)

  // --- names are never the same -------------------------------------------------
  const two = createProject({ name: 'Verify - first' })
  made.push(two.id)
  ok('a second video with the same name is told apart', two.name !== one.name, two.name)

  // --- what you do in a video is kept -------------------------------------------
  const clips = [
    { id: 'verify-a', file: 'verify-a.mp4', name: 'a.mp4', duration: 9, width: 1080, height: 1920, hasAudio: true, trimStart: 1, trimEnd: 5, caption: 'first', label: 'FIRST', rank: 2 },
    { id: 'verify-b', file: 'verify-b.mp4', name: 'b.mp4', duration: 9, width: 1080, height: 1920, hasAudio: false, trimStart: 0, trimEnd: 3, caption: 'second', label: 'SECOND', rank: 1 },
  ]
  const card = writeProject(one.id, {
    clips,
    title: 'TOP 5 THINGS',
    titleColors: { 1: '#ffd400' },
    rankMode: 'clip',
    style: { ...one.style, rail: { ...one.style.rail, side: 'right' } },
  })
  ok('the list says how many clips it has', card.clipCount === 2, String(card.clipCount))
  ok('and how long they run', Math.abs(card.seconds - 7) < 0.001, String(card.seconds))
  ok('the first clip stands in for it on the list', card.cover === 'verify-a')

  const back = readProject(one.id)
  ok('the clips come back', back.clips.length === 2)
  ok('the trim comes back', back.clips[0].trimEnd === 5)
  ok('the wording comes back', back.title === 'TOP 5 THINGS')
  ok('the numbers stuck to clips come back', back.rankMode === 'clip')
  ok('the LOOK comes back with the video', back.style.rail.side === 'right')

  // --- the pasted ranking ---------------------------------------------------------
  // The cards are the words and the numbers; the clips are the picture. Both have to come
  // back, or reopening a video would lose the list it was built from.
  const entries = [
    { id: 'card-b', rank: 2, order: 1, title: 'SECOND', fact: 'the second fact', clipId: 'verify-b' },
    { id: 'card-a', rank: 1, order: 0, title: 'FIRST', fact: 'the first fact', clipId: null },
  ]
  const paste = ['#2 - SECOND', 'the second fact'].join('\n')
  writeProject(one.id, { entries, pasteText: paste, sortByRank: false })
  const pasted = readProject(one.id)
  ok('the cards come back', pasted.entries.length === 2)
  ok('with their numbers and words',
    pasted.entries[0].rank === 2 && pasted.entries[0].title === 'SECOND')
  ok('with the clip each one was given', pasted.entries[0].clipId === 'verify-b')
  ok('and with a card still waiting for one', pasted.entries[1].clipId === null)
  ok('the paste itself comes back too', pasted.pasteText.startsWith('#2 - SECOND'))
  ok('and which way round the cards go', pasted.sortByRank === false)

  const junk = writeProject(one.id, { entries: [{ title: 'no number at all' }, ...entries] })
  ok('a card with no number is dropped rather than trusted',
    readProject(one.id).entries.length === 2, String(readProject(one.id).entries.length))
  ok('and the list still counts the clips', junk.clipCount === 2)

  writeProject(one.id, { entries, pasteText: '#2 - SECOND', sortByRank: true })

  // --- the clip brought in for the opening ----------------------------------------
  // It lives OUTSIDE the clip list, so it must come back without ever being counted as one
  // of them - a top five with an opening clip is five clips and an opening, not six.
  writeProject(one.id, {
    clips,
    introClip: {
      id: 'verify-open', file: 'verify-open.mp4', name: 'the opener.mp4', duration: 8,
      width: 1080, height: 1920, hasAudio: true, trimStart: 1, trimEnd: 4,
    },
  })
  const opened = readProject(one.id)
  ok('the opening clip comes back', opened.introClip?.file === 'verify-open.mp4')
  ok('with its trim', opened.introClip?.trimStart === 1 && opened.introClip?.trimEnd === 4)
  ok('and it is in no countdown', opened.clips.length === 2)
  ok('the list still counts two clips', writeProject(one.id, { clips }).clipCount === 2)
  ok('it carries no number and no words',
    opened.introClip?.rank === null && opened.introClip?.label === '')


  writeProject(one.id, { introClip: { name: 'no file at all' } })
  ok('an opening clip with no file is dropped rather than trusted',
    readProject(one.id).introClip === null)

  writeProject(one.id, {
    introClip: {
      id: 'verify-open', file: '../../somewhere/else.mp4', name: 'sneaky.mp4', duration: 8,
      trimStart: 0, trimEnd: 2,
    },
  })
  ok('and one pointing outside the media folder is brought back inside',
    readProject(one.id).introClip?.file === 'else.mp4')

  writeProject(one.id, {
    introClip: {
      id: 'verify-open', file: 'verify-open.mp4', name: 'the opener.mp4', duration: 8,
      width: 1080, height: 1920, hasAudio: true, trimStart: 1, trimEnd: 4,
    },
  })

  // --- the meme stingers ------------------------------------------------------------
  // They name a SOUND and a CLIP. The sound is checked against the list this app really
  // keeps, because it reaches ffmpeg; the clip is not, because a hit whose clip has gone is
  // the page's business and is quietly left out of the video.
  writeProject(one.id, {
    clips,
    memes: [
      { id: 'hit-1', sound: 'vine-boom', clipId: 'verify-b', at: 0.4, volume: 1 },
      { id: 'hit-2', sound: 'not-a-sound-at-all', clipId: 'verify-a', at: 1, volume: 1 },
      { id: 'hit-3', sound: 'bruh', clipId: 'verify-a', at: 2, volume: 9 },
    ],
  })
  const banged = readProject(one.id)
  ok('the stingers come back', banged.memes.length === 2, `${banged.memes.length} of 3`)
  ok('a sound this app does not have is dropped rather than trusted',
    !banged.memes.some((hit) => hit.sound === 'not-a-sound-at-all'))
  ok('each one keeps its clip and its moment',
    banged.memes[0].clipId === 'verify-b' && banged.memes[0].at === 0.4)
  ok('and none of them can be louder than twice', banged.memes[1].volume === 2)
  ok('they are not counted as clips', readProject(one.id).clips.length === 2)

  // The other video must not have moved an inch.
  const other = readProject(two.id)
  ok('the other video is untouched', other.clips.length === 0 && other.style.rail.side === 'left')

  // --- renaming -----------------------------------------------------------------
  const renamed = renameProject(one.id, 'Verify - renamed')
  ok('renaming works', renamed.name === 'Verify - renamed')
  ok('renaming keeps the clips', readProject(one.id).clips.length === 2)
  const again = renameProject(one.id, 'Verify - renamed')
  ok('renaming to the name it already has is not a clash', again.name === 'Verify - renamed', again.name)
  // An autosave arriving after a rename must not put the old name back.
  writeProject(one.id, { clips, title: 'TOP 5 THINGS' })
  ok('a save cannot undo a rename', readProject(one.id).name === 'Verify - renamed')

  // --- duplicating ---------------------------------------------------------------
  const copy = copyProject(one.id)
  made.push(copy.id)
  ok('a duplicate has the same clips', readProject(copy.id).clips.length === 2)
  ok('a duplicate has its own name', copy.name !== renamed.name, copy.name)
  ok('a duplicate has its own look to change', readProject(copy.id).style.rail.side === 'right')
  ok('a duplicate keeps the ranking it was made from', readProject(copy.id).entries.length === 2)
  ok('a duplicate keeps the opening clip too',
    readProject(copy.id).introClip?.file === 'verify-open.mp4')
  ok('a duplicate keeps the stingers too', readProject(copy.id).memes.length === 2)
  ok('...pointing at the clips it shares', readProject(copy.id).entries[0].clipId === 'verify-b')

  // --- deleting -------------------------------------------------------------------
  const left = deleteProject(copy.id)
  made.splice(made.indexOf(copy.id), 1)
  ok('deleting takes it off the list', !left.some((p) => p.id === copy.id))
  ok('and leaves the one it was copied from', left.some((p) => p.id === one.id))
  ok('whose clips are still there', readProject(one.id).clips.length === 2)

  // --- a video that is not there ---------------------------------------------------
  let refused = false
  try { readProject('nothing-like-this') } catch (err) { refused = err.message === 'NO_PROJECT' }
  ok('asking for a video that is gone says so plainly', refused)

  let guarded = false
  try { readProject('../../style') } catch (err) { guarded = err.message === 'NO_PROJECT' }
  ok('a made-up path cannot reach outside the folder', guarded)
} finally {
  tidyUp()
}

console.log(`\n${checks - bad} of ${checks} checks passed.`)
if (bad) {
  console.log('Something is wrong with saving videos.\n')
  process.exit(1)
}
console.log('Videos save, open, rename, duplicate and delete on their own.\n')
