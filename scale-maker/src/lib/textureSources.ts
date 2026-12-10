/**
 * Where every picture in assets/textures came from (2026-11-24, the user: "my credit line is wrong and has gone out on
 * dozens of videos ... a wrong CC BY attribution is a licence problem, not a typo"). Built from assets/textures/ATTRIBUTION.txt,
 * the scripts that make or borrow pictures (moon-textures, borrowed-textures, verse-textures, ball-textures, generic-ring,
 * orbit-line) and the dated notes kept when a picture was made by hand. A source nobody wrote down is 'unknown' - never guessed.
 * scripts/credit.mjs builds a video's credit line from this. Add every NEW texture here the day it is made or fetched.
 */
export type SourceKind = 'sss' | 'nasa' | 'other' | 'made' | 'unknown'
export type TextureSource = {
  kind: SourceKind
  /** Who to credit (empty for 'made'). */
  by: string
  /** Licence as far as it is recorded. */
  licence: string
  /** What was done to it - a CC BY credit must say a picture was changed. */
  changed?: string
}

const SSS: TextureSource = { kind: 'sss', by: 'Solar System Scope (solarsystemscope.com)', licence: 'CC BY 4.0' }
const sssChanged = (how: string): TextureSource => ({ ...SSS, changed: how })
const made = (what: string): TextureSource => ({ kind: 'made', by: '', licence: 'made by this app - no credit needed', changed: what })
const pd = (by: string, changed?: string): TextureSource => ({ kind: 'nasa', by, licence: 'public domain', ...(changed ? { changed } : {}) })

