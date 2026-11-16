// Paints SVG pictures of crewed spacecraft and stations into assets/objects, for the `image` shape
// (sized by the LONGEST side, so each viewBox is in decimetres of the real thing and its longest side
// is the length typed in the list). Drawings are illustrative - the overall proportions follow the
// real craft, the details are simplified. Lit from the upper left like every other object in the app.
// No filters (an SVG filter is worked out at the drawn size, and the ISS can be screens wide) - all
// shading is gradients and patterns. No downloads; run again any time: node scripts/spacecraft-pictures.mjs
import { writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'objects')
mkdirSync(out, { recursive: true })

/** A cylinder's shading across it: highlight near the lit edge, dark rim on the far one. */
const shade = (id, light, mid, dark, vertical) => `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 1 : 0}" y2="${vertical ? 0 : 1}">
  <stop offset="0" stop-color="${mid}"/><stop offset="0.18" stop-color="${light}"/><stop offset="0.32" stop-color="${light}"/>
  <stop offset="0.7" stop-color="${mid}"/><stop offset="0.92" stop-color="${dark}"/><stop offset="1" stop-color="${mid}"/></linearGradient>`

const defs = `<defs>
  ${shade('w', '#ffffff', '#d6dae0', '#6e7480')}${shade('wv', '#ffffff', '#d6dae0', '#6e7480', true)}
  ${shade('m', '#f4f6f8', '#a8b0bc', '#4a5260')}${shade('mv', '#f4f6f8', '#a8b0bc', '#4a5260', true)}
  ${shade('g', '#d4e8b8', '#7c9a5e', '#2e3e22')}
  ${shade('au', '#fff4c0', '#d89a30', '#6a3e0c')}${shade('auv', '#fff4c0', '#d89a30', '#6a3e0c', true)}
  <pattern id="crinkle" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M0 2 L2 0.6 L3.4 2.6 L6 1.2 M0 4.4 L1.6 3.2 L4 4.6 L6 3.6" stroke="#fff6d0" stroke-width="0.35" fill="none" opacity="0.55"/><path d="M1 1 L3 3.6 L5 2" stroke="#5a3408" stroke-width="0.3" fill="none" opacity="0.45"/></pattern>
  <pattern id="cells" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#0e1c44"/><rect x="0.4" y="0.4" width="5.2" height="5.2" fill="#22489e"/><rect x="0.4" y="0.4" width="5.2" height="1.4" fill="#4a78d0" opacity="0.55"/><line x1="3" y1="0.4" x2="3" y2="5.6" stroke="#9fb8e8" stroke-width="0.12" opacity="0.6"/></pattern>
  <pattern id="cellsAu" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#4a2c08"/><rect x="0.4" y="0.4" width="5.2" height="5.2" fill="#b47a22"/><rect x="0.4" y="0.4" width="5.2" height="1.4" fill="#f0c060" opacity="0.55"/></pattern>
  <pattern id="rad" width="10" height="4" patternUnits="userSpaceOnUse"><rect width="10" height="4" fill="#f2f3f5"/><line x1="0" y1="3.6" x2="10" y2="3.6" stroke="#a0a6ae" stroke-width="0.5"/></pattern>
  <pattern id="truss" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#5a616c"/><path d="M0 0 L12 12 M12 0 L0 12" stroke="#c9ced6" stroke-width="1.2"/><rect width="12" height="12" fill="none" stroke="#e4e8ee" stroke-width="1.4"/></pattern>
  <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.38"/><stop offset="0.35" stop-color="#ffffff" stop-opacity="0.04"/><stop offset="0.7" stop-color="#000000" stop-opacity="0.05"/><stop offset="1" stop-color="#000000" stop-opacity="0.35"/></linearGradient>
  <radialGradient id="ball" cx="0.34" cy="0.3" r="0.85"><stop offset="0" stop-color="#f0e2cc"/><stop offset="0.35" stop-color="#b48e66"/><stop offset="0.75" stop-color="#6a4a2e"/><stop offset="1" stop-color="#24160c"/></radialGradient>
  <radialGradient id="dish" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#cfd4da"/><stop offset="1" stop-color="#6e7480"/></radialGradient>
  <radialGradient id="port" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#9fd0ff"/><stop offset="0.5" stop-color="#1c3050"/><stop offset="1" stop-color="#060a12"/></radialGradient>
</defs>`

