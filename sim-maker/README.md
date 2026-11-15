# Sim Maker

Physics destruction videos for Shorts: Blender (background, EEVEE) does the physics and the picture, Python
drives it, ffmpeg makes the silent vertical MP4. Needs Blender 5.3 (winget BlenderFoundation.Blender) + ffmpeg.

Stage 1 (pipeline proof): `node stage1.mjs [frames=450] [full|bake|still:<frame>]`
-> `output/stage1-test <date> <time>.mp4`, timings printed.

Cell Fracture no longer ships with Blender (an online extension since 4.2), so the shattering is our own
Voronoi fracture in `sim/stage1.py` (`fracture()`): same method, seeded, nothing downloaded.
The ball's start speed: animated for the first 8 frames, then handed to the physics (measured: keeps 24.93 of 25 m/s).
