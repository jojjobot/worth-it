"""
Sim Maker, STAGE 2: ONE test from today.txt, run by make.mjs:
  blender --background --factory-startup --python sim/run_test.py -- <spec.json> <out dir> <mode>
mode: full (bake + render every frame) | bake (bake + result only) | still:<f>,<f> (bake + those frames)

The test: a block of the line's material and mass (edge = cube root of mass / density), cut into Voronoi pieces
glued along their real contact faces, fired at the line's speed into a solid wall that never breaks.
The RESULT is read off the physics (survival rule in settings.json) and written to <out dir>/result.json.
"""
import bpy, bmesh, random, sys, time, os, json, math
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
spec = json.load(open(args[0], encoding='utf-8'))
OUT = os.path.abspath(args[1])
MODE = args[2] if len(args) > 2 else 'full'
os.makedirs(OUT, exist_ok=True)

TEST, MAT, SET = spec['test'], spec['material'], spec['settings']
FPS = 30
FRAMES = spec['frames']
SUB = SET['substeps']
DT_SUB = 1.0 / (FPS * SUB)
EDGE = (TEST['massKg'] / MAT['densityKgM3']) ** (1 / 3)
SPEED = TEST['speedKmh'] / 3.6
INTRO = round(SET['introSeconds'] * FPS) + 1   # last frame standing still
RELEASE = INTRO + 3                            # handed to the physics here, already at full speed
WALL_FACE = -0.5                               # the wall is a box from x = -0.5 to 0.5
result = {'name': TEST['name'], 'edge_m': round(EDGE, 3), 'speed_ms': round(SPEED, 2), 'frames': FRAMES}
t0 = time.time()

# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, FRAMES
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1080, 1920, 100
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = SET['renderSamples']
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
bg.inputs[0].default_value = (0.09, 0.1, 0.13, 1)  # brighter than stage 1: metal reflects the sky, a dark sky made steel black


def hexrgb(h):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def material(name, colour, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*colour, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*colour, 1)
    return m


OUTER = material('outer', hexrgb(MAT['colour']), MAT['roughness'], MAT['metallic'])
INNER = material('inner', hexrgb(MAT['inner']), min(1, MAT['roughness'] + 0.2), MAT['metallic'])
WALLM = material('wall', (0.22, 0.22, 0.24), 0.95)
GROUNDM = material('ground', (0.06, 0.065, 0.08), 0.9)


def link(ob):
    scene.collection.objects.link(ob)
    return ob


# ------------------------------------------------------------------ fracture with real contact faces
def fracture(size, n, seed):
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
                for f in bmesh.ops.holes_fill(bm, edges=bm.edges[:], sides=0)['faces']:
                    f.material_index = 1
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=size * 1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        vol = bm.calc_volume()
        if vol < size ** 3 * 1e-6:
            bm.free()
            continue
        contacts = {}
        for f in bm.faces:
            if f.material_index != 1:
                continue
            c, nf = f.calc_center_median(), f.normal
            for j, q in enumerate(pts):
                if j == i:
                    continue
                nn = (q - p).normalized()
                if abs(nf.dot(nn)) > 0.999 and abs((c - (p + q) / 2).dot(nn)) < size * 1e-4:
                    contacts[j] = contacts.get(j, 0.0) + f.calc_area()
                    break
        centre = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=-centre)
        cells.append({'bm': bm, 'centre': centre, 'vol': vol, 'seed': i, 'contacts': contacts})
    return cells


START = Vector((WALL_FACE - EDGE / 2 - SPEED * SET['flightSeconds'] - SPEED * (RELEASE - INTRO) / FPS,
                0, EDGE / 2 + 0.45))
