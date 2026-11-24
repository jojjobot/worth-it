# Textures in assets/textures

Made by `npm run textures` on 2026-11-24 - run it again after adding or removing a file.
77 pictures. Who made or supplied each one, and its licence: `assets/textures/ATTRIBUTION.txt`.

"Present but unused" means no file in src/ names it - NOT that a video cannot use it. A list line
finds its texture by the name it gives (`| sphere3d | triton.jpg`) or, with none, by the object's
name (`Mars | ... | sphere3d` finds mars.jpg or 2k_mars.jpg). A missing one is refused by
`npm run today` and greys out "Make the video" on the page, naming the file and the line.

## Referenced somewhere in src/ (39)

| File | Pixels | On disk | Named in src/ |
|---|---|---|---|
| 2k_earth_daymap.jpg | 2048 x 1024 | 452 KB | src/lib/layout.ts |
| 2k_jupiter.jpg | 2048 x 1024 | 487 KB | src/lib/layout.ts, src/lib/parse.ts |
| 2k_neptune.jpg | 2048 x 1024 | 236 KB | src/lib/ring.ts |
| 2k_saturn_ring_alpha.png | 2048 x 125 | 12 KB | src/lib/layout.ts |
| 2k_stars.jpg | 2048 x 1024 | 218 KB | src/lib/layout.ts |
| 2k_sun.jpg | 2048 x 1024 | 803 KB | src/lib/stars.ts, src/video/Planets3D.tsx |
| 2k_venus_atmosphere.jpg | 2048 x 1024 | 224 KB | src/lib/layout.ts, src/ui/PasteBox.tsx |
| 2k_venus_surface.jpg | 2048 x 1024 | 864 KB | src/lib/layout.ts |
| apophis.jpg | 2048 x 1024 | 389 KB | src/lib/magnitude.ts |
| bennu.jpg | 2048 x 1024 | 829 KB | src/lib/impact.ts, src/lib/magnitude.ts, src/video/ImpactScene.tsx |
| callisto.jpg | 2048 x 1024 | 212 KB | src/lib/crater.ts |
| ceres.jpg | 2048 x 1024 | 711 KB | src/lib/impact.ts, src/lib/magnitude.ts, src/video/MagnitudeScene.tsx |
| charon.jpg | 2048 x 1024 | 352 KB | src/lib/parse.ts |
| earth-8k.jpg | 8192 x 4096 | 4,458 KB | src/video/DistanceScene.tsx, src/video/ImpactScene.tsx, src/video/MagnitudeScene.tsx, src/video/ScaleScene.tsx |
| earth-clouds.jpg | 2048 x 1024 | 943 KB | src/video/DistanceScene.tsx, src/video/ImpactScene.tsx, src/video/MagnitudeScene.tsx, src/video/ScaleScene.tsx |
| earth-night.jpg | 2048 x 1024 | 249 KB | src/video/DistanceScene.tsx, src/video/ImpactScene.tsx, src/video/MagnitudeScene.tsx, src/video/ScaleScene.tsx |
| earth.jpg | 2048 x 1024 | 452 KB | src/lib/defeat.ts, src/lib/distance.ts, src/lib/layout.ts, src/lib/parse.ts, src/video/ScaleScene.tsx |
| eros.jpg | 2048 x 1024 | 397 KB | src/lib/magnitude.ts |
| europa.jpg | 2048 x 1024 | 288 KB | src/lib/crater.ts |
| ganymede.jpg | 2048 x 1024 | 381 KB | src/lib/crater.ts |
| generic-ring.png | 1024 x 64 | 3 KB | src/lib/layout.ts, src/lib/parse.ts, src/ui/PasteBox.tsx, src/ui/ThingList.tsx |
| io.jpg | 2048 x 1024 | 244 KB | src/lib/crater.ts |
| jupiter.jpg | 2048 x 1024 | 487 KB | src/lib/defeat.ts, src/lib/layout.ts, src/lib/parse.ts, src/lib/ring.ts, src/video/Planets3D.tsx |
| mars.jpg | 2048 x 1024 | 733 KB | src/lib/crater.ts, src/lib/impact.ts, src/lib/magnitude.ts |
| mercury.jpg | 2048 x 1024 | 852 KB | src/lib/crater.ts |
| milkyway.jpg | 8192 x 4096 | 1,861 KB | src/lib/layout.ts |
| moon.jpg | 2048 x 1024 | 1,029 KB | src/lib/crater.ts, src/lib/distance.ts, src/lib/impact.ts, src/lib/magnitude.ts, src/video/ImpactScene.tsx, src/video/MagnitudeScene.tsx |
| neptune.jpg | 2048 x 1024 | 236 KB | src/lib/ring.ts |
| orbit-line.png | 1024 x 16 | 1 KB | src/lib/layout.ts, src/video/Planets3D.tsx |
| pluto.jpg | 2048 x 1024 | 400 KB | src/lib/crater.ts, src/lib/parse.ts |
| saturn-ring.png | 2048 x 125 | 12 KB | src/lib/defeat.ts, src/lib/layout.ts, src/lib/parse.ts |
| saturn.jpg | 2048 x 1024 | 195 KB | src/lib/defeat.ts, src/lib/parse.ts, src/lib/ring.ts, src/ui/PasteBox.tsx |
| star.jpg | 2048 x 1024 | 803 KB | src/video/Planets3D.tsx |
| stars.jpg | 2048 x 1024 | 218 KB | src/lib/layout.ts, src/video/DefeatScene.tsx, src/video/ImpactScene.tsx, src/video/MagnitudeScene.tsx |
| sun.jpg | 2048 x 1024 | 803 KB | src/lib/layout.ts, src/lib/stars.ts, src/lib/today.ts, src/ui/ThingList.tsx, src/video/DefeatScene.tsx, src/video/Planets3D.tsx, src/video/starShader.ts |
| triton.jpg | 2048 x 1024 | 180 KB | src/lib/crater.ts |
| venus-surface.jpg | 2048 x 1024 | 864 KB | src/lib/layout.ts |
| venus.jpg | 2048 x 1024 | 224 KB | src/lib/layout.ts, src/ui/PasteBox.tsx |
| vesta.jpg | 2048 x 1024 | 381 KB | src/lib/impact.ts, src/lib/magnitude.ts |

