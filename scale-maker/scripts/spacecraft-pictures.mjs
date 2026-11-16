// Paints SVG pictures of crewed spacecraft and stations into assets/objects, for the `image` shape
// (sized by the LONGEST side, so each viewBox is in decimetres of the real thing and its longest side
// is the length typed in the list). Drawings are illustrative - the overall proportions follow the
// real craft, the details are simplified. No downloads; run again any time: node scripts/spacecraft-pictures.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'objects')
mkdirSync(out, { recursive: true })

const defs = `<defs>
  <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#c9ced6"/><stop offset="1" stop-color="#6e7682"/></linearGradient>
  <linearGradient id="metalD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8dde4"/><stop offset="0.5" stop-color="#8e96a2"/><stop offset="1" stop-color="#3e444e"/></linearGradient>
  <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset="0.4" stop-color="#e0a83a"/><stop offset="1" stop-color="#7a4a10"/></linearGradient>
  <linearGradient id="white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#e4e6ea"/><stop offset="1" stop-color="#9aa0a8"/></linearGradient>
  <linearGradient id="green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8d0a0"/><stop offset="0.5" stop-color="#6e8a58"/><stop offset="1" stop-color="#34442a"/></linearGradient>
  <radialGradient id="ball" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#e8dccb"/><stop offset="0.5" stop-color="#9a7e60"/><stop offset="1" stop-color="#3a2a1c"/></radialGradient>
  <pattern id="cells" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#1b2f66"/><rect x="0.6" y="0.6" width="6.8" height="6.8" fill="#2c56b8"/><rect x="0.6" y="0.6" width="6.8" height="2" fill="#5a86e0" opacity="0.6"/></pattern>
  <pattern id="cellsGold" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#5a3a10"/><rect x="0.6" y="0.6" width="6.8" height="6.8" fill="#c8902a"/><rect x="0.6" y="0.6" width="6.8" height="2" fill="#f4cc70" opacity="0.6"/></pattern>
</defs>`

/** A solar wing: blue cells in a thin frame. */
const wing = (x, y, w, h, fill = 'url(#cells)') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#dfe6ee" stroke-width="${Math.max(0.6, Math.min(w, h) * 0.03)}"/>`
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 4}" height="${h * 4}">${defs}${body}</svg>\n`

