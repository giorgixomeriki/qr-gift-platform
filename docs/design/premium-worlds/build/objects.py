import bpy, bmesh, math, sys, random
sys.path.insert(0, "/private/tmp/claude-501/s/183198826397/scratchpad/th")
from bl_common import *
from mathutils import Vector

mode = sys.argv[sys.argv.index("--") + 1]
out = sys.argv[sys.argv.index("--") + 2]
random.seed(5)


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def spark_poly(n=24):
    """QR STARR spark (logo.tsx SPARK_PATH) as a polygon, centred, unit radius."""
    P = [((12, .5), (13.3, 10.7), (23.5, 12)), ((23.5, 12), (13.3, 13.3), (12, 23.5)), ((12, 23.5), (10.7, 13.3), (.5, 12)), ((.5, 12), (10.7, 10.7), (12, .5))]
    pts = []
    for a, c, b in P:
        for i in range(n):
            t = i / n
            x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0]
            y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]
            pts.append(((x - 12) / 11.5, -(y - 12) / 11.5))
    return pts


def prism(name, poly, z0, z1, scale=1.0):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bot = [bm.verts.new((x * scale, y * scale, z0)) for x, y in poly]
    top = [bm.verts.new((x * scale, y * scale, z1)) for x, y in poly]
    bm.faces.new(bot[::-1])
    bm.faces.new(top)
    n = len(poly)
    for i in range(n):
        bm.faces.new((bot[i], bot[(i + 1) % n], top[(i + 1) % n], top[i]))
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new(name, me))


def wax_seal(color_hex, metal=0.0, rough=0.38):
    # an irregular poured blob with a pressed, bevelled disc and the spark in relief
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.0, depth=0.22, location=(0, 0, 0.11))
    blob = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(blob.data)
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x)
        rr = 1 + 0.07 * math.sin(a * 5 + 1) + 0.05 * math.sin(a * 9 + 2) + 0.03 * math.sin(a * 17)
        v.co.x *= rr
        v.co.y *= rr
    bm.to_mesh(blob.data)
    bm.free()
    bv = blob.modifiers.new("bv", "BEVEL")
    bv.width = 0.08
    bv.segments = 6
    sub = blob.modifiers.new("ss", "SUBSURF")
    sub.levels = 2
    # pressed disc: a shallow well with a raised rim
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.74, depth=0.2, location=(0, 0, 0.27))
    well = bpy.context.active_object
    b = blob.modifiers.new("well", "BOOLEAN")
    b.object = well
    b.operation = "DIFFERENCE"
    well.hide_render = True
    star = prism("spark", spark_poly(), 0.15, 0.205, scale=0.5)
    mat = principled("wax", srgb(color_hex), rough=rough, metal=metal, coat=0.25, coat_rough=0.2)
    bump_noise(mat, scale=18, strength=0.06, detail=4)
    for o in (blob, star):
        o.data.materials.append(mat)
        shade_smooth(o)
    bvs = star.modifiers.new("bv", "BEVEL")
    bvs.width = 0.012
    bvs.segments = 3
    # a sprig of laurel pressed round the rim
    for i in range(14):
        a = i / 14 * 2 * math.pi
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.05, location=(0.62 * math.cos(a), 0.62 * math.sin(a), 0.17))
        d = bpy.context.active_object
        d.scale = (1.0, 0.45, 0.35)
        d.rotation_euler = (0, 0, a + 0.6)
        d.data.materials.append(mat)
        shade_smooth(d)
    return blob


def leaf_mesh(name, w=0.5, l=0.55, cup=0.12):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    N, M = 18, 10
    grid = []
    for i in range(N + 1):
        t = i / N
        y = (t - 0.5) * l * 2
        half = w * math.sin(math.pi * t) ** 0.8
        row = []
        for j in range(M + 1):
            s = (j / M - 0.5) * 2
            x = s * half
            z = cup * (s * s) * math.sin(math.pi * t) + 0.04 * math.sin(t * 3)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for i in range(N):
        for j in range(M):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    sol = ob.modifiers.new("so", "SOLIDIFY")
    sol.thickness = 0.008
    shade_smooth(ob)
    return ob