## Present but unused by src/ (38)

| File | Pixels | On disk | Named in src/ |
|---|---|---|---|
| 2k_mars.jpg | 2048 x 1024 | 733 KB | - |
| 2k_mercury.jpg | 2048 x 1024 | 852 KB | - |
| 2k_moon.jpg | 2048 x 1024 | 1,029 KB | - |
| 2k_saturn.jpg | 2048 x 1024 | 195 KB | - |
| 2k_uranus.jpg | 2048 x 1024 | 76 KB | - |
| ariel.jpg | 2048 x 1024 | 758 KB | - |
| basketball.jpg | 2048 x 1024 | 327 KB | - |
| chariklo.jpg | 2048 x 1024 | 201 KB | - |
| chicxulub.jpg | 2048 x 1024 | 886 KB | - |
| cmb-blue.jpg | 2048 x 1024 | 1,366 KB | - |
| cmb-dark.jpg | 2048 x 1024 | 2,309 KB | - |
| cmb.jpg | 2048 x 1024 | 1,382 KB | - |
| enceladus.jpg | 2048 x 1024 | 1,057 KB | - |
| eris.jpg | 2048 x 1024 | 344 KB | - |
| fast-dish.jpg | 2048 x 1024 | 610 KB | - |
| haumea.jpg | 2048 x 1024 | 849 KB | - |
| hyperverse.jpg | 2048 x 1024 | 670 KB | - |
| j1407b-rust.jpg | 2048 x 1024 | 216 KB | - |
| j1407b.jpg | 2048 x 1024 | 400 KB | - |
| megaverse.jpg | 2048 x 1024 | 637 KB | - |
| mimas.jpg | 2048 x 1024 | 472 KB | - |
| miranda.jpg | 2048 x 1024 | 176 KB | - |
| neptune-purple.jpg | 2048 x 1024 | 75 KB | - |
| oberon.jpg | 2048 x 1024 | 181 KB | - |
| omniverse.jpg | 2048 x 1024 | 258 KB | - |
| outerverse.jpg | 2048 x 1024 | 981 KB | - |
| phobos.jpg | 2048 x 1024 | 457 KB | - |
| planet-proxima.jpg | 2048 x 1024 | 39 KB | - |
| quaoar.jpg | 2048 x 1024 | 226 KB | - |
| rhea.jpg | 2048 x 1024 | 684 KB | - |
| ryugu.jpg | 2048 x 1024 | 239 KB | - |
| tethys.jpg | 2048 x 1024 | 742 KB | - |
| titan.jpg | 2048 x 1024 | 43 KB | - |
| titania.jpg | 2048 x 1024 | 344 KB | - |
| uranus-bands.jpg | 2048 x 1024 | 127 KB | - |
| uranus.jpg | 2048 x 1024 | 76 KB | - |
| verse-ring-blue.png | 1024 x 64 | 1 KB | - |
| verse-ring-orange.png | 1024 x 64 | 1 KB | - |