export const TEXTURE_SOURCES: Record<string, TextureSource> = {
  // Solar System Scope's set (Wikimedia Commons, Category:Solar_System_Scope), under both names the app accepts.
  'mercury.jpg': SSS, '2k_mercury.jpg': SSS,
  'venus.jpg': SSS, '2k_venus_atmosphere.jpg': SSS,
  'venus-surface.jpg': SSS, '2k_venus_surface.jpg': SSS,
  'earth.jpg': SSS, '2k_earth_daymap.jpg': SSS, 'earth-8k.jpg': SSS, 'earth-clouds.jpg': SSS, 'earth-night.jpg': SSS,
  'mars.jpg': SSS, '2k_mars.jpg': SSS,
  'jupiter.jpg': SSS, '2k_jupiter.jpg': SSS,
  'saturn.jpg': SSS, '2k_saturn.jpg': SSS, 'saturn-ring.png': SSS, '2k_saturn_ring_alpha.png': SSS,
  'uranus.jpg': SSS, '2k_uranus.jpg': SSS,
  'neptune.jpg': SSS, '2k_neptune.jpg': SSS,
  'sun.jpg': SSS, '2k_sun.jpg': SSS, 'star.jpg': SSS, // star.jpg is byte-for-byte sun.jpg
  'moon.jpg': SSS, '2k_moon.jpg': SSS,
  'stars.jpg': SSS, '2k_stars.jpg': SSS, 'milkyway.jpg': SSS,
  // Solar System Scope pictures CHANGED by this app (CC BY: say so).
  'uranus-bands.jpg': sssChanged("Saturn's map recoloured as Uranus (borrowed-textures.mjs)"),
  'neptune-purple.jpg': sssChanged("Neptune's map hue-shifted purple (2026-10-12, ffmpeg hue)"),
  'j1407b.jpg': sssChanged("Jupiter's map hue-shifted (2026-10-13, notes only - not in a script)"),
  'j1407b-rust.jpg': sssChanged("Jupiter's map greyed and rust-tinted (2026-10-25, notes only - not in a script)"),

  // Spacecraft maps, public domain (moon-textures.mjs), some filled where never photographed.
  'pluto.jpg': pd('NASA / JHUAPL / SwRI (New Horizons)'),
  'triton.jpg': pd('NASA / JPL / LPI, Paul Schenk (Voyager 2)'),
  'europa.jpg': pd('USGS / NASA (Voyager, Galileo)'),
  'io.jpg': pd('NASA / JPL / USGS (Galileo)'),
  'io-clean.jpg': pd('NASA / JPL / USGS (Galileo)'),
  'callisto.jpg': pd('USGS Astrogeology (Voyager, Galileo)'),
  'titan.jpg': pd('NASA / JPL-Caltech / Univ. Arizona (Cassini)'),
  'rhea.jpg': pd('NASA / JPL / Space Science Institute, LPI (Cassini)'),
  'mimas.jpg': pd('NASA / JPL-Caltech / Space Science Institute / LPI (Cassini)'),
  'oberon.jpg': pd('NASA / JPL / USGS (Voyager 2)'),
  'titania.jpg': pd('NASA / JPL / USGS (Voyager 2)'),
  'vesta.jpg': pd('NASA / JPL-Caltech / UCLA / MPS / DLR / IDA (Dawn)'),
  'ceres.jpg': pd('NASA / JPL-Caltech / UCLA / MPS / DLR / IDA (Dawn)'),
  'phobos.jpg': pd('NASA / PDS, mosaic by Phil Stooke (Viking)'),
  'bennu.jpg': pd('NASA / Goddard / University of Arizona (OSIRIS-REx)'),
  'enceladus.jpg': pd('NASA / JPL-Caltech / Space Science Institute / LPI (Cassini)', 'brightened'),
  'milkyway-faceon.jpg': pd('NASA / JPL-Caltech / ESO / R. Hurt (illustration)'),
  // Borrowed: a real map put through another body's colours (borrowed-textures.mjs / moon-textures.mjs) - credit the map's owner.
  'chicxulub.jpg': pd('NASA / Goddard / University of Arizona (OSIRIS-REx)', "Bennu's map, borrowed"),
  'haumea.jpg': pd('NASA / JPL / Space Science Institute, LPI (Cassini)', "Rhea's map, recoloured"),
  'tethys.jpg': pd('NASA / JPL / Space Science Institute, LPI (Cassini)', "Rhea's map, recoloured"),
  'ariel.jpg': pd('NASA / JPL / Space Science Institute, LPI (Cassini)', "Rhea's map, recoloured"),
  'chariklo.jpg': pd('USGS Astrogeology (Voyager, Galileo)', "Callisto's map, recoloured"),
  'quaoar.jpg': pd('NASA / JPL / USGS (Voyager 2)', "Oberon's map, recoloured"),
  'charon.jpg': pd('NASA / JPL / USGS (Voyager 2)', "Titania's map, recoloured"),
  'eris.jpg': pd('NASA / JPL / USGS (Voyager 2)', "Titania's map, recoloured"),
  'miranda.jpg': pd('NASA / JPL / LPI, Paul Schenk (Voyager 2)', "Triton's map, recoloured"),

  // Other owners, who ask for credit.
  'ganymede.jpg': { kind: 'other', by: 'Björn Jónsson, from NASA images', licence: 'credit requested' },
  'eros.jpg': { kind: 'other', by: 'Askaniy Anpilogov and Phil Stooke, from NASA NEAR images', licence: 'CC BY-SA 3.0' },
  'ryugu.jpg': { kind: 'other', by: 'Askaniy Anpilogov, from JAXA Hayabusa2 data', licence: 'CC BY-SA 3.0' },
  'apophis.jpg': { kind: 'other', by: 'Askaniy Anpilogov and Phil Stooke, from NASA NEAR images', licence: 'CC BY-SA 3.0', changed: "Eros' map, borrowed" },

  // Made by this app from code (fixed seeds) - no credit.
  'generic-ring.png': made('generic-ring.mjs'), 'orbit-line.png': made('orbit-line.mjs'),
  'lava-world.jpg': made('lava-world.mjs - illustrative molten surface for 55 Cancri e'),
  'basketball.jpg': made('ball-textures.mjs'), 'fast-dish.jpg': made('ball-textures.mjs'),
  // 2026-12-05, EVERYTHING AS ONE BALL: balls of stuff, made by scripts/stuff-textures.mjs.
  'crowd.jpg': made('stuff-textures.mjs'), 'plastic.jpg': made('stuff-textures.mjs'), 'oil.jpg': made('stuff-textures.mjs'),
  'lake-water.jpg': made('stuff-textures.mjs'), 'salt.jpg': made('stuff-textures.mjs'), 'ocean-water.jpg': made('stuff-textures.mjs'),
  'sky-air.jpg': made('stuff-textures.mjs'),
  // 2026-12-08: painted background art skies, scripts/backdrop-art.mjs.
  'nebula-violet.jpg': made('backdrop-art.mjs'), 'nebula-ember.jpg': made('backdrop-art.mjs'),
  'nebula-cobalt.jpg': made('backdrop-art.mjs'),
  'nebula-aurora.jpg': made('backdrop-art.mjs'),
  'nebula-pillars.jpg': made('backdrop-art.mjs'),
  'nebula-crimson.jpg': made('backdrop-art.mjs'),
  'cmb.jpg': made('verse-textures.mjs'), 'cmb-blue.jpg': made('verse-textures.mjs'), 'cmb-dark.jpg': made('verse-textures.mjs'),
  'megaverse.jpg': made('verse-textures.mjs'), 'hyperverse.jpg': made('verse-textures.mjs'), 'omniverse.jpg': made('verse-textures.mjs'),
  'outerverse.jpg': made('verse-textures.mjs'), 'verse-ring-blue.png': made('verse-textures.mjs'), 'verse-ring-orange.png': made('verse-textures.mjs'),

  // Nobody wrote down where it came from.
  'planet-proxima.jpg': { kind: 'unknown', by: '', licence: 'unknown - a plain pink gradient, origin not recorded' },
}

export const sourceOf = (file: string): TextureSource => TEXTURE_SOURCES[file.toLowerCase()] ?? { kind: 'unknown', by: '', licence: 'not in TEXTURE_SOURCES' }

/**
 * Pictures in assets/objects (the `image` shape), keyed by file name. The credit is that of the maps they were built
 * from (2026-11-25: all-seven-planets-in-a-row.png = seven Solar System Scope maps on balls, planet-row.mjs).
 */
export const OBJECT_SOURCES: Record<string, TextureSource> = {
  'all-seven-planets-in-a-row.png': sssChanged('seven planet maps drawn as balls side by side (planet-row.mjs)'),
}