def eucalyptus(stem_len=4.0, pairs=9, seed=1, leaf_hex="#8fa596", stem_hex="#7d5a4c"):
    random.seed(seed)
    leaf = principled("leaf", srgb(leaf_hex), rough=0.5, sheen=0.45, sss=0.05)
    p = leaf.node_tree.nodes["Principled BSDF"]
    p.inputs["Sheen Tint"].default_value = (0.85, 0.92, 0.9, 1)
    bump_noise(leaf, scale=60, strength=0.03)
    stem = principled("stem", srgb(stem_hex), rough=0.6)
    cu = bpy.data.curves.new("stem", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.022
    sp = cu.splines.new("BEZIER")
    n = 6
    sp.bezier_points.add(n - 1)
    pts = []
    for i, bp in enumerate(sp.bezier_points):
        t = i / (n - 1)
        co = Vector((0.35 * math.sin(t * 2.2), 0, -stem_len / 2 + stem_len * t))
        bp.co = co
        bp.handle_left_type = bp.handle_right_type = "AUTO"
        pts.append(co)
    so = link(bpy.data.objects.new("stem", cu))
    so.data.materials.append(stem)
    for k in range(pairs):
        t = 0.08 + 0.9 * k / pairs
        base = Vector((0.35 * math.sin(t * 2.2), 0, -stem_len / 2 + stem_len * t))
        size = 0.95 - 0.55 * t
        for side in (-1, 1):
            lf = leaf_mesh("lf", w=0.42 * size, l=0.44 * size, cup=0.1)
            lf.data.materials.append(leaf)
            ang = math.radians(random.uniform(48, 72))
            lf.rotation_euler = (math.radians(90 + random.uniform(-28, 28)), side * ang, random.uniform(-0.25, 0.25))
            lf.location = base + Vector((side * 0.42 * size * math.sin(ang), random.uniform(-0.05, 0.05), 0.42 * size * math.cos(ang)))
    return so


def pearl_strand(n=34, r=0.11):
    m = principled("pearl", srgb("#f3ede2"), rough=0.16, coat=1.0, coat_rough=0.05, sss=0.25, spec=0.6)
    p = m.node_tree.nodes["Principled BSDF"]
    try:
        p.inputs["Thin Film Thickness"].default_value = 420
        p.inputs["Thin Film IOR"].default_value = 1.4
    except Exception:
        pass
    for i in range(n):
        t = i / (n - 1)
        x = -2.4 + 4.8 * t
        y = 0.55 * math.sin(t * math.pi * 1.4) + 0.2 * math.sin(t * 7)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=r * random.uniform(0.94, 1.04), location=(x, y, 0))
        o = bpy.context.active_object
        o.data.materials.append(m)
        shade_smooth(o)


def candle():
    wax = principled("wax", srgb("#f4ead8"), rough=0.45, sss=0.6)
    wax.node_tree.nodes["Principled BSDF"].inputs["Subsurface Radius"].default_value = (0.6, 0.35, 0.2)
    brass = principled("brass", srgb("#c9974a"), rough=0.28, metal=1.0)
    bump_noise(brass, scale=30, strength=0.02)
    # lathe brass holder
    prof = [(0.0, 0.0), (1.1, 0.0), (1.12, 0.08), (0.9, 0.16), (0.42, 0.3), (0.28, 0.5), (0.24, 1.6), (0.36, 1.75), (0.22, 1.9), (0.2, 2.6), (0.42, 2.75), (0.55, 2.85), (0.5, 2.95), (0.33, 2.98)]
    me = bpy.data.meshes.new("holder")
    bm = bmesh.new()
    segs = 96
    rings = []
    for r, z in prof:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * j / segs), r * math.sin(2 * math.pi * j / segs), z)) for j in range(segs)])
    for a in range(len(rings) - 1):
        for j in range(segs):
            bm.faces.new((rings[a][j], rings[a][(j + 1) % segs], rings[a + 1][(j + 1) % segs], rings[a + 1][j]))
    bm.to_mesh(me)
    bm.free()
    h = link(bpy.data.objects.new("holder", me))
    h.data.materials.append(brass)
    shade_smooth(h)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.3, depth=2.6, location=(0, 0, 2.95 + 1.3))
    c = bpy.context.active_object
    c.data.materials.append(wax)
    bv = c.modifiers.new("bv", "BEVEL")
    bv.width = 0.05
    bv.segments = 4
    shade_smooth(c)
    # melted top: a slight dish
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.012, depth=0.16, location=(0, 0, 5.62))
    wick = bpy.context.active_object
    wick.data.materials.append(principled("wick", (0.02, 0.015, 0.01), rough=0.9))
    # flame: a teardrop with emission, hot core
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.1, location=(0, 0, 5.82))
    f = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(f.data)
    for v in bm.verts:
        z = v.co.z
        if z > 0:
            v.co.x *= 1 - 0.85 * (z / 0.1) ** 1.3
            v.co.y *= 1 - 0.85 * (z / 0.1) ** 1.3
            v.co.z *= 3.2
    bm.to_mesh(f.data)
    bm.free()
    fm = bpy.data.materials.new("flame")
    fm.use_nodes = True
    nt = fm.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1.0, 0.55, 0.16, 1)
    em.inputs["Strength"].default_value = 40
    nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs[0])
    f.data.materials.append(fm)
    shade_smooth(f)
    l = bpy.data.lights.new("fl", "POINT")
    l.energy = 30
    l.color = (1, 0.6, 0.25)
    l.shadow_soft_size = 0.05
    lo = link(bpy.data.objects.new("fl", l))
    lo.location = (0, 0, 5.95)


