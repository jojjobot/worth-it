import { useMemo, useState } from 'react'
import { parseRankings } from '../lib/rankparse'
import { useProject } from '../state/ProjectContext'

/**
 * The paste box. One block of text in, a card per entry out.
 *
 * Writing a ranking a line at a time, in boxes, is the slowest part of making one of these
 * videos - and the list has usually been written somewhere else already. So the whole list
 * arrives in one go and the app takes it apart. The only thing left to do by hand is put
 * the right clip on the right card.
 *
 * Nothing is read here: `parseRankings` decides what the words are, this only shows what
 * it said. A paste it cannot read is NEVER half-applied - the line it choked on is named,
 * in plain English, and the cards stay as they were.
 */
export function RankPaste() {
  const {
    pasteText, setPasteText, pasteRankings, sortByRank, setSortByRank,
    entries, clips, clearEntries, buildEntriesFromClips,
  } = useProject()
  const [done, setDone] = useState<string | null>(null)

  // What the box says right now, read as you type. Cheap, and it means the problems are
  // on screen before the button is ever pressed.
  const read = useMemo(() => parseRankings(pasteText, { sortByRank }), [pasteText, sortByRank])
  const ready = read.entries.length > 0 && read.problems.length === 0
  const onCards = entries.filter((e) => e.clipId).length

  function use() {
    const result = pasteRankings(pasteText)
    if (!result.problems.length) {
      setDone(`${result.entries.length} ${result.entries.length === 1 ? 'entry' : 'entries'} read. Drop the right clip on each card below.`)
    }
  }

  return (
    <>
      <div className="panel">
        <h2>Paste your rankings</h2>
        <p className="hint">
          Paste the whole list in at once - a number and a title on one line, the fact
          underneath, and a blank line between entries. The app makes a card for each one.
        </p>

        <textarea
          className="text-input paste-box"
          rows={12}
          value={pasteText}
          spellCheck={false}
          placeholder={PLACEHOLDER}
          onChange={(e) => { setPasteText(e.target.value); setDone(null) }}
        />

        <div className="field" style={{ marginTop: 14 }}>
          <label>
            Which way round are the cards?
            <span className="sub"> A countdown finishes on #1, which is why it is the usual one.</span>
          </label>
          <div className="toggle">
            <button className="btn" aria-pressed={sortByRank} onClick={() => setSortByRank(true)}>
              Highest number first
            </button>
            <button className="btn" aria-pressed={!sortByRank} onClick={() => setSortByRank(false)}>
              The order I pasted them
            </button>
          </div>
        </div>

        {read.problems.length > 0 && (
          <div className="paste-problems">
            <strong>This cannot be read yet:</strong>
            <ul>
              {read.problems.map((p, i) => (
                <li key={i}>
                  {p.line > 0 && <span className="paste-line">Line {p.line}</span>}
                  {p.message}
                </li>
              ))}
            </ul>
            <p className="hint" style={{ margin: 0 }}>
              Nothing has been changed. Fix the lines above and the cards will be made from
              the whole list at once.
            </p>
          </div>
        )}

        {read.warnings.length > 0 && read.problems.length === 0 && (
          <div className="paste-warnings">
            <ul>
              {read.warnings.map((w, i) => <li key={i}>{w.message}</li>)}
            </ul>
          </div>
        )}

        <div className="transport" style={{ flexWrap: 'wrap' }}>
          <button className="btn primary" disabled={!ready} onClick={use}>
            {entries.length ? 'Use this list' : 'Make the cards'}
          </button>
          {entries.length > 0 && (
            <button className="btn ghost" onClick={() => { clearEntries(); setDone(null) }}>
              Throw the cards away
            </button>
          )}
          {!entries.length && clips.length > 0 && (
            <button className="btn" onClick={buildEntriesFromClips}>
              Make cards from the clips I already have
            </button>
          )}
          {done && <span className="paste-done">{done}</span>}
        </div>

        {ready && entries.length > 0 && onCards > 0 && (
          <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
            Using this list again replaces the words. A clip already sitting on a number
            stays on that number - {onCards === 1 ? 'one clip is' : `${onCards} clips are`} on
            a card now.
          </p>
        )}
      </div>
    </>
  )
}

const PLACEHOLDER = `#5 - SUPERVOLCANO
Yellowstone erupts and the sun disappears for years.

#4 - GAMMA RAY BURST
One second of radiation. The ozone layer is gone.

#3 - SOLAR FLARE
Every grid on Earth fried. No power for months.`
