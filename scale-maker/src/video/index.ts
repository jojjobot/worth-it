// What the engine bundles and renders. The page never loads this file - it plays
// ScaleScene directly in the Player - but both run the same component.
import { registerRoot } from 'remotion'
import { Root } from './Root'

registerRoot(Root)
