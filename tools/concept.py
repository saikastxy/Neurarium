"""Build the Neurarium cover in a fresh background Blender process (5.1, macOS).

    blender -b --factory-startup --python-exit-code 1 -P tools/concept.py
    blender -b --factory-startup --python-exit-code 1 -P tools/concept.py -- --draft

Output goes to dist/art. The font outlines are baked into the scene.
See assets/atlas/SOURCES.md for data attribution and modifications.
"""
import argparse
import json
from math import cos, pi, sin, radians
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ATLAS = ROOT / 'assets' / 'atlas'
OUT = ROOT / 'dist' / 'art'
OUT.mkdir(parents=True, exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument('--draft', action='store_true')
opts = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
if not bpy.app.background:
    raise RuntimeError('Run as a new background Blender process.')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Neurarium  /  Visually guided grasping'
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
if any(x[0] == 'METAL' for x in prefs.get_device_types(bpy.context)):
    prefs.compute_device_type = 'METAL'
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == 'METAL'
    if any(d.use for d in prefs.devices):
        scene.cycles.device = 'GPU'
scene.cycles.samples = 10 if opts.draft else 64
scene.cycles.max_bounces = 5
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.012
scene.render.resolution_x = 1500 if opts.draft else 3600
scene.render.resolution_y = scene.render.resolution_x // 2
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.use_stamp_filename = False
scene.render.use_stamp_date = False
scene.render.film_transparent = False
scene.render.filepath = str(OUT / ('proof.png' if opts.draft else 'neurarium.png'))
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Porcelain studio')
env = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
env.inputs[0].default_value = (.205, .23, .272, 1)
V = Vector
Z = V((0, 0, 1))
eye = V((-.94, -.40, .34)).normalized()
right = Z.cross(eye).normalized()
up = eye.cross(right)
aim = V((0, 0, 83)) - 94*right
cam = bpy.data.cameras.new('Plate / 2:1')
cam.type = 'ORTHO'
cam.ortho_scale = 500
cam.clip_end = 5000


def collection(name):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


def instance(name, data, mat=None, location=(0, 0, 0)):
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    if mat:
        data.materials.append(mat)
    obj.location = location
    return obj


group = collection('01   /   Optical bench')
scene.camera = instance('Cover', cam, location=aim + 800*eye)
scene.camera.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()


def material(name, rgb, metal=0., rough=.42, flat=False):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    tree = m.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    if flat:
        tree.nodes.remove(shader)
        shader = tree.nodes.new('ShaderNodeEmission')
        shader.inputs[0].default_value = (*rgb, 1)
        tree.links.new(shader.outputs[0], next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
    else:
        shader.inputs['Base Color'].default_value = (*rgb, 1)
        shader.inputs['Roughness'].default_value = rough
        shader.inputs['Metallic'].default_value = metal
    return m


def mesh(name, verts, faces, mat, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = instance(name, data, mat)
    if bevel:
        edge = obj.modifiers.new('Edge break', 'BEVEL')
        edge.width = bevel
        edge.segments = 3
        edge.harden_normals = True
        obj.modifiers.new('Face normals', 'WEIGHTED_NORMAL')
    return obj


def lamp(name, location, power, width, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.size, data.color = power, width, color
    obj = instance(name, data, location=location)
    obj.rotation_euler = (V((0, 0, 75)) - obj.location).to_track_quat('-Z', 'Y').to_euler()


lamp('Large softbox', -220*right + 110*eye + 405*Z, 830000, 230, (1, .966, .88))
lamp('Rim strip', 150*right - 220*eye + 295*Z, 559000, 140, (.92, .96, 1))
lamp('Silver bounce', 320*eye + 240*right, 125000, 210, (.74, .83, 1))
ground = material('Warm gray paper', (.265, .248, .236))
floor_finish = next(n for n in ground.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
floor_finish.inputs['Emission Color'].default_value = (.61, .617, .60, 1)
floor_finish.inputs['Emission Strength'].default_value = 1
shell = material('Ceramic', (.69, .71, .70), .15, .29)
silver = material('Bead blasted alloy', (.32, .36, .4), .73, .29)
slate = material('Titanium', (.079, .095, .105), .68, .29)
rubber = material('Gasket', (.009, .012, .016), .18, .46)
black = material('Black oxide', (.022, .026, .030), .58, .25)
lemon = material('Safety yellow', (.98, .695, .003), .17, .34)
strip = material('Signal', (1.35, .79, .01), flat=True)
mesh('Sweep', [(-2500, -2500, -4), (2500, -2500, -4), (2500, 2500, -4), (-2500, 2500, -4)],
     [(0, 1, 2, 3)], ground)

group = collection('02   /   Indexing stage')


def arc(name, inner, outer, z, height, mat, start=0, end=360, bevel=0, center=(0, 0), count=None):
    closed = end-start == 360
    n = count or max(3, int((end - start) * .83))
    verts, faces = [], []
    for i in range(n + (not closed)):
        a = radians(start + (end-start)*i/n)
        for r, h in [(inner, z), (outer, z), (outer, z+height), (inner, z+height)]:
            verts.append((center[0]+r*cos(a), center[1]+r*sin(a), h))
    for i in range(n):
        u, v = i*4, (i+1)*4 % len(verts)
        for j in range(4):
            k = (j+1) % 4
            faces.append((u+j, v+j, v+k, u+k))
    if not closed:
        faces.extend([(0, 1, 2, 3), tuple(range(4*n+3, 4*n-1, -1))])
    return mesh(name, verts, faces, mat, bevel)


arc('Foot', 1, 108, -3.98, 4, rubber, bevel=.65)
arc('Plinth', 1, 119, -.9, 4.4, black, bevel=.8)
arc('Lip', 115, 119.3, 1.6, .55, silver, bevel=.15)
arc('Outer race', 104, 118, 3.5, 6, slate, bevel=.45)
arc('Underlay', 2, 104.2, 3, 1, silver)
arc('Ceramic disc', .05, 94, 4, 1.5, black, bevel=.4)
arc('Stage', .06, 62, 5.5, .18, slate)
arc('Index', 63, 63.4, 5.5, .04, strip)
arc('Index', 67, 67.25, 5.5, .04, shell)
for i in range(8):
    a = i*45
    arc('Guide', 54, 61, 5.7, .06, silver, a+1, a+44)
    arc('Reticle', 26, 26.5, 5.7, .05, shell, a+2, a+43)
    arc('Registration', 30, 51, 5.7, .04, silver, a-.24, a+.24)
    arc('Registration', 71, 79, 5.55, .04, lemon, a-2, a+2)
for i in range(36):
    arc('Emitter', 55, 57, 5.8, .06, strip if i%9<2 else black, 10*i+1, 10*i+9)
arc('Hub', .1, 22, 5.7, .3, rubber)
arc('Hub', .1, 19, 6, .15, silver)
arc('Hub', .1, 15, 6.2, .15, black)
arc('Hub', .1, 10, 6.4, .12, strip)
arc('Track', 96, 99, 3.8, 1, black, bevel=.24)
arc('Light guide', 94.6, 95.35, 4, 1.1, strip)
arc('Outer guide', 102, 103, 4, 1.4, black)
for r in [64, 74, 89]:
    arc('Etched ring', r, r+.19, 5.51, .015, silver)
for i in range(16):
    a = 22.5*i+1.6
    mat = lemon if i in [1, 6, 9, 12] else shell if i%4 != 2 else silver
    arc('Cladding %02d' % i, 105, 120, 3.85, 7.9, mat, a+.25, a+22.25, .55)
    arc('Rail inset', 106.5, 107.15, 11.76, .05, slate, a+1.9, a+20.6)
    arc('Clasp', 111, 120.3, 5.1, 6.9, black, a-1.1, a+1.1, .28)
    for angle in [a+2.7, a+19.8]:
        pos = (116*cos(radians(angle)), 116*sin(radians(angle)))
        arc('Bolt flange', .05, 1.4, 11.73, .15, black, center=pos, count=20)
        arc('Bolt head', .49, 1.08, 11.86, .16, silver, center=pos, count=6)
    if mat == silver:
        for j in range(11):
            b = a+4.9+j*1.18
            arc('Vents', 110, 117.5, 11.76, .08, rubber, b, b+.62)
    if mat == lemon:
        arc('ID', 110, 116, 11.76, .045, black, a+6, a+14)
        for j in range(4):
            b = a+6.6+j*.8
            arc('ID bar', 111, 115, 11.81, .03, strip, b, b+.36)
for i in range(180):
    arc('Vernier', 83 if i%15 == 0 else 86 if i%5 == 0 else 88, 89.9, 5.51, .018,
        black, i*2, i*2+(.44 if i%5 == 0 else .18))
for i in range(12):
    arc('Outer calibrator', 124, 124.36, -3.97, .02, slate, 30*i+.2, 30*i+29.8)
    arc('Stop', 123, 126, -3.97, .02, black, 30*i-.18, 30*i+.18)

group = collection('03   /   Atlas   +   example regions')
brain_offset = V((0, 18, 97))
anchors = {'V1': (-10, -90, 4), 'V3A': (-24, -86, 28), 'aIPS': (-42, -40, 46),
           'PMv': (-54, 6, 28), 'M1': (-38, -24, 56)}
cortex = material('Porcelain / baked visibility', (.74, .74, .71), .04, .38)
tree = cortex.node_tree
shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
vertex = tree.nodes.new('ShaderNodeVertexColor')
vertex.layer_name = 'Enamel'
vertex.location = (-550, 260)
tree.links.new(vertex.outputs['Color'], shader.inputs['Base Color'])
tree.links.new(vertex.outputs['Color'], shader.inputs['Emission Color'])
shader.inputs['Emission Strength'].default_value = .048
for part in json.loads((ATLAS / 'index.json').read_text())['parts']:
    if part['deep']:
        continue
    key = part['id']
    n = part['vertices']
    buf = (ATLAS / part['file']).read_bytes()
    pos = np.frombuffer(buf, '<f4', n*3).reshape(-1, 3)
    tri = np.frombuffer(buf, '<i4', offset=n*12).reshape(-1, 3)
    ao = np.fromfile(ATLAS / part['ao'], np.uint8).astype('f') / 255
    data = bpy.data.meshes.new(key)
    data.from_pydata(pos.tolist(), [], tri.tolist())
    data.polygons.foreach_set('use_smooth', np.ones(len(tri), dtype=bool))
    data.update()
    obj = instance(part['name'], data, cortex, brain_offset)
    colors = np.ones((n, 4), dtype='f')
    colors[:, :3] = [.69, .70, .67] if key in ['lh','rh'] else [.33, .37, .40]
    if key == 'lh':
        for point, radius in zip(anchors.values(), [19, 16, 15, 15, 12]):
            distance = np.linalg.norm(pos - np.array(point), axis=1)
            colors[distance < radius, :3] = [1, .685, .001]
    colors[:, :3] *= (.04+.96*ao**1.05)[:, None]
    attr = data.color_attributes.new(name='Enamel', type='FLOAT_COLOR', domain='POINT')
    attr.data.foreach_set('color', colors.ravel())

group = collection('04   /   Graphic system')
ink = material('Carbon ink', (.007, .009, .011), flat=True)
fog = material('Gray ink', (.144, .16, .17), flat=True)
mist = material('Control line', (.48, .5, .5), flat=True)
paper = material('Type white', (.996, .995, .967), flat=True)
yellow = material('Signal yellow', (1, .764, .001), flat=True)


def xy(point):
    d = V(point) + brain_offset - aim
    return (1000 + 4*right.dot(d), 500 - 4*up.dot(d))


def overlay(obj):
    obj.visible_shadow = obj.visible_diffuse = obj.visible_glossy = False
    obj.visible_transmission = obj.visible_volume_scatter = False
    return obj


def screen(x, y, layer):
    point = aim + right*((x-1000)/4) + up*((500-y)/4)
    if layer < 0:
        return point + eye*((-3.8+.01*layer-point.z)/eye.z)
    return point + (320+layer*.2)*eye


def shape(points, mat, layer=0, name='Mark'):
    return overlay(mesh(name, [screen(x, y, layer) for x,y in points],
                        [tuple(range(len(points)))], mat))


def rect(x, y, w, h, mat, layer=0):
    return shape([(x, y), (x+w, y), (x+w, y+h), (x, y+h)], mat, layer)


def stroke(points, width, mat, layer=0):
    for p, q in zip(points, points[1:]):
        off = (V(q) - V(p)).orthogonal().normalized() * (width/2)
        shape([V(p)+off, V(p)-off, V(q)-off, V(q)+off], mat, layer)


def disk(x, y, r, mat, layer):
    shape([(x+r*cos(i*pi/32), y+r*sin(i*pi/32)) for i in range(64)], mat, layer)


font_dir = Path('/System/Library/Fonts')
fonts = {key: bpy.data.fonts.load(str(font_dir / filename)) for key, filename in {
    'zh': 'Supplemental/Arial Unicode.ttf', 'mono': 'Menlo.ttc', 'head': 'Supplemental/DIN Condensed Bold.ttf',
    'bold': 'Supplemental/Arial Bold.ttf', 'black': 'Supplemental/Arial Black.ttf',
    'din': 'Supplemental/DIN Alternate Bold.ttf'}.items()}


def text(body, x, y, h, style='mono', mat=ink, spacing=1, width=None, layer=12):
    curve = bpy.data.curves.new(body, 'FONT')
    curve.body = body
    curve.font = fonts[style]
    curve.space_character = spacing
    curve.resolution_u = 12
    obj = overlay(instance(body, curve, mat))
    deps = bpy.context.evaluated_depsgraph_get()
    outline = bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
    bpy.data.objects.remove(obj, do_unlink=True)
    obj = overlay(instance(body, outline))
    obj.rotation_euler = scene.camera.rotation_euler
    bounds = np.asarray([v.co[:] for v in outline.vertices])
    if not len(bounds):
        raise ValueError('Missing glyphs: ' + body)
    x0, y0, _ = np.min(bounds, axis=0)
    x1, y1, _ = np.max(bounds, axis=0)
    sy = h / (y1-y0)
    sx = width / (x1-x0) if width else sy
    obj.scale = (sx/4, sy/4, sy/4)
    obj.location = screen(x-x0*sx, y+y1*sy, layer)


# A printed diagonal registration band passes behind the specimen.
shape([(1480, -10), (1840, -10), (1120, 1010), (760, 1010)], yellow, -17)
stroke([(1468, -10), (748, 1010)], 2, ink, -14)
stroke([(1884, -10), (1164, 1010)], 1, mist, -14)
for y in range(60, 900, 80):
    for x in range(940, 1960, 80):
        rect(x-4, y-.5, 8, 1, fog, -10)
        rect(x-.5, y-4, 1, 8, fog, -10)
for i in range(12):
    x = 1510+i*13
    shape([(x, 0), (x-17, 24), (x-9, 24), (x+8, 0)], ink, -11)
for i in range(14):
    x = 797+i*13
    shape([(x, 1000), (x+17, 976), (x+25, 976), (x+8, 1000)], ink, -11)

# Reuse the three-part mark in src/index.html.
for poly in [[(0,35),(18,4),(27,4),(9,35)], [(14,35),(30,7),(34.6,15),(23,35)],
             [(28,35),(37,20),(46,35)]]:
    shape([(82+1.32*x, 53+1.32*y) for x, y in poly], ink, 3)
rect(164, 56, 2, 44, ink)
text('ATLAS   1.1', 186, 58, 18, 'black', spacing=1.09)
text('47 REGIONS   /   90 TAGS', 186, 87, 13, 'mono', fog)
for i in range(8):
    x = 714 + i*13
    shape([(x, 84), (x+13, 61), (x+20, 61), (x+7, 84)], ink if i < 3 else mist)
rect(83, 224, 132, 10, yellow)
text('NEURARIUM', 76, 262, 147, 'head', width=747)
text('人脑功能图谱', 83, 447, 37, 'zh', spacing=1.36, width=305)
rect(420, 449, 2, 34, fog)
text('FUNCTIONAL BRAIN ATLAS', 454, 455, 22, 'din', spacing=1.06, width=362)
rect(83, 552, 733, 1, fog)
for i, (zh, en) in enumerate([('感知','PERCEPTION'), ('认知','COGNITION'), ('决策','DECISION'), ('行为','ACTION')]):
    x = 83+i*195
    rect(x, 549, 7, 7, ink, 1)
    for j, glyph in enumerate(zh):
        text(glyph, x+32*j, 581, 24, 'zh', width=24)
    text(en, x, 625, 13, 'mono', fog, spacing=1.07)
    if i != 3:
        stroke([(x+139, 587), (x+146, 594), (x+139, 601)], 2.1, fog)
rect(83, 802, 65, 38, ink)
text('01', 103, 812, 18, 'bold', yellow)
text('视觉引导抓取', 167, 808, 24, 'zh', width=164)
text('VISUALLY GUIDED GRASPING', 355, 814, 15, 'mono', fog, spacing=1.07)
rect(83, 866, 605, 1, fog)
for i, key in enumerate(anchors):
    x = 83+i*135
    text(key, x, 894, 25, 'bold')
    if i < 4:
        stroke([(x+83, 906), (x+113, 906)], 2.4, ink)
        shape([(x+108, 899), (x+119, 906), (x+108, 913)], ink)
for x,y in [(40,39),(40,959),(1960,39),(1960,959),(899,39),(899,959)]:
    rect(x-8, y-1, 16, 2, ink)
    rect(x-1, y-8, 2, 16, ink)
text('FIG. 01', 1824, 78, 15, mat=fog)
for i in range(56):
    y = 212 + 10*i
    size = 16 if i%5 == 0 else 6
    rect(1956-size, y, size, 1.35, fog)

group = collection('05   /   Projected nodes')
layout = {
    'V1': (1795, 554, 65), 'V3A': (1788, 285, 84), 'aIPS': (1518, 107, 90),
    'PMv': (925, 289, 88), 'M1': (1103, 114, 68)
}
points = list(map(xy, anchors.values()))
for (p, q), lift in zip(zip(points, points[1:]), [14, 56, 41, 75]):
    a, b = V(p), V(q)
    normal = (b-a).orthogonal().normalized()
    if normal[1] > 0:
        normal.negate()
    peak = .5*(a+b) + normal*lift
    path = [(1-t)**2*a + 2*t*(1-t)*peak + t*t*b for t in np.linspace(0, 1, 32)]
    stroke(path, 6, ink, 1)
    stroke(path, 3.2, yellow, 2)
for name, anchor in anchors.items():
    x, y = xy(anchor)
    tx, ty, width = layout[name]
    end = tx if x < tx else tx+width
    side = 1 if x < tx else -1
    wire = [(x,y), (end-25*side, ty+20), (end, ty+20)]
    stroke(wire, 3, paper, 3)
    stroke(wire, 1.5, ink, 4)
    rect(tx, ty, width, 40, ink, 5)
    rect(tx-6 if side==-1 else tx+width, ty, 6, 40, yellow, 6)
    text(name, tx+15, ty+10, 20, 'bold', paper, width=width-30)
for name, anchor in anchors.items():
    x, y = xy(anchor)
    for i in range(4):
        a = .5*pi*i
        stroke([(x+r*cos(a), y+r*sin(a)) for r in [12, 20]], 1.7, ink, 5)
    for l, (r, col) in enumerate([(13, paper), (11, ink), (6, yellow)]):
        disk(x, y, r, col, 5+l)

bpy.context.view_layer.update()
if not opts.draft:
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.clip_end = 5000
            space.region_3d.view_perspective = 'CAMERA'
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
    scene.render.filepath = '//neurarium.png'
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Neurarium.blend'), compress=True)
    scene.render.filepath = str(OUT / 'neurarium.png')
bpy.ops.render.render(write_still=True)