/** A solar wing: cells, a sheen across it, a frame and the mast down the middle. */
const wing = (x, y, w, h, gold = false) => {
  const f = Math.max(0.5, Math.min(w, h) * 0.025)
  const mast = w > h ? `<line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="#e8ecf0" stroke-width="${f * 1.4}"/>` : `<line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="#e8ecf0" stroke-width="${f * 1.4}"/>`
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${gold ? 'cellsAu' : 'cells'})"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sheen)"/>${mast}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#dfe6ee" stroke-width="${f}"/></g>`
}
/** A horizontal cylinder (shaded top to bottom) with optional seams. */
const cyl = (x, y, w, h, fill = 'w', seams = 0) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h * 0.12}" fill="url(#${fill})"/>${Array.from({ length: seams }, (_, k) => `<line x1="${x + ((k + 1) * w) / (seams + 1)}" y1="${y}" x2="${x + ((k + 1) * w) / (seams + 1)}" y2="${y + h}" stroke="#000" stroke-opacity="0.22" stroke-width="${h * 0.025}"/>`).join('')}</g>`
/** A vertical cylinder (shaded left to right). */
const vcyl = (x, y, w, h, fill = 'wv') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.12}" fill="url(#${fill})"/>`
const foil = (x, y, w, h, fill = 'au') => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${fill})"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#crinkle)"/></g>`
const window_ = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#port)" stroke="#c8ccd2" stroke-width="${r * 0.25}"/>`
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${Math.round(w * 4)}" height="${Math.round(h * 4)}">${defs}${body}</svg>\n`

