// Saves your settings to small files on this computer, so nothing is lost when you close
// the browser. The VIDEOS themselves live one file each in data/projects (projects.js);
// style.json here is the look a brand new video starts from - the last one you used.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import path from 'node:path'
import { DATA_DIR, ensureFolders } from './paths.js'

const STYLE_FILE = path.join(DATA_DIR, 'style.json')

export const DEFAULT_STYLE = {
  title: {
    fontSize: 88,
    color: '#ffffff',
    highlightColor: '#ffd400',
    outlineColor: '#000000',
    outlineWidth: 10,
    y: 0.13,          // 0 = very top of the video, 1 = very bottom
    allCaps: true,
  },
  // Whether the title sizes itself as you type. On: a longer title is made smaller and
  // the black band taller, instead of the writing running over the clip and the whole
  // video having to be re-sized by hand. It only ever shrinks - a short title comes out
  // at exactly the size set above.
  titleFit: {
    on: true,
    maxLines: 2,       // how many lines it may wrap onto before it starts shrinking
  },
  // The cold open in front of the video: the picture scrambled, the title sharp on top of
  // it, and the voice reading the hook. Then the video starts for real from frame one - so
  // with the clip behind it, the opening is seen twice. Off unless it is asked for.
  intro: {
    on: false,
    background: 'clip',   // 'clip' plays the opening, 'freeze' holds frame one, 'black' shows nothing
    pixels: 46,           // how big one block of the mosaic is on the 1080-wide frame
    length: 'voice',      // 'voice' runs as long as the hook takes; 'set' uses the seconds below
    seconds: 3,
    // The hook, written up on screen as it is spoken.
    subs: {
      show: true,
      words: 3,           // how many words appear at a time
      fontSize: 64,
      color: '#ffffff',
      highlightColor: '#ffd400',
      outlineColor: '#000000',
      outlineWidth: 10,
      y: 0.62,
      allCaps: true,
    },
  },
  // The black block behind the title.
  titleBox: {
    show: true,
    color: '#000000',
    opacity: 1,
    width: 0.96,       // share of the video's width
    height: 0.15,      // share of the video's height
    radius: 0,
  },
  // The curiosity line just under the title - "last one is insane".
  subtitle: {
    fontSize: 52,
    color: '#ffffff',
    highlightColor: '#ffd400',
    outlineColor: '#000000',
    outlineWidth: 8,
    y: 0.235,
    allCaps: false,
    show: false,
  },
  // The small line along the bottom - "don't try this at home".
  strap: {
    fontSize: 40,
    color: '#ffffff',
    highlightColor: '#ffd400',
    outlineColor: '#000000',
    outlineWidth: 6,
    y: 0.945,
    allCaps: true,
    show: false,
  },
  caption: {
    fontSize: 62,
    color: '#ffffff',
    highlightColor: '#4ce1b6',
    outlineColor: '#000000',
    outlineWidth: 8,
    y: 0.80,
    allCaps: true,
    show: true,
  },
  badge: {
    fontSize: 150,
    color: '#ffffff',
    highlightColor: '#ffd400',
    outlineColor: '#000000',
    outlineWidth: 12,
    y: 0.31,          // sits just under the title, clear of it
    show: true,
  },
  // The 1-2-3-4-5 list down the side of the video.
  rail: {
    show: true,
    side: 'left',
    order: 'countup',       // 1 at the top, counting down the list as clips play
    // The list looks after itself: it takes the biggest size that fits in the room the
    // title and the writing along the bottom leave, and sits in the middle of it. Off
    // goes back to fontSize / y / spacing below, exactly as they were left.
    autoFit: true,
    maxFontSize: 96,        // the biggest the numbers may get while fitting
    nameScale: 0.6,         // names, as a share of the number size
    widthShare: 0.68,       // how much of the width the list may take, names included
    fontSize: 64,
    color: '#8d97a6',       // a number whose clip has not played yet
    activeColor: '#ffd400', // the one playing now
    nameColor: '#ffffff',
    outlineColor: '#000000',
    outlineWidth: 6,
    panelColor: '#000000',
    panelOpacity: 0.55,
    y: 0.5,
    spacing: 1.45,
    keepRevealed: true,
  },
  // The slow push into each clip. Off by default - it is a taste, not a default.
  motion: {
    mode: 'alternate',   // 'none', 'in', 'out', or 'alternate' to swap in/out clip by clip
    amount: 0,           // 0 turns it off entirely and costs nothing to render
  },
  // The ring or arrow over the first second, to stop the scroll. Off until asked for.
  opener: {
    show: false,
    kind: 'circle',      // 'circle' (a ring round it) or 'arrow' (pointing at it)
    x: 0.5,              // 0 = left edge of the video, 1 = right edge
    y: 0.55,
    size: 0.42,          // share of the video's width
    color: '#ffd400',
    thickness: 24,
    seconds: 1.2,        // from the very start of the video
    from: 'below',       // which side the arrow comes in from
    pop: true,           // does it SPRING in, or is it simply there from frame one
    sound: 'swoosh-up',  // 'none', 'swoosh-up', 'pop-in' or 'sparkle'
    soundVolume: 0.6,
  },
  // The spoken lines. Off until asked for - a video that starts talking on its own would
  // be a nasty surprise, and the words have to be written before there is anything to say.
  voice: {
    on: false,
    preset: 'jessie',    // 'jessie', 'narrator', 'deep', 'hype' or 'british'
    speed: 1,            // on TOP of the speed the chosen voice already has
    volume: 1,
    duck: 0.55,          // how far the music and clips drop while a line is being spoken
    sayNumbers: true,    // "Number five" as each clip lands
    readCaptions: false, // read each clip's description out as well
  },
  // The little break between one clip and the next.
  gap: {
    kind: 'none',        // 'none', 'black', 'freeze', 'fade', 'zoomin' or 'zoomout'
    seconds: 0.25,
  },
  // What happens after the last clip.
  ending: {
    mode: 'off',         // 'off', 'hold' (freeze the last moment) or 'loop' (replay the opening)
    seconds: 0.6,
  },
  sound: {
    musicVolume: 0.25,   // the background track sits UNDER the clips
    clipVolume: 1,
    fadeOut: 1.2,        // seconds of music fade at the very end
    sfx: 'none',         // 'none', 'whoosh', 'ding', 'pop' or 'thud'
    sfxVolume: 0.5,
  },
}