def pen():
    brass = principled("brass", srgb("#c79a52"), rough=0.32, metal=1.0)
    p = brass.node_tree.nodes["Principled BSDF"]
    p.inputs["Anisotropic"].default_value = 0.6
    prof = [(0.0, 0.0), (0.02, 0.02), (0.06, 0.25), (0.1, 0.42), (0.1, 3.2), (0.11, 3.25), (0.11, 3.32), (0.1, 3.36), (0.1, 4.6), (0.085, 4.7), (0.0, 4.72)]
    me = bpy.data.meshes.new("pen")
    bm = bmesh.new()
    segs = 64
    rings = []
    for r, z in prof:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * j / segs), r * math.sin(2 * math.pi * j / segs), z)) for j in range(segs)])
    for a in range(len(rings) - 1):
        for j in range(segs):
            bm.faces.new((rings[a][j], rings[a][(j + 1) % segs], rings[a + 1][(j + 1) % segs], rings[a + 1][j]))
    bm.to_mesh(me)
    bm.free()
    o = link(bpy.data.objects.new("pen", me))
    o.data.materials.append(brass)
    shade_smooth(o)
    return o


def silk(color_hex, folds=1.6, amp=0.22, seed=3):
    random.seed(seed)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=300, y_subdivisions=370, size=1)
    g = bpy.context.active_object
    g.scale = (4.0, 5.0, 1)
    bm = bmesh.new()
    bm.from_mesh(g.data)
    ph = [random.uniform(0, 6.28) for _ in range(6)]
    for v in bm.verts:
        x, y = v.co.x * 4.0, v.co.y * 5.0
        u = x * 0.82 + y * 0.57
        w = -x * 0.57 + y * 0.82
        z = 0.34 * math.sin(u * 1.25 + 0.25 * math.sin(w * 0.8 + ph[1]) + ph[0])
        z += 0.17 * math.sin(u * 2.9 + 0.5 * math.sin(w * 0.6 + ph[2]) + ph[3])
        z += 0.06 * math.sin(u * 6.1 + w * 0.35 + ph[4])
        z *= 0.75 + 0.25 * math.sin(w * 0.5 + ph[5])
        v.co.z = z
    bm.to_mesh(g.data)
    bm.free()
    shade_smooth(g)
    m = principled("silk", srgb(color_hex), rough=0.3, sheen=0.8, spec=0.6)
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Sheen Roughness"].default_value = 0.35
    g.data.materials.append(m)


if mode == "seal-gold":
    reset(res=(800, 800), samples=128, hdr_strength=0.9, hdr_rot=0.8)
    wax_seal("#c9a052", metal=0.85, rough=0.3)
    camera((0, -0.4, 6), (0, 0, 0), ortho=2.6)
    area_light((-3, -3, 5), (0, 0, 0), power=700, size=3, color=(1, 0.95, 0.88))
elif mode in ("euc-elegant", "euc-wedding"):
    reset(res=(700, 1400), samples=128, hdr_strength=1.0, hdr_rot=0.3)
    if mode == "euc-elegant":
        eucalyptus(seed=2, leaf_hex="#5d7a70")
    else:
        eucalyptus(seed=4, leaf_hex="#7b9688", pairs=10)
    camera((0, -10, 0.2), (0, 0, 0.1), lens=55)
    area_light((-3, -5, 4), (0, 0, 0), power=900, size=4, color=(1, 0.97, 0.92))
elif mode == "pearls":
    reset(res=(1400, 600), samples=160, hdr_strength=1.1, hdr_rot=1.0)
    pearl_strand()
    camera((0, -0.3, 7), (0, 0, 0), ortho=5.4)
    area_light((-3, -3, 6), (0, 0, 0), power=600, size=3)
elif mode == "candle":
    reset(res=(600, 1400), samples=160, hdr_strength=0.45, hdr_rot=0.0)
    candle()
    camera((0, -14, 3.2), (0, 0, 3.0), lens=55)
    area_light((-4, -5, 4), (0, 0, 2), power=400, size=4, color=(1, 0.82, 0.62))
elif mode == "pen":
    reset(res=(1400, 300), samples=128, hdr_strength=1.0, hdr_rot=0.5)
    o = pen()
    o.rotation_euler = (0, math.pi / 2, 0)
    o.location = (-2.36, 0, 0)
    camera((0, -0.3, 6), (0, 0, 0), ortho=5.0)
    area_light((-2, -1, 5), (0, 0, 0), power=500, size=2, color=(1, 0.95, 0.85))
elif mode.startswith("silk-"):
    col = {"silk-ivory": "#efe7da", "silk-blush": "#7a2c38", "silk-graphite": "#1d1b1e"}[mode]
    reset(res=(1080, 1350), samples=128, hdr_strength=0.5, hdr_rot=0.4)
    bpy.context.scene.render.film_transparent = False
    silk(col)
    camera((0, 0, 8), (0, 0, 0), ortho=4.0)
    area_light((-6, 4, 2.2), (0, 0, 0), power=1400, size=2, color=(1, 0.96, 0.9))
render(out)
