// Draws one crater picture off the engine's main thread (a big one takes ~15 s) and hands back the PNG.
import { parentPort, workerData } from 'node:worker_threads'
import { CRATER_PX, drawCrater } from '../src/lib/crater.ts'
import { encodePng } from './png.js'

const { look } = workerData
const size = CRATER_PX[look.style]
const png = encodePng(drawCrater(look, size), size, size)
parentPort.postMessage(png)