export function readJson(file, fallback) {
  try {
    if (!existsSync(file)) return fallback
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback // a damaged settings file should never stop the app
  }
}

// Write to a temporary name first so a crash mid-save cannot corrupt the file.
export function writeJson(file, value) {
  ensureFolders()
  const tmp = file + '.writing'
  writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8')
  renameSync(tmp, file)
}

// Merge section by section, so settings saved before a new option existed still
// come back with that option at its default instead of undefined.
export function withDefaults(saved) {
  const merged = { ...DEFAULT_STYLE, ...saved }
  for (const [key, fallback] of Object.entries(DEFAULT_STYLE)) {
    if (fallback && typeof fallback === 'object') {
      merged[key] = { ...fallback, ...(saved?.[key] ?? {}) }
    }
  }
  return merged
}

export const loadStyle = () => withDefaults(readJson(STYLE_FILE, {}))
export const saveStyle = (style) => writeJson(STYLE_FILE, style)

// (The one-project-at-a-time file, data/project.json, belongs to projects.js now: it is
// READ once to bring that video across, then left alone forever.)

// --- saved looks --------------------------------------------------------------
// A template is a whole look under a name, so the next video can start from it. It holds
// the settings and the wording, never the clips - those belong to one video only.

const TEMPLATE_FILE = path.join(DATA_DIR, 'templates.json')

export function loadTemplates() {
  const list = readJson(TEMPLATE_FILE, [])
  if (!Array.isArray(list)) return []
  // An old saved look is missing whatever was added since, so fill it in the same way
  // the live settings are filled in - otherwise applying it would blank those out.
  return list.map((t) => ({ ...t, style: withDefaults(t?.style) }))
}

export function saveTemplate(entry) {
  const list = loadTemplates()
  const name = String(entry?.name || '').trim().slice(0, 60)
  if (!name) throw new Error('NO_TEMPLATE_NAME')
  if (list.length >= 40 && !list.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('TOO_MANY_TEMPLATES')
  }

  const saved = {
    id: String(entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    name,
    savedAt: new Date().toISOString(),
    style: withDefaults(entry.style),
    title: String(entry.title ?? ''),
    titleColors: entry.titleColors && typeof entry.titleColors === 'object' ? entry.titleColors : {},
    subtitle: String(entry.subtitle ?? ''),
    strapline: String(entry.strapline ?? ''),
    voiceHook: String(entry.voiceHook ?? ''),
    voiceOutro: String(entry.voiceOutro ?? ''),
  }

  // Saving under a name that already exists replaces it, rather than quietly making a
  // second look with the same name that nobody could tell apart.
  const without = list.filter((t) => t.name.toLowerCase() !== name.toLowerCase())
  const next = [saved, ...without]
  writeJson(TEMPLATE_FILE, next)
  return saved
}

export function deleteTemplate(id) {
  const next = loadTemplates().filter((t) => t.id !== String(id))
  writeJson(TEMPLATE_FILE, next)
  return next
}