t = time.time()
cells = fracture(EDGE, MAT['chunks'], SET['seed'])
chunks, by_seed = [], {}
for k, c in enumerate(cells):
    me = bpy.data.meshes.new(f'piece{k}')
    c['bm'].to_mesh(me)
    c['bm'].free()
    me.materials.append(OUTER)
    me.materials.append(INNER)
    ob = link(bpy.data.objects.new(f'piece{k}', me))
    ob.location = START + c['centre']
    ob['mass'] = c['vol'] * MAT['densityKgM3']
    ob['home'] = START + c['centre']
    chunks.append(ob)
    by_seed[c['seed']] = (ob, c)
result['pieces'] = len(chunks)
result['fracture_s'] = round(time.time() - t, 2)

# ground + wall
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
ground = bpy.context.active_object
ground.data.materials.append(GROUNDM)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 2.5))
wall = bpy.context.active_object
wall.scale = (1, 8, 5)
bpy.ops.object.transform_apply(scale=True)
wall.data.materials.append(WALLM)

# ------------------------------------------------------------------ physics
bpy.ops.rigidbody.world_add()
rbw = scene.rigidbody_world
rbw.substeps_per_frame = SUB
rbw.solver_iterations = SET['solverIterations']
rbw.point_cache.frame_start, rbw.point_cache.frame_end = 1, FRAMES


def body(ob, kind='ACTIVE', mass=1.0, shape='CONVEX_HULL', friction=0.6):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.rigidbody.object_add(type=kind)
    rb = ob.rigid_body
    rb.collision_shape = shape
    rb.mass = mass
    rb.friction = friction
    rb.restitution = 0.05
    rb.use_margin = True
    rb.collision_margin = 0.0
    ob.select_set(False)
    return rb


body(ground, 'PASSIVE', shape='BOX', friction=0.8)
body(wall, 'PASSIVE', shape='BOX', friction=0.8)
for ob in chunks:
    rb = body(ob, mass=max(0.001, ob['mass']), friction=MAT['friction'])
    # still until INTRO, then moving at SPEED, handed to the physics at RELEASE (keeps the speed: measured in stage 1)
    for fr, dx in ((1, 0.0), (INTRO, 0.0), (RELEASE, SPEED * (RELEASE - INTRO) / FPS)):
        ob.location = Vector(ob['home']) + Vector((dx, 0, 0))
        ob.keyframe_insert('location', frame=fr)
    rb.kinematic = True
    rb.keyframe_insert('kinematic', frame=RELEASE)
    rb.kinematic = False
    rb.keyframe_insert('kinematic', frame=RELEASE + 1)

# glue along the real contact faces: threshold = strength x area x one step x glueScale
pairs = []
for s, (a, ca) in by_seed.items():
    for j, area in ca['contacts'].items():
        if j <= s or j not in by_seed:
            continue
        b, cb = by_seed[j]
        area = min(area, cb['contacts'].get(s, area))
        pairs.append((a, b, area))
for a, b, area in pairs:
    e = link(bpy.data.objects.new('glue', None))
    e.location = (a.location + b.location) / 2
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = e
    bpy.ops.rigidbody.constraint_add(type='FIXED')
    c = e.rigid_body_constraint
    c.object1, c.object2 = a, b
    c.use_breaking = True
    c.breaking_threshold = MAT['strengthMPa'] * 1e6 * area * DT_SUB * SET['glueScale']
result['glue_pairs'] = len(pairs)

t = time.time()
bpy.ops.ptcache.bake_all(bake=True)
result['bake_s'] = round(time.time() - t, 2)

# ------------------------------------------------------------------ read the physics
track = {ob.name: [] for ob in chunks}
for fr in range(1, FRAMES + 1):
    scene.frame_set(fr)
    for ob in chunks:
        track[ob.name].append(ob.matrix_world.copy())

mass = {ob.name: ob['mass'] for ob in chunks}
total = sum(mass.values())
sv = SET['survival']


