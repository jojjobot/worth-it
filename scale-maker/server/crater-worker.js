// Draws one crater picture off the engine's main thread (~10-20 s) and hands back the PNG.
import { parentPort, workerData } from 'node:worker_threads'
import { CRATER_PX, drawCrater, GROUND_MAP } from '../src/lib/crater.ts'
import { encodePng } from './png.js'
import { loadGround } from './ground.js'

const { look, ffmpeg, textures } = workerData
const size = CRATER_PX[look.style]
// Without the map (not downloaded, or no ffmpeg) the ground is noise only - still a crater.
const ground = loadGround(ffmpeg, textures, GROUND_MAP[look.style])
const png = encodePng(drawCrater(look, size, ground), size, size)
parentPort.postMessage(png)
