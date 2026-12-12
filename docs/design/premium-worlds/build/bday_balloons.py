import bpy, bmesh, math, sys, random
sys.path.insert(0, "/private/tmp/claude-501/s/183198826397/scratchpad/th")
from bl_common import *
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1]
sc = reset(res=(1100, 1300), samples=160, hdr_strength=0.9, hdr_rot=0.6)


def balloon_mesh(name, segs=72, rings=64):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    prof = []
    for i in range(rings + 1):
        t = math.pi * i / rings  # 0 top .. pi bottom
        z = math.cos(t)
        r = math.sin(t)
        if z < 0:
            r *= 1 - 0.42 * (-z) ** 1.8
            z *= 1.22
        r = max(r, 0.0001)
        prof.append((r, z))
    prof.append((0.06, -1.24))
    vs = []
    for (r, z) in prof:
        ring = [bm.verts.new((r * math.cos(2 * math.pi * j / segs), r * math.sin(2 * math.pi * j / segs), z)) for j in range(segs)]
        vs.append(ring)
    for a in range(len(vs) - 1):
        for j in range(segs):
            bm.faces.new((vs[a][j], vs[a][(j + 1) % segs], vs[a + 1][(j + 1) % segs], vs[a + 1][j]))
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    shade_smooth(ob)
    return ob


def knot(parent, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.07, minor_radius=0.035, location=(0, 0, -1.28))
    k = bpy.context.active_object
    k.data.materials.append(mat)
    shade_smooth(k)
    k.parent = parent
    return k


def string(start, end, mat, wav=0.08):
    cu = bpy.data.curves.new("str", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.006
    sp = cu.splines.new("BEZIER")
    n = 8
    sp.bezier_points.add(n - 1)
    for i, p in enumerate(sp.bezier_points):
        f = i / (n - 1)
        pos = Vector(start).lerp(Vector(end), f) + Vector((math.sin(f * 9) * wav, math.cos(f * 7) * wav * 0.5, 0))
        p.co = pos
        p.handle_left_type = p.handle_right_type = "AUTO"
    ob = link(bpy.data.objects.new("str", cu))
    ob.data.materials.append(mat)
    return ob


def latex(name, col, rough=0.28):
    m = principled(name, col, rough=rough, coat=0.55, coat_rough=0.12, sss=0.15, spec=0.6)
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Subsurface Radius"].default_value = (0.4, 0.2, 0.15)
    bump_noise(m, scale=6, strength=0.02)
    return m


def foil(name, col):
    m = principled(name, col, rough=0.21, metal=1.0)
    bump_noise(m, scale=14, strength=0.05, detail=3, distortion=0.4)
    return m


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


mats = [
    latex("coral", srgb("#e2674a")),
    foil("gold", srgb("#e6b45e")),
    latex("blush", srgb("#eeb0b2")),
    latex("teal", srgb("#1f6863"), 0.24),
    latex("cream", srgb("#f6ead6"), 0.3),
    foil("rose", srgb("#e7a58e")),
]
str_mat = principled("string", srgb("#f3e3c4"), rough=0.35, metal=0.6)

# (x, y, z, scale, tilt, mat)
B = [
    (0.15, 0.0, 1.15, 1.0, 0.15, 1),
    (-0.95, 0.4, 0.75, 0.92, -0.22, 0),
    (1.05, 0.5, 0.55, 0.86, 0.3, 2),
    (-0.25, -0.6, -0.15, 0.82, -0.05, 3),
    (0.75, -0.45, -0.55, 0.74, 0.25, 4),
    (-1.15, -0.2, -0.65, 0.7, -0.35, 5),
]
for i, (x, y, z, s, tilt, mi) in enumerate(B):
    b = balloon_mesh(f"b{i}")
    b.data.materials.append(mats[mi])
    b.location = (x, y, z)
    b.scale = (s, s, s * 1.05)
    b.rotation_euler = (0.1 * random.uniform(-1, 1), tilt, random.uniform(0, 6.28))
    knot(b, mats[mi])
    bot = b.matrix_world @ Vector((0, 0, -1.3))
    string(bot, (0.05 + x * 0.15, -0.2, -4.2), str_mat, wav=0.06 + 0.02 * i)

camera((0.0, -9.5, 0.35), (0.0, 0, 0.05), lens=62)
area_light((-4, -5, 5), (0, 0, 0), power=1600, size=4, color=(1, 0.93, 0.85))
area_light((5, -2, 1), (0, 0, 0), power=500, size=5, color=(1, 0.8, 0.7))
render(out)
