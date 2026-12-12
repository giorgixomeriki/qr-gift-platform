import bpy, bmesh, math, sys
from mathutils import Vector
argv=sys.argv[sys.argv.index('--')+1:]; out=argv[0]; rotz=float(argv[1])
D='/private/tmp/claude-501/s/341928386986/scratchpad/sakura/bl/'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=96; sc.cycles.use_denoising=True; sc.cycles.device='CPU'
sc.render.film_transparent=True; sc.render.resolution_x=400; sc.render.resolution_y=720
sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0.0
# units: the 40 x 72 lantern box, /10
U=0.1
def lathe(name, prof, segs=96, ribs=0, rib_depth=0.0):
    me=bpy.data.meshes.new(name); bm=bmesh.new()
    rings=[]
    for (r,z) in prof:
        ring=[]
        for i in range(segs):
            a=2*math.pi*i/segs
            ring.append(bm.verts.new((r*math.cos(a), r*math.sin(a), z)))
        rings.append(ring)
    for j in range(len(rings)-1):
        for i in range(segs):
            bm.faces.new((rings[j][i],rings[j][(i+1)%segs],rings[j+1][(i+1)%segs],rings[j+1][i]))
    bm.to_mesh(me); bm.free()
    ob=bpy.data.objects.new(name,me); sc.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth=True
    return ob
# paper body: z from 13 to 58 (top 13 in the box = highest), bulge to half-width 17.2, with rib folds
prof=[]
N=240
for k in range(N+1):
    t=k/N
    z=(72-13)-t*45            # top -> bottom in box coords flipped (z up)
    r=8+9.2*math.sin(t*math.pi)
    folds=0.996+0.004*math.cos(t*math.pi*2*12)   # 11 bamboo rings
    prof.append((r*folds*U, z*U))
body=lathe('paper',prof)
# UVs: cylindrical
me=body.data; uv=me.uv_layers.new()
for poly in me.polygons:
    for li in poly.loop_indices:
        v=me.vertices[me.loops[li].vertex_index].co
        u=(math.atan2(v.y,v.x)/(2*math.pi))%1.0
        uv.data[li].uv=(u,(v.z/U-14)/45)
# fix seam wrap
for poly in me.polygons:
    us=[uv.data[li].uv[0] for li in poly.loop_indices]
    if max(us)-min(us)>0.5:
        for li in poly.loop_indices:
            if uv.data[li].uv[0]<0.5: uv.data[li].uv=(uv.data[li].uv[0]+1,uv.data[li].uv[1])
# paper material: emission glow (brighter where facing the camera) + painted crest + fibre
m=bpy.data.materials.new('paper'); m.use_nodes=True; nt=m.node_tree; ns=nt.nodes; L=nt.links
for n in list(ns): ns.remove(n)
o=ns.new('ShaderNodeOutputMaterial')
lw=ns.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=0.55
ramp=ns.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color=(1.0,0.74,0.40,1); ramp.color_ramp.elements[1].color=(0.62,0.20,0.06,1); ramp.color_ramp.elements[0].position=0.0; ramp.color_ramp.elements[1].position=0.62; e=ramp.color_ramp.elements.new(0.3); e.color=(0.98,0.55,0.22,1)
L.new(lw.outputs['Facing'],ramp.inputs[0])
crest=ns.new('ShaderNodeTexImage'); crest.image=bpy.data.images.load(D+'crest.png'); crest.image.colorspace_settings.name='Non-Color'
fib=ns.new('ShaderNodeTexImage'); fib.image=bpy.data.images.load(D+'fibre2.png'); fib.image.colorspace_settings.name='Non-Color'
mapn=ns.new('ShaderNodeMapping'); tc=ns.new('ShaderNodeTexCoord'); L.new(tc.outputs['UV'],mapn.inputs[0]); mapn.inputs['Location'].default_value=(rotz/360.0,0,0)
L.new(mapn.outputs[0],crest.inputs[0]); L.new(tc.outputs['UV'],fib.inputs[0])
pink=ns.new('ShaderNodeMix'); pink.data_type='RGBA'; pink.inputs['B'].default_value=(0.78,0.16,0.30,1)
L.new(crest.outputs['Color'],pink.inputs['Factor']); L.new(ramp.outputs['Color'],pink.inputs['A'])
fm=ns.new('ShaderNodeMath'); fm.operation='MULTIPLY_ADD'; fm.inputs[1].default_value=1.0; fm.inputs[2].default_value=0.0
L.new(fib.outputs['Color'],fm.inputs[0])
em=ns.new('ShaderNodeEmission'); L.new(pink.outputs['Result'],em.inputs['Color'])
st=ns.new('ShaderNodeMath'); st.operation='MULTIPLY'; st.inputs[1].default_value=1.05; L.new(fm.outputs[0],st.inputs[0]); L.new(st.outputs[0],em.inputs['Strength'])
tr=ns.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value=(1,0.85,0.65,1)
add=ns.new('ShaderNodeAddShader'); L.new(em.outputs[0],add.inputs[0]); L.new(tr.outputs[0],add.inputs[1])
L.new(add.outputs[0],o.inputs['Surface'])
body.data.materials.append(m)
# lacquer caps + gold rims
def cyl(name,r,z0,z1,mat):
    prof=[(0,z1*U),(r*U,z1*U),(r*U,z0*U),(0,z0*U)]
    ob=lathe(name,[(r*U*0.9,z1*U+0.02*U),(r*U,z1*U),(r*U,z0*U),(r*U*0.9,z0*U-0.02*U)],segs=96)
    ob.data.materials.append(mat); return ob