def joined(a, b, fr):
    """Still glued at frame fr: their relative position and turn are what they were at the start."""
    ma0, mb0 = track[a.name][0], track[b.name][0]
    ma, mb = track[a.name][fr - 1], track[b.name][fr - 1]
    rel0 = ma0.inverted() @ mb0
    rel = ma.inverted() @ mb
    drift = (rel.translation - rel0.translation).length
    turn = math.degrees(rel0.to_quaternion().rotation_difference(rel.to_quaternion()).angle)
    return drift < sv['joinTolerance'] * EDGE and turn < sv['joinAngleDeg']


def kept_share(fr):
    parent = {ob.name: ob.name for ob in chunks}

    def root(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for a, b, _ in pairs:
        if joined(a, b, fr):
            parent[root(a.name)] = root(b.name)
    groups = {}
    for ob in chunks:
        groups[root(ob.name)] = groups.get(root(ob.name), 0) + mass[ob.name]
    return max(groups.values()) / total


share = kept_share(FRAMES)
result['kept_share'] = round(share, 3)
result['survived'] = share >= sv['keepShare']
result['impact_frame'] = next((fr for fr in range(RELEASE, FRAMES + 1)
                               if max(m[fr - 1].translation.x + EDGE / 2 for m in track.values()) >= WALL_FACE - 0.02), None)

# ------------------------------------------------------------------ camera that follows the action
raw_t, raw_d = [], []
for fr in range(FRAMES):
    ps = [(track[n][fr].translation, mass[n]) for n in track]
    med = Vector(sorted(p[0][k] for p in ps)[len(ps) // 2] for k in range(3))
    near = [(p, m) for p, m in ps if (p - med).length < 4 * EDGE + 0.5] or ps
    w = sum(m for _, m in near)
    c = sum((p * m for p, m in near), Vector()) / w
    spread = sum((p - c).length * m for p, m in near) / w
    raw_t.append(c)
    raw_d.append(min(9.0, max(2.6, 5.0 * EDGE + 2.2 * spread)))


def smooth(vals, half):
    out = []
    for i in range(len(vals)):
        win = vals[max(0, i - half):i + half + 1]
        out.append(sum(win, type(vals[0])() if isinstance(vals[0], Vector) else 0.0) / len(win))
    return out


tgt, dist = smooth(raw_t, 3), smooth(raw_d, 10)
target = link(bpy.data.objects.new('target', None))
cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
cam.data.lens = 30
DIR = Vector((-0.45, -1.0, 0.42)).normalized()
for fr in range(1, FRAMES + 1):
    tp = tgt[fr - 1].copy()
    tp.z = max(tp.z, EDGE * 0.6)
    target.location = tp
    target.keyframe_insert('location', frame=fr)
    cam.location = tp + DIR * dist[fr - 1]
    cam.keyframe_insert('location', frame=fr)
tc = cam.constraints.new('TRACK_TO')
tc.target, tc.track_axis, tc.up_axis = target, 'TRACK_NEGATIVE_Z', 'UP_Y'
scene.camera = cam

sun = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')))
sun.data.energy, sun.data.angle = 4.0, 0.1
sun.rotation_euler = (0.9, 0.2, -0.6)
fill = link(bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA')))
fill.data.energy, fill.data.size = 400, 8
fill.location = (-6, -7, 6)
fc = fill.constraints.new('TRACK_TO')
fc.target = target

# ------------------------------------------------------------------ render
t = time.time()
if MODE == 'full':
    bpy.ops.render.render(animation=True)
elif MODE.startswith('still:'):
    for fr in [int(x) for x in MODE.split(':')[1].split(',')]:
        scene.frame_set(fr)
        scene.render.filepath = os.path.join(OUT, f'still_{fr:04d}.png')
        bpy.ops.render.render(write_still=True)
result['render_s'] = round(time.time() - t, 2)
result['blender_s'] = round(time.time() - t0, 2)
with open(os.path.join(OUT, 'result.json'), 'w', encoding='utf-8') as fh:
    json.dump(result, fh, indent=1)
print('SIMRESULT', json.dumps(result))
