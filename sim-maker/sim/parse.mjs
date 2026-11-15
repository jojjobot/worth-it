// Reads today.txt. The ONLY place it is read. Never changes a name, number or note - it reports problems with
// their line number and the caller stops.
//
//   BANNER: ...   HOOK: ...   PRESET: ...   SOURCE: ...
//   TESTS:
//   Name | material | mass kg | speed kmh | note:short line (44 characters at most)

export const NOTE_MAX = 44
export const TESTS_MIN = 4
export const TESTS_MAX = 8

/** "1,000" = a thousand (comma before exactly three digits); "1,5" = one and a half (German decimal comma). */
function number(text) {
  let t = text.trim()
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')
  else if (/^\d+,\d+$/.test(t)) t = t.replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  return Number(t)
}

export function parseToday(text, materials) {
  const out = { banner: null, hook: null, preset: null, source: null, tests: [], problems: [] }
  let inTests = false
  text.split(/\r?\n/).forEach((raw, i) => {
    const n = i + 1
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const head = /^(BANNER|HOOK|PRESET|SOURCE|TESTS)\s*:\s*(.*)$/i.exec(line)
    if (head && !line.includes('|')) {
      const key = head[1].toLowerCase()
      if (key === 'tests') { inTests = true; return }
      if (out[key] !== null) out.problems.push(`line ${n}: ${head[1].toUpperCase()} is given twice`)
      out[key] = head[2]
      return
    }
    if (!line.includes('|')) { out.problems.push(`line ${n}: not a header and not a test line: "${line}"`); return }
    if (!inTests) { out.problems.push(`line ${n}: a test line before "TESTS:"`); return }

    let fields = line.split('|').map((f) => f.trim())
    let note = null
    if (fields.length && /^note:/i.test(fields[fields.length - 1])) note = fields.pop().replace(/^note:\s*/i, '')
    if (fields.length !== 4) {
      out.problems.push(`line ${n}: needs Name | material | mass kg | speed kmh (| note:...), found ${fields.length} fields`)
      return
    }
    const [name, matRaw, massRaw, speedRaw] = fields
    const bad = []
    if (!name) bad.push('no name')
    const material = matRaw.toLowerCase()
    if (!materials[material] || material.startsWith('_')) {
      bad.push(`unknown material "${matRaw}" (known: ${Object.keys(materials).filter((k) => !k.startsWith('_')).join(', ')})`)
    }
    const m = /^([\d.,]+)\s*(kg)?$/i.exec(massRaw)
    const mass = m ? number(m[1]) : null
    if (!mass) bad.push(`mass "${massRaw}" is not a number of kg`)
    const s = /^([\d.,]+)\s*(km\/h|kmh)?$/i.exec(speedRaw)
    const speed = s ? number(s[1]) : null
    if (!speed) bad.push(`speed "${speedRaw}" is not a number of km/h`)
    if (note !== null && !note) bad.push('empty note')
    if (note && note.length > NOTE_MAX) bad.push(`note is ${note.length} characters, ${NOTE_MAX} at most`)
    if (bad.length) { out.problems.push(`line ${n}: ${bad.join('; ')}`); return }
    out.tests.push({ line: n, name, material, massKg: mass, speedKmh: speed, note })
  })
  if (!out.banner) out.problems.push('no BANNER: line')
  if (!out.hook) out.problems.push('no HOOK: line')
  if (!inTests) out.problems.push('no TESTS: line')
  const count = out.tests.length + out.problems.filter((p) => /^line \d+: (needs|.*unknown|.*mass|.*speed|.*note|no name)/.test(p)).length
  if (inTests && (count < TESTS_MIN || count > TESTS_MAX)) out.problems.push(`${count} tests - between ${TESTS_MIN} and ${TESTS_MAX} please`)
  return out
}