const pictures = {
  // Vostok descent module: the 2.3 m ball - scorched ablator, the steel straps that held it to the
  // instrument module, a porthole, the hatch. 23 x 23 dm.
  'vostok-s-descent-module': svg(23, 23, `
    <circle cx="11.5" cy="11.5" r="11.3" fill="url(#ball)"/>
    ${[[5, 6, 1.1], [16, 7, 0.8], [7, 16, 1.3], [17, 15, 0.9], [11, 3, 0.7], [3, 12, 0.8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#2a1a0c" opacity="0.1"/>`).join('')}
    <path d="M0.4 10.5 Q11.5 14.5 22.6 10.5" fill="none" stroke="#b8bec6" stroke-width="0.32" opacity="0.7"/>
    <path d="M0.4 12.8 Q11.5 16.8 22.6 12.8" fill="none" stroke="#b8bec6" stroke-width="0.32" opacity="0.55"/>
    ${window_(6.2, 7.2, 1.25)}
    <ellipse cx="15.6" cy="16" rx="2.8" ry="2.5" fill="#4a3220" stroke="#b8bec6" stroke-width="0.32"/>
    <ellipse cx="15.2" cy="15.6" rx="1.6" ry="1.3" fill="#6a4a30"/>
    <rect x="10.6" y="0.2" width="1.8" height="1.1" rx="0.3" fill="#9aa0a8"/>
    <circle cx="11.5" cy="11.5" r="11.3" fill="none" stroke="#120a04" stroke-width="0.25"/>`),

  // Vostok: the ball on the double-cone instrument module, the ring of gas bottles at the joint, the
  // whip antennas. 45.5 x 24.3 dm.
  vostok: svg(45.5, 24.3, `
    <polygon points="20,3.5 44,7 44,17.3 20,20.8" fill="url(#m)"/>
    <polygon points="22,3 31,1 31,23.3 22,21.3" fill="url(#w)"/>
    ${[3, 7, 11, 15].map((x) => `<line x1="${24 + x * 1.3}" y1="${4 + x * 0.25}" x2="${24 + x * 1.3}" y2="${20.3 - x * 0.25}" stroke="#000" stroke-opacity="0.2" stroke-width="0.25"/>`).join('')}
    <rect x="43.2" y="9" width="2.2" height="6.3" fill="#2a2e34"/><ellipse cx="45.3" cy="12.15" rx="0.3" ry="3.1" fill="#111"/>
    ${[2.2, 5.4, 8.6, 11.8, 15, 18.2, 21.4].map((y) => `<circle cx="21.2" cy="${y}" r="1.25" fill="url(#mv)" stroke="#444" stroke-width="0.12"/>`).join('')}
    <circle cx="11.5" cy="12.15" r="11.3" fill="url(#ball)"/>
    <path d="M0.4 11 Q11.5 15 22.6 11" fill="none" stroke="#b8bec6" stroke-width="0.32" opacity="0.7"/>
    ${window_(7, 8, 1.4)}
    <line x1="3" y1="3.5" x2="0" y2="0.3" stroke="#e4e8ee" stroke-width="0.3"/><line x1="3" y1="20.8" x2="0" y2="24" stroke="#e4e8ee" stroke-width="0.3"/>`),

  // Apollo CSM: the white conical command module, the docking probe, the service module with its
  // radiator panels and RCS quads, the SPS engine bell. 110 x 39 dm.
  'apollo-csm': svg(110, 39, `
    <polygon points="3,17 3,22 34,37.5 34,1.5" fill="url(#w)"/>
    <polygon points="3,17 3,22 34,37.5 34,1.5" fill="none" stroke="#7a808a" stroke-width="0.35"/>
    <line x1="0" y1="19.5" x2="3" y2="19.5" stroke="#c8ccd2" stroke-width="1.2"/>
    ${window_(15, 13, 1.5)}${window_(21, 11, 1.2)}
    <rect x="34" y="0.8" width="55" height="37.4" fill="url(#m)"/>
    ${[38, 51, 64].map((x) => `<rect x="${x}" y="0.8" width="9" height="37.4" fill="url(#rad)" opacity="0.75"/>`).join('')}
    ${[[46, -1.2], [46, 37.2], [74, -1.2], [74, 37.2]].map(([x, y]) => `<g><rect x="${x}" y="${y}" width="5" height="2.8" fill="#8e96a2"/><rect x="${x + 1.6}" y="${y - 0.4}" width="1.8" height="3.6" fill="#3e444e"/></g>`).join('')}
    <rect x="80" y="4" width="4" height="4" fill="#d8a640" opacity="0.8"/>
    <polygon points="89,12 110,4.5 110,34.5 89,27" fill="url(#m)"/>
    <ellipse cx="110" cy="19.5" rx="1.3" ry="15" fill="#1a1d22"/><ellipse cx="109.6" cy="19.5" rx="0.6" ry="13" fill="#3a3f46"/>`),

  // Salyut 1: stepped olive-green cylinders, four solar wings (two at each end), the docking port at
  // the front, radiator bands. 158 x 100 dm.
  'salyut-1': svg(158, 100, `
    ${wing(6, 2, 16, 40)}${wing(6, 58, 16, 40)}${wing(120, 4, 14, 38)}${wing(120, 58, 14, 38)}
    <rect x="13" y="40" width="2.5" height="20" fill="#c8ccd2"/><rect x="126" y="40" width="2.5" height="20" fill="#c8ccd2"/>
    ${cyl(0, 44, 12, 12, 'm')}<circle cx="0.8" cy="50" r="3.5" fill="#3a3f46"/>
    ${cyl(12, 40, 34, 20, 'g', 2)}
    <polygon points="46,40 58,33.5 58,66.5 46,60" fill="url(#g)"/>
    ${cyl(58, 29, 66, 42, 'g', 4)}
    <rect x="58" y="52" width="66" height="6" fill="url(#rad)" opacity="0.55"/>
    ${cyl(124, 36, 34, 28, 'm', 1)}
    <ellipse cx="157.4" cy="50" rx="1.2" ry="10" fill="#1a1d22"/>
    ${window_(30, 46, 1.6)}${window_(74, 38, 1.8)}${window_(96, 38, 1.8)}`),

  // Skylab: the big white-and-gold workshop with its one surviving wing and the parasol sunshade, the
  // airlock and docking adapter, the Apollo Telescope Mount with its windmill of four wings.
  // 251 dm long (no Apollo docked); the windmill stays inside that.
  skylab: svg(251, 170, `
    ${wing(32, 6, 20, 72)}${wing(32, 92, 20, 72)}${wing(2, 75, 72, 20)}
    ${cyl(98, 48, 153, 74, 'w', 3)}
    ${foil(128, 48, 84, 74)}
    <rect x="128" y="48" width="84" height="74" fill="url(#sheen)"/>
    ${wing(150, 124, 72, 42)}
    <rect x="150" y="121" width="72" height="3.5" fill="#c8ccd2"/>
    ${cyl(66, 68, 32, 34, 'm', 1)}
    ${cyl(24, 66, 30, 38, 'm')}
    <circle cx="39" cy="85" r="10" fill="url(#au)"/><circle cx="39" cy="85" r="10" fill="url(#crinkle)"/>
    ${cyl(0, 78, 24, 14, 'w')}<circle cx="0.8" cy="85" r="4" fill="#3a3f46"/>
    ${window_(238, 70, 3)}`),

  // Tiangong: the Tianhe core in the middle with Wentian and Mengtian on either side - the T - their
  // big wings, Tianhe's own pair, the docking node. 556 dm across.
  tiangong: svg(556, 300, `
    ${wing(14, 16, 104, 74)}${wing(14, 150, 104, 74)}${wing(438, 16, 104, 74)}${wing(438, 150, 104, 74)}
    ${wing(246, 214, 32, 84)}${wing(278, 214, 32, 84)}
    <rect x="64" y="90" width="4" height="60" fill="#c8ccd2"/><rect x="488" y="90" width="4" height="60" fill="#c8ccd2"/>
    ${cyl(0, 104, 252, 42, 'w', 5)}
    ${cyl(304, 104, 252, 42, 'w', 5)}
    ${foil(150, 104, 40, 42)}${foil(366, 104, 40, 42)}
    ${vcyl(258, 146, 40, 66)}
    <circle cx="278" cy="125" r="29" fill="url(#dish)"/>
    ${vcyl(264, 14, 28, 84)}<rect x="264" y="40" width="28" height="18" fill="url(#rad)" opacity="0.7"/>
    ${window_(278, 125, 7)}
    <rect x="0" y="122" width="6" height="6" fill="#3a3f46"/><rect x="550" y="122" width="6" height="6" fill="#3a3f46"/>`),

  // The ISS: the 109 m truss with its eight big wings, the radiators, the module stack through the
  // middle, the small Russian wings. 1090 x 730 dm.
  'the-iss': svg(1090, 730, `
    ${[34, 150, 824, 940].map((x) => `${wing(x, 36, 116, 300)}${wing(x, 394, 116, 300)}`).join('')}
    ${[86, 202, 876, 992].map((x) => `<rect x="${x}" y="336" width="12" height="58" fill="#c8ccd2"/>`).join('')}
    <rect x="0" y="345" width="1090" height="40" fill="url(#truss)"/>
    <rect x="0" y="345" width="1090" height="40" fill="url(#sheen)"/>
    ${[318, 384, 664, 730].map((x) => `<rect x="${x}" y="190" width="44" height="150" fill="url(#rad)" stroke="#9aa0a8" stroke-width="3"/>`).join('')}
    ${vcyl(505, 0, 80, 345)}${vcyl(505, 385, 80, 345)}
    ${cyl(410, 240, 270, 76, 'w', 3)}
    ${cyl(430, 440, 230, 70, 'm', 2)}
    ${wing(372, 568, 118, 58, true)}${wing(600, 568, 118, 58, true)}
    <rect x="490" y="588" width="110" height="18" fill="#c8ccd2"/>
    ${foil(512, 120, 66, 60)}${foil(512, 640, 66, 50)}
    ${[90, 210, 470, 690].map((y) => `<rect x="505" y="${y}" width="80" height="6" fill="#000" opacity="0.22"/>`).join('')}
    ${window_(545, 420, 12)}${window_(470, 278, 9)}${window_(620, 278, 9)}`),
}

for (const [name, text] of Object.entries(pictures)) {
  writeFileSync(join(out, `${name}.svg`), text)
  console.log(`wrote assets/objects/${name}.svg`)
}
