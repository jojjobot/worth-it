// io-clean.jpg: Io without the seams (2026-12-09). io.jpg's outer 45% is blurred filler with hard vertical
// joins; its sharp middle goes round the globe once as it is and once mirrored, so every join meets itself.
// Graded to sulphur yellow. node scripts/io-clean.mjs
import { spawnSync } from 'node:child_process'
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', 'assets/textures/io.jpg', '-filter_complex',
  '[0]crop=1096:1024:448:0,split[a][b];[b]hflip,scale=952:1024[m];[a][m]hstack,eq=saturation=1.15:contrast=1.12:brightness=0.06,colorchannelmixer=rr=1.05:gg=1.12:bb=0.62,format=yuvj420p',
  '-q:v', '2', 'assets/textures/io-clean.jpg'], { stdio: 'inherit' })
process.exit(r.status)
