"""
Sim Maker, STAGE 1 - prove the pipeline: one hard-coded test.
A cube shattered into Voronoi chunks (our own fracture - Blender 5.3 no longer ships Cell Fracture), the chunks glued
by breakable FIXED constraints, a fast sphere fired into it, rigid bodies baked, EEVEE renders PNG frames.

Run by stage1.mjs:  blender --background --factory-startup --python sim/stage1.py -- <frames dir> <frames> <mode>
mode: full (bake + render all) | bake (bake + report only) | still:<frame> (bake + render that one frame)
Writes <frames dir>/report.json with the timings and what the physics did.
"""
import bpy, bmesh, random, sys, time, os, json
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'frames')
FRAMES = int(argv[1]) if len(argv) > 1 else 450
MODE = argv[2] if len(argv) > 2 else 'full'
os.makedirs(OUT, exist_ok=True)

FPS = 30
CUBE = 1.5          # m, edge
CHUNKS = 40
DENSITY = 500       # kg/m3 for the chunks (stage 1 only - materials come in stage 2)
GLUE = 40.0         # breaking threshold of each constraint (Blender's impulse units)
BALL_R = 0.35       # m
BALL_MASS = 400     # kg
BALL_SPEED = 25.0   # m/s (90 km/h)
SEED = 7

report = {'frames': FRAMES, 'fps': FPS, 'resolution': [1080, 1920]}
t_start = time.time()

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start = 1
scene.frame_end = FRAMES
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.resolution_percentage = 100
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 16
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.filepath = os.path.join(OUT, 'f_')

world = bpy.data.worlds.new('sky')
scene.world = world
try:
    world.use_nodes = True
except Exception:
    pass
bg = world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (0.03, 0.035, 0.05, 1)
bg.inputs[1].default_value = 1.0


def material(name, colour, rough=0.7):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*colour, 1)
    p.inputs['Roughness'].default_value = rough
    m.diffuse_color = (*colour, 1)
    return m


OUTER = material('outer', (0.55, 0.56, 0.6))
INNER = material('inner', (0.9, 0.45, 0.15))
GROUND = material('ground', (0.08, 0.085, 0.1), 0.9)
BALL = material('ball', (0.85, 0.1, 0.12), 0.35)


def link(obj):
    scene.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------- fracture (Voronoi cells of the cube)
def fracture(size, n, seed):
    """Each cell = the cube cut by the half-way plane to every other seed point (what Cell Fracture does).
    Original faces keep material 0, the cut faces get material 1. Returns [(bmesh, centre)]."""
    rnd = random.Random(seed)
    h = size / 2
    pts = [Vector((rnd.uniform(-h, h), rnd.uniform(-h, h), rnd.uniform(-h, h))) for _ in range(n)]
    cells = []
    for i, p in enumerate(pts):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=size)
        for f in bm.faces:
            f.material_index = 0
        for j, q in enumerate(pts):
            if i == j:
                continue
            res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                                         plane_co=(p + q) / 2, plane_no=(q - p).normalized(), clear_outer=True)
            if res['geom_cut']:
                filled = bmesh.ops.holes_fill(bm, edges=bm.edges[:], sides=0)
                for f in filled['faces']:
                    f.material_index = 1
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        if bm.calc_volume() < 1e-6:
            bm.free()
            continue
        centre = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=-centre)
        cells.append((bm, centre))
    return cells


t = time.time()
chunks = []
for k, (bm, centre) in enumerate(fracture(CUBE, CHUNKS, SEED)):
    vol = bm.calc_volume()
    me = bpy.data.meshes.new(f'chunk{k}')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(OUTER)
    me.materials.append(INNER)
    ob = link(bpy.data.objects.new(f'chunk{k}', me))
    ob.location = centre + Vector((0, 0, CUBE / 2))
    ob['volume'] = vol
    chunks.append(ob)
report['chunks'] = len(chunks)
report['fracture_s'] = round(time.time() - t, 2)

# ground
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
ground = bpy.context.active_object
ground.data.materials.append(GROUND)

# ball
bpy.ops.mesh.primitive_uv_sphere_add(radius=BALL_R, segments=32, ring_count=16, location=(-10, 0, CUBE / 2))
ball = bpy.context.active_object
bpy.ops.object.shade_smooth()
ball.data.materials.append(BALL)

# ---------------------------------------------------------------- rigid bodies
bpy.ops.rigidbody.world_add()
rbw = scene.rigidbody_world
rbw.substeps_per_frame = 20
rbw.solver_iterations = 20
rbw.point_cache.frame_start = 1
rbw.point_cache.frame_end = FRAMES


def body(ob, kind='ACTIVE', mass=1.0, shape='CONVEX_HULL'):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.rigidbody.object_add(type=kind)
    rb = ob.rigid_body
    rb.collision_shape = shape
    rb.mass = mass
    rb.friction = 0.6
    rb.restitution = 0.1
    rb.use_margin = True
    rb.collision_margin = 0.0 if shape == 'CONVEX_HULL' else 0.01
    ob.select_set(False)
    return rb


