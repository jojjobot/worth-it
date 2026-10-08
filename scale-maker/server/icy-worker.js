// Draws one icy moon picture off the engine's main thread and hands back the PNG.
import { parentPort, workerData } from 'node:worker_threads'
import { drawIcy, icyPictureSize } from '../src/lib/icy.ts'
import { encodePng } from './png.js'

const { look } = workerData
const { w, h } = icyPictureSize(look)
parentPort.postMessage(encodePng(drawIcy(look), w, h))
