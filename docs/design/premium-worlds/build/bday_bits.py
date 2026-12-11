import bpy, bmesh, math, sys, random
sys.path.insert(0, "/private/tmp/claude-501/s/183198826397/scratchpad/th")
from bl_common import *
from mathutils import Vector
mode = sys.argv[sys.argv.index("--") + 1]; out = sys.argv[sys.argv.index("--") + 2]
random.seed(7)
def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((x+0.055)/1.055)**2.4 if x>0.04045 else x/12.92 for x in c)
def foil(name,col,rough=0.34):
    m=principled(name,col,rough=rough,metal=1.0); bump_noise(m,scale=22,strength=0.25,detail=4,distortion=0.8); return m
def satin(name,col):
    m=principled(name,col,rough=0.32,sheen=0.6,spec=0.7)
    p=m.node_tree.nodes["Principled BSDF"]; p.inputs["Anisotropic"].default_value=0.8
    return m
if mode=="confetti":
    sc=reset(res=(1200,900),samples=96,hdr_strength=1.1,hdr_rot=1.2)
    cols=[foil("g",srgb("#e8b75f")),foil("r",srgb("#e5a48c")),principled("blush",srgb("#efaab0"),rough=0.45,sheen=0.3),principled("teal",srgb("#2a7a73"),rough=0.4),foil("c",srgb("#f2e6cf"),0.18),principled("coral",srgb("#e0603f"),rough=0.45)]
    # 4x3 grid, cell 1.0
    k=0
    for row in range(3):
        for col in range(4):
            shape=["rect","circle","rect","tri"][(k)%4] if k<12 else "rect"
            bpy.ops.mesh.primitive_grid_add(x_subdivisions=110,y_subdivisions=110,size=0.6)
            o=bpy.context.active_object
            bm=bmesh.new(); bm.from_mesh(o.data)
            def keep(v):
                x,y=v.co.x,v.co.y
                if shape=="circle": return x*x+y*y<=0.26**2
                if shape=="tri": return y>-0.2 and abs(x)<=(0.28-(y+0.2)*0.55)
                return abs(x)<=0.08 and abs(y)<=0.27
            bmesh.ops.delete(bm,geom=[v for v in bm.verts if not keep(v)],context="VERTS")
            bm.to_mesh(o.data); bm.free()
            sol=o.modifiers.new("so","SOLIDIFY"); sol.thickness=0.003
            # crumple: subdivide + displace
            tex=bpy.data.textures.new(f"t{k}","CLOUDS"); tex.noise_scale=0.9
            d=o.modifiers.new("d","DISPLACE"); d.texture=tex; d.strength=0.012
            bd=o.modifiers.new("b","SIMPLE_DEFORM"); bd.deform_method="BEND"; bd.angle=random.uniform(-0.9,0.9); bd.deform_axis="X"
            o.location=(col-1.5, 0, 1.0-row)
            o.rotation_euler=(random.uniform(1.25,1.85),random.uniform(-0.35,0.35),random.uniform(0,6.28))
            o.data.materials.append(cols[k%len(cols)])
            shade_smooth(o); k+=1
    camera((0,-12,0),(0,0,0),ortho=4.0)
    area_light((-3,-4,4),(0,0,0),power=900,size=4)
elif mode in ("streamer","curls"):
    sc=reset(res=(1400,500) if mode=="streamer" else (1000,1000),samples=128,hdr_strength=1.0,hdr_rot=2.0)
    def ribbon(pts,width,mat,tw=0.0):
        cu=bpy.data.curves.new("r","CURVE"); cu.dimensions="3D"; cu.extrude=width; cu.twist_mode="MINIMUM"
        sp=cu.splines.new("BEZIER"); sp.bezier_points.add(len(pts)-1)
        for i,p in enumerate(sp.bezier_points):
            p.co=pts[i]; p.handle_left_type=p.handle_right_type="AUTO"; p.tilt=tw*i
        ob=link(bpy.data.objects.new("r",cu)); ob.data.materials.append(mat)
        s=ob.modifiers.new("so","SOLIDIFY"); s.thickness=0.004
        return ob
    gold=satin("gold",srgb("#e4b25c")); blush=satin("blush",srgb("#eeaab0")); teal=satin("teal",srgb("#1f6863"))
    if mode=="streamer":
        pts=[Vector((x*0.5-3.4, math.sin(x*0.9)*0.25, math.sin(x*0.75)*0.55)) for x in range(15)]
        ribbon(pts,0.18,gold,tw=0.35)
        pts=[Vector((x*0.5-3.2, 0.3+math.sin(x*0.8+1)*0.2, -0.15+math.sin(x*0.7+2)*0.45)) for x in range(14)]
        ribbon(pts,0.09,blush,tw=-0.3)
        camera((0,-9,0),(0,0,0),lens=52)
    else:
        for j,(m,cx,cz,r0,turns) in enumerate([(gold,-0.55,0.25,0.16,5.5),(blush,0.25,0.0,0.13,6),(teal,0.85,0.35,0.12,4.5)]):
            pts=[]
            n=int(turns*10)
            for i in range(n):
                a=i/10*2*math.pi; r=r0*(1-0.25*i/n)
                pts.append(Vector((cx+r*math.cos(a), r*math.sin(a), cz+0.9-i*0.055)))
            ribbon(pts,0.07,m,tw=0.0)
        camera((0,-6,0),(0.1,0,-0.4),lens=50)
    area_light((-3,-5,4),(0,0,0),power=1200,size=4,color=(1,0.95,0.88))
render(out)