lac=bpy.data.materials.new('lacquer'); lac.use_nodes=True; b=lac.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(0.02,0.018,0.03,1); b.inputs['Roughness'].default_value=0.22; b.inputs['Coat Weight'].default_value=1.0
gold=bpy.data.materials.new('gold'); gold.use_nodes=True; g=gold.node_tree.nodes['Principled BSDF']; g.inputs['Base Color'].default_value=(0.95,0.72,0.38,1); g.inputs['Metallic'].default_value=1; g.inputs['Roughness'].default_value=0.28
cyl('capT',9.2,72-13.6,72-9,lac); cyl('rimT',9.35,72-13.9,72-12.9,gold)
cyl('capB',9.2,72-61.6,72-57.4,lac); cyl('rimB',9.35,72-58.4,72-57.4,gold)
# caps' flat discs
for zc in (72-9,72-61.6):
    bpy.ops.mesh.primitive_circle_add(vertices=96,radius=9.2*U,fill_type='NGON',location=(0,0,zc*U)); bpy.context.object.data.materials.append(lac)
# tassel cord + tassel
c=lathe('cord',[(0.35*U,(72-61.6)*U),(0.35*U,(72-64.5)*U)],segs=24); c.data.materials.append(gold)
tas=bpy.data.materials.new('tassel'); tas.use_nodes=True; t=tas.node_tree.nodes['Principled BSDF']; t.inputs['Base Color'].default_value=(0.62,0.13,0.22,1); t.inputs['Roughness'].default_value=0.55; t.inputs['Sheen Weight'].default_value=0.6
tp=[(1.0*U,(72-64.4)*U),(1.9*U,(72-65.4)*U),(2.6*U,(72-71.6)*U),(0.2*U,(72-72)*U)]
tt=lathe('tassel',tp,segs=48); tt.data.materials.append(tas)
# inner bulb light so caps get warm bounce
bpy.ops.object.light_add(type='POINT',location=(0,0,(72-35)*U)); bpy.context.object.data.energy=40; bpy.context.object.data.color=(1,0.7,0.4); bpy.context.object.data.shadow_soft_size=0.3
# soft key from front-left (dusk sky) for the caps' highlights
bpy.ops.object.light_add(type='AREA',location=(-3,-5,8)); k=bpy.context.object; k.data.energy=320; k.data.size=4; k.data.color=(0.9,0.75,0.95)
k.rotation_euler=(math.radians(55),0,math.radians(-30))
# camera: orthographic box 40 x 72
bpy.ops.object.camera_add(location=(0,-20,36*U)); cam=bpy.context.object; cam.rotation_euler=(math.radians(90),0,0)
cam.data.type='ORTHO'; cam.data.ortho_scale=72*U; sc.camera=cam
for ob in sc.objects:
    if ob.type=='MESH': ob.rotation_euler[2]=math.radians(rotz)
sc.render.filepath=out
bpy.ops.render.render(write_still=True)
