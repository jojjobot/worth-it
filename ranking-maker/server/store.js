// Saves your style settings and your current project to small files on this computer,
// so nothing is lost when you close the browser.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import path from 'node:path'
import { DATA_DIR, ensureFolders } from './paths.js'

const STYLE_FILE = path.join(DATA_DIR, 'style.json')
const PROJECT_FILE = path.join(DATA_DIR, 'project.json')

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
  caption: {
    fontSize: 62,
    color: '#ffffff',
    highlightColor: '#4ce1b6',
    outlineColor: '#000000',
    outlineWidth: 8,
    y: 0.80,
    allCaps: true,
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
}

function readJson(file, fallback) {
  try {
    if (!existsSync(file)) return fallback
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback // a damaged settings file should never stop the app
  }
}

// Write to a temporary name first so a crash mid-save cannot corrupt the file.
function writeJson(file, value) {
  ensureFolders()
  const tmp = file + '.writing'
  writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8')
  renameSync(tmp, file)
}

export const loadStyle = () => ({ ...DEFAULT_STYLE, ...readJson(STYLE_FILE, {}) })
export const saveStyle = (style) => writeJson(STYLE_FILE, style)

export const loadProject = () => readJson(PROJECT_FILE, null)
export const saveProject = (project) => writeJson(PROJECT_FILE, project)