const pictures = {
  // Vostok descent module: the 2.3 m ball, scorched ablator, hatch and window. 23 x 23 dm.
  "vostok-s-descent-module": svg(23, 23, `
    <circle cx="11.5" cy="11.5" r="11.3" fill="url(#ball)"/>
    <circle cx="11.5" cy="11.5" r="11.3" fill="none" stroke="#2a1c10" stroke-width="0.3"/>
    ${[-50, 0, 50].map((a) => `<ellipse cx="11.5" cy="11.5" rx="${(11.3 * Math.cos((a * Math.PI) / 180)).toFixed(2)}" ry="11.3" fill="none" stroke="#c8ccd2" stroke-width="0.28" opacity="0.6"/>`).join('')}
    <ellipse cx="11.5" cy="11.5" rx="11.3" ry="3.2" fill="none" stroke="#c8ccd2" stroke-width="0.28" opacity="0.6"/>
    <circle cx="5.5" cy="6.5" r="1.3" fill="#14202e" stroke="#c8ccd2" stroke-width="0.3"/>
    <circle cx="16.5" cy="16.5" r="2.4" fill="#5a4430" stroke="#c8ccd2" stroke-width="0.35"/>`),

  // Vostok: ball on the double-cone instrument module, gas bottles round the joint. 45.5 x 24.3 dm.
  vostok: svg(45.5, 24.3, `
    <polygon points="20,4 44,7 44,17.3 20,20.3" fill="url(#metalD)"/>
    <polygon points="20,4 30,1 30,23.3 20,20.3" fill="url(#metal)"/>
    <rect x="43" y="9" width="2.4" height="6.3" fill="#3e444e"/>
    ${[3.5, 7, 10.5, 14, 17.5].map((y) => `<circle cx="20" cy="${y + 1.6}" r="1.1" fill="url(#metal)" stroke="#555" stroke-width="0.15"/>`).join('')}
    <circle cx="11.5" cy="12.15" r="11.3" fill="url(#ball)"/>
    <circle cx="8" cy="9.5" r="2" fill="#14202e" stroke="#c8ccd2" stroke-width="0.4"/>
    <line x1="2" y1="4" x2="-0.5" y2="0.5" stroke="#d8dce2" stroke-width="0.35"/><line x1="2" y1="20" x2="-0.5" y2="23.8" stroke="#d8dce2" stroke-width="0.35"/>`),

  // Apollo CSM: conical command module, service module with its radiators and SPS engine bell. 110 x 39 dm.
  "apollo-csm": svg(110, 39, `
    <polygon points="0,17 0,22 34,37 34,2" fill="url(#white)"/>
    <polygon points="0,17 0,22 34,37 34,2" fill="none" stroke="#8a9098" stroke-width="0.4"/>
    <rect x="10" y="12" width="4" height="3" fill="#14202e"/>
    <rect x="34" y="0.5" width="55" height="38" fill="url(#metal)"/>
    ${[40, 52, 64, 76].map((x) => `<rect x="${x}" y="0.5" width="7" height="38" fill="#e4e8ee" opacity="0.55"/>`).join('')}
    ${[45, 70].map((x) => `<g><rect x="${x}" y="-1.5" width="5" height="3" fill="#8e96a2"/><rect x="${x}" y="37.5" width="5" height="3" fill="#8e96a2"/></g>`).join('')}
    <polygon points="89,11 110,4 110,35 89,28" fill="url(#metalD)"/>
    <ellipse cx="110" cy="19.5" rx="1.2" ry="15.5" fill="#2a2e34"/>
    <line x1="60" y1="38.5" x2="60" y2="38.5" stroke="none"/>`),

  // Salyut 1: stepped cylinders, four solar wings (two at each end), Soyuz port at the front. 158 x 100 dm.
  "salyut-1": svg(158, 100, `
    ${wing(6, 2, 16, 40)}${wing(6, 58, 16, 40)}${wing(120, 4, 14, 38)}${wing(120, 58, 14, 38)}
    <rect x="12" y="40" width="4" height="20" fill="#b8bec6"/><rect x="125" y="40" width="4" height="20" fill="#b8bec6"/>
    <rect x="0" y="43" width="12" height="14" rx="2" fill="url(#metal)"/>
    <rect x="12" y="40" width="34" height="20" fill="url(#green)"/>
    <polygon points="46,40 58,34 58,66 46,60" fill="url(#green)"/>
    <rect x="58" y="29" width="66" height="42" fill="url(#green)"/>
    ${[66, 82, 98, 114].map((x) => `<rect x="${x}" y="29" width="1.4" height="42" fill="#2a3420" opacity="0.6"/>`).join('')}
    <rect x="124" y="36" width="34" height="28" fill="url(#metal)"/>
    <ellipse cx="158" cy="50" rx="1.5" ry="10" fill="#2a2e34"/>`),

  // Skylab: workshop with its one surviving wing and the gold sunshade, docking adapter, the Apollo
  // Telescope Mount with its four windmill wings. 251 dm long (no Apollo docked), wings inside that.
  skylab: svg(251, 170, `
    ${wing(30, 8, 22, 72)}${wing(30, 90, 22, 72)}${wing(4, 74, 72, 22)}
    <rect x="98" y="50" width="153" height="70" fill="url(#white)"/>
    <rect x="130" y="50" width="80" height="70" fill="url(#foil)" opacity="0.85"/>
    ${wing(150, 120, 70, 44)}
    <rect x="150" y="118" width="70" height="3" fill="#b8bec6"/>
    <rect x="66" y="70" width="32" height="30" fill="url(#metal)"/>
    <rect x="26" y="68" width="30" height="34" fill="url(#metalD)"/>
    <rect x="0" y="78" width="26" height="14" fill="url(#metal)"/>
    <circle cx="41" cy="85" r="8" fill="url(#foil)" opacity="0.9"/>`),

  // Tiangong: Tianhe core with Wentian and Mengtian on either side - the T. 556 dm across.
  tiangong: svg(556, 300, `
    ${wing(10, 20, 110, 70)}${wing(10, 150, 110, 70)}${wing(436, 20, 110, 70)}${wing(436, 150, 110, 70)}
    ${wing(250, 210, 56, 88)}
    <rect x="60" y="90" width="4" height="60" fill="#b8bec6"/><rect x="492" y="90" width="4" height="60" fill="#b8bec6"/>
    <rect x="0" y="105" width="250" height="40" rx="8" fill="url(#white)"/>
    <rect x="306" y="105" width="250" height="40" rx="8" fill="url(#white)"/>
    <circle cx="278" cy="125" r="28" fill="url(#metal)"/>
    <rect x="258" y="150" width="40" height="60" fill="url(#white)"/>
    <rect x="262" y="20" width="32" height="80" rx="6" fill="url(#white)"/>
    ${[40, 120, 200, 360, 440, 520].map((x) => `<rect x="${x}" y="105" width="3" height="40" fill="#9aa0a8" opacity="0.7"/>`).join('')}`),

  // The ISS: the 109 m truss with its eight big wings, the module stack through the middle, radiators. 1090 x 730 dm.
  "the-iss": svg(1090, 730, `
    ${[30, 150, 820, 940].map((x) => `${wing(x, 40, 120, 300)}${wing(x, 390, 120, 300)}`).join('')}
    <rect x="0" y="346" width="1090" height="38" fill="url(#metal)"/>
    ${[60, 180, 300, 420, 540, 660, 780, 900, 1020].map((x) => `<line x1="${x}" y1="346" x2="${x + 60}" y2="384" stroke="#6e7682" stroke-width="3"/>`).join('')}
    ${[330, 700].map((x) => `<rect x="${x}" y="200" width="60" height="140" fill="#eef0f2" stroke="#9aa0a8" stroke-width="3"/>`).join('')}
    <rect x="505" y="0" width="80" height="730" rx="30" fill="url(#white)"/>
    <rect x="420" y="250" width="250" height="70" rx="30" fill="url(#white)"/>
    <rect x="420" y="430" width="250" height="70" rx="30" fill="url(#white)"/>
    ${wing(380, 560, 110, 60, 'url(#cellsGold)')}${wing(600, 560, 110, 60, 'url(#cellsGold)')}
    <rect x="490" y="580" width="110" height="20" fill="#b8bec6"/>
    ${[100, 200, 520, 640].map((y) => `<rect x="505" y="${y}" width="80" height="5" fill="#9aa0a8"/>`).join('')}`),
}

for (const [name, text] of Object.entries(pictures)) {
  writeFileSync(join(out, `${name}.svg`), text)
  console.log(`wrote assets/objects/${name}.svg`)
}