body(ground, 'PASSIVE', shape='BOX')
for ob in chunks:
    body(ob, mass=max(0.5, ob['volume'] * DENSITY))
ball_rb = body(ball, mass=BALL_MASS, shape='SPHERE')

# Glue: every chunk to its 5 nearest neighbours, a FIXED constraint that breaks above GLUE.
pairs = set()
for a in chunks:
    near = sorted((b for b in chunks if b is not a), key=lambda b: (b.location - a.location).length)[:5]
    for b in near:
        pairs.add(tuple(sorted((a.name, b.name))))
for an, bn in pairs:
    a, b = bpy.data.objects[an], bpy.data.objects[bn]
    e = link(bpy.data.objects.new('glue', None))
    e.location = (a.location + b.location) / 2
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = e
    bpy.ops.rigidbody.constraint_add(type='FIXED')
    c = e.rigid_body_constraint
    c.object1, c.object2 = a, b
    c.use_breaking = True
    c.breaking_threshold = GLUE
report['glue_pairs'] = len(pairs)

# The ball's speed: Blender has no "start velocity", so it is ANIMATED (moved by keyframes at BALL_SPEED) for the
# first frames and then handed to the physics, which keeps the velocity it was moving at. Checked below.
RELEASE = 8
step = BALL_SPEED / FPS
for fr in (1, RELEASE):
    ball.location.x = -10 + step * (fr - 1)
    ball.keyframe_insert('location', frame=fr)
ball_rb.kinematic = True
ball_rb.keyframe_insert('kinematic', frame=RELEASE)
ball_rb.kinematic = False
ball_rb.keyframe_insert('kinematic', frame=RELEASE + 1)
for fc in ball.animation_data.action.fcurves if hasattr(ball.animation_data.action, 'fcurves') else []:
    for kp in fc.keyframe_points:
        kp.interpolation = 'LINEAR'
try:  # Blender 5 actions keep their curves in layers/strips/channelbags
    for layer in ball.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = 'LINEAR'
except Exception:
    pass

# ---------------------------------------------------------------- camera + light
target = link(bpy.data.objects.new('target', None))
target.location = (0, 0, 0.9)
cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 26
cam = link(bpy.data.objects.new('cam', cam_data))
cam.location = (1.5, -7.5, 2.6)
tc = cam.constraints.new('TRACK_TO')
tc.target = target
tc.track_axis = 'TRACK_NEGATIVE_Z'
tc.up_axis = 'UP_Y'
scene.camera = cam

sun_data = bpy.data.lights.new('sun', 'SUN')
sun_data.energy = 4.0
sun_data.angle = 0.1
sun = link(bpy.data.objects.new('sun', sun_data))
sun.rotation_euler = (0.9, 0.2, -0.6)
fill_data = bpy.data.lights.new('fill', 'AREA')
fill_data.energy = 300
fill_data.size = 6
fill = link(bpy.data.objects.new('fill', fill_data))
fill.location = (-4, -6, 5)
ftc = fill.constraints.new('TRACK_TO')
ftc.target = target

report['setup_s'] = round(time.time() - t_start, 2)

# ---------------------------------------------------------------- bake
t = time.time()
bpy.ops.ptcache.bake_all(bake=True)
report['bake_s'] = round(time.time() - t, 2)


def where(ob, fr):
    scene.frame_set(fr)
    return ob.matrix_world.translation.copy()


# did the ball keep its speed after the hand-over?
p1, p2 = where(ball, RELEASE + 2), where(ball, RELEASE + 3)
report['ball_speed_after_release_ms'] = round((p2 - p1).length * FPS, 2)
start = {ob.name: where(ob, 1) for ob in chunks}
end = {ob.name: p for ob in chunks for p in [None]}
scene.frame_set(FRAMES)
moved = [(ob.matrix_world.translation - start[ob.name]).length for ob in chunks]
report['chunks_moved_over_0.25m'] = sum(1 for m in moved if m > 0.25)
report['chunks_max_moved_m'] = round(max(moved), 2)
report['ball_end'] = [round(v, 2) for v in ball.matrix_world.translation]

# ---------------------------------------------------------------- render
t = time.time()
if MODE == 'full':
    bpy.ops.render.render(animation=True)
elif MODE.startswith('still:'):
    fr = int(MODE.split(':')[1])
    scene.frame_set(fr)
    scene.render.filepath = os.path.join(OUT, f'still_{fr:04d}.png')
    bpy.ops.render.render(write_still=True)
report['render_s'] = round(time.time() - t, 2)
report['total_blender_s'] = round(time.time() - t_start, 2)

with open(os.path.join(OUT, 'report.json'), 'w') as fh:
    json.dump(report, fh, indent=1)
print('SIMREPORT', json.dumps(report))
