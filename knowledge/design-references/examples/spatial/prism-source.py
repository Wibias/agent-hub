"""Build the Prism light router as editable geometry; output to a scratch directory."""
import argparse
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

def cli():
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('--compact',action='store_true',help='Shorter asymmetric optical assembly')
    return p.parse_args(sys.argv[sys.argv.index('--')+1:])

args=cli()
args.out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene

def color(h):
    def linear(c):
        return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    return tuple(linear(int(h[i:i+2],16)/255) for i in [0,2,4])

def material(name,h,roughness,metal=0,emission=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    m.diffuse_color=(*color(h),1)
    p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=roughness
    p.inputs['Metallic'].default_value=metal
    p.inputs['Emission Color'].default_value=m.diffuse_color
    p.inputs['Emission Strength'].default_value=emission
    return m

plaster=material('Oyster cement','a9aba0',.85)
alum=material('Anodized champagne','baa077',.36,.74)
iron=material('Graphite powdercoat','27383a',.6,.24)
pitch=material('Graphite painted recess','324543',.9)
oxide=material('Oxide red oxide enamel','aa5131',.48,.21)
jade=material('Glazed petrol','335451',.34,.08)
rubber=material('Elastomer contact pad','232e2e',.9)
glass=material('Frosted opal glass','dcc897',.51,.05,.22)
cabinet=material('Petrol linoleum','577168',.64)
chalk=material('Ivory calibration engraving','e7dfbd',.76)
optic=material('Brushed mirror','a9c1b6',.22,.91)
bronze=material('Oxidized bronze edge','675540',.58,.65)
signal=[material('Receiver lens '+str(i),c,.28,.05,.15) for i,c in enumerate(['e9a47e','dfd794','9ec6b3'])]

def finish(obj,name,m,bevel=.015,role='static'):
    obj.name=name
    obj['dwa_role']=role
    obj.data.materials.append(m)
    if bevel:
        q=obj.modifiers.new('Formed edges','BEVEL')
        q.width=bevel;q.segments=3
        obj.modifiers.new('Machined normals','WEIGHTED_NORMAL')
    return obj

def box(name,loc,dimensions,m,bevel=.018,role='static'):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob=bpy.context.object;ob.dimensions=dimensions
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(ob,name,m,bevel,role)

def cylinder(name,loc,r,depth,m,bevel=.015,role='static',vertices=56):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=loc)
    ob=bpy.context.object
    for p in ob.data.polygons:p.use_smooth=len(p.vertices)==4
    return finish(ob,name,m,bevel,role)

def rod(name,p,q,r,m,role='static'):
    p,q=Vector(p),Vector(q)
    o=cylinder(name,(p+q)*.5,r,(p-q).length,m,r*.24,role,24)
    o.rotation_euler=(q-p).to_track_quat('Z','Y').to_euler()
    return o

def empty(name,loc=(0,0,0),parent=None):
    o=bpy.data.objects.new(name,None)
    scene.collection.objects.link(o);o.parent=parent;o.location=loc
    o.empty_display_size=.065
    return o

def attach(o,parent):
    o.parent=parent
    return o

def rail(name,r0,r1,first,last,z,thick,m,steps=40,role='static'):
    vs=[];fs=[]
    for i in range(steps+1):
        a=first+(last-first)*i/steps
        vs.extend([(-r*math.sin(a),r*math.cos(a),z+h)
                   for h,r in [(-thick,r0),(-thick,r1),(0,r1),(0,r0)]])
    fs.extend([(4*i+j,4*i+(j+1)%4,4*(i+1)+(j+1)%4,4*(i+1)+j)
               for i in range(steps) for j in range(4)])
    fs.extend([(3,2,1,0),tuple(range(len(vs)-4,len(vs)))])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],fs);mesh.update()
    o=bpy.data.objects.new(name,mesh);scene.collection.objects.link(o)
    return finish(o,name,m,.009,role)

def label(name,value,loc,size,m=chalk,wall=False):
    d=bpy.data.curves.new(name,'FONT')
    d.body=value;d.size=size;d.align_x='CENTER';d.extrude=.0015
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o)
    o.location=loc
    if wall:o.rotation_euler.x=math.pi/2
    o.data.materials.append(m)
    # Convert the built-in type to edit-friendly vectors that export as a mesh.
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    bpy.context.object['dwa_role']='static'
    return bpy.context.object

def camera(name,at,to,length):
    d=bpy.data.cameras.new(name);d.lens=length;d.sensor_fit='HORIZONTAL';d.sensor_width=36
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=at
    o.rotation_euler=(Vector(to)-o.location).to_track_quat('-Z','Y').to_euler()
    return o

def light(name,at,to,w,size,h):
    d=bpy.data.lights.new(name,'AREA');d.energy=w;d.shape='DISK';d.size=size;d.color=color(h)
    o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=at
    o.rotation_euler=(Vector(to)-o.location).to_track_quat('-Z','Y').to_euler()
    return o

# Architecture stays subordinate to the instrument: clean bench inset, depth behind it,
# an etched metal datum and oversized window reveal for diffuse side light.
box('Concrete floor',(0,1,-.12),(11,12,.24),plaster)
box('Rear wall',(0,3.8,1.8),(10,.25,3.6),plaster)
box('Retaining kick plate',(0,3.62,.36),(9,.18,.72),jade)
for i in range(8):
    box('Recess ceramic course %02d'%i,(-4.2+i*1.2,3.64,1.38),(1.17,.23,1.2),jade,.022)
box('Recess limestone sill',(0,3.41,2.01),(9.05,.48,.12),plaster,.03)
for i in range(3):
    x=-3.7+i*.49
    box('West glass bay %s'%i,(x,3.61,2.74),(.43,.11,1.34),glass,.02)
box('Rear painted lintel',(0,3.46,3.47),(9.45,.29,.12),iron)
for x in [-2.64,2.64]:
    box('Bench leg / formed steel',(x,.21,.45),(.19,1.97,.91),iron,.037)
    for y in [-.60,1.02]:box('Floor pad',(x,y,.04),(.44,.45,.08),rubber,.019)
box('Bench core',(0,.30,.93),(5.9,3.91,.24),cabinet,.084)
box('Bench warm rim',(0,-1.69,.975),(5.93,.11,.14),alum,.028)
box('Inset instrument deck',(0,.29,1.056),(5.32,3.42,.075),iron,.055)
label('Bench engraving','P R I S M   /   L I G H T   R O U T E R',(0,-1.52,1.053),.115)
label('Rear room engraving','O P T I C A L    B E N C H',(1.26,3.645,2.74),.16,iron,True)

reach=.83 if not args.compact else .64
det=[-.65,0,.65] if not args.compact else [-.77,-.13,.53]
center=(0,-.08,1.16)
root=empty('ControlPivot',center)
root['dwa_control']='selector'
root['dwa_axis']='Y'
root['dwa_detents']=det
root.rotation_euler.z=det[1]
cylinder('Bushing housing',center,.31,.16,alum,.032)
cylinder('Phosphor bronze journal',(0,-.08,1.247),.185,.06,bronze,.013)
cylinder('Spindle working clearance',(0,-.08,1.282),.136,.045,rubber,.005)
g=rail('Slotted aiming race',reach-.09,reach+.092,det[0]-.102,det[-1]+.102,1.185,.105,alum)
g.location.y=-.08
g=rail('Black guide wall',reach+.095,reach+.138,det[0]-.113,det[-1]+.113,1.201,.13,bronze)
g.location.y=-.08
g=rail('Black guide wall inner',reach-.136,reach-.095,det[0]-.113,det[-1]+.113,1.201,.13,bronze)
g.location.y=-.08
for a in [det[0]-.128,det[-1]+.128]:
    x,y=-reach*math.sin(a),reach*math.cos(a)-.08
    stop=box('Hard travel stop',(x,y,1.186),(.195,.12,.19),oxide,.022)
    stop.rotation_euler.z=a
for i,a in enumerate(det):
    x,y=-reach*math.sin(a),reach*math.cos(a)-.08
    cylinder('Spring-detent seat '+str(i),(x,y,1.187),.066,.015,pitch,.004)
    cylinder('Index pip '+str(i),(-(reach+.175)*math.sin(a),(reach+.175)*math.cos(a)-.08,1.104),.037,.018,signal[i],.006)
# Axle, crank and hand grip share one rotation; no independent visual offset.
attach(cylinder('Moving hub',(0,0,.15),.145,.15,jade,.022,'dynamic'),root)
attach(rod('Movable crank',(0,0,.144),(0,reach,.144),.064,alum,'dynamic'),root)
attach(cylinder('Moving guide pin',(0,reach,.082),.042,.16,bronze,.009,'dynamic'),root)
handle=attach(cylinder('Grip',(0,reach,.214),.102,.138,oxide,.026,'dynamic'),root)
handle['dwa_hit']='grip'
for i in range(12):
    a=2*math.pi*i/12
    arg=(.090*math.cos(a),reach+.090*math.sin(a),.219)
    attach(cylinder('Grip forged rib %02d'%i,arg,.018,.105,oxide,.011,'dynamic',12),root)
empty('GripTip',(0,reach,.294),root)

mirror=empty('MirrorPivot',(0,-.08,1.429))
mirror.rotation_euler.z=math.pi/4+det[1]/2
attach(cylinder('Mirror shaft',(0,0,-.08),.043,.18,bronze,.006,'dynamic'),mirror)
o=attach(box('Tipped optic back',(0,0,0),(.39,.094,.28),iron,.024,'dynamic'),mirror)
attach(box('Protected mirror face',(0,-.056,0),(.351,.022,.239),optic,.013,'dynamic'),mirror)
# Source bracket does not intersect the sight line from lamp through mirror to receivers.
box('Collimator support',(-2.01,-.08,1.21),(.39,.53,.26),oxide,.052)
o=cylinder('Collimator brush ring',(-1.77,-.08,1.429),.158,.23,alum,.022);o.rotation_euler.y=math.pi/2
o=cylinder('Collimator lamp face',(-1.63,-.08,1.429),.104,.026,glass,.007);o.rotation_euler.y=math.pi/2
empty('SourcePoint',(-1.609,-.08,1.429))
empty('MirrorPoint',(0,-.08,1.429))
for i,(a,name) in enumerate(zip(det,['A','B','C'])):
    r=1.89+(.12 if args.compact and i==1 else 0)
    x,y=-r*math.sin(a),r*math.cos(a)-.08
    o=box('Receiver foot '+name,(x,y,1.14),(.50,.40,.12),bronze,.034);o.rotation_euler.z=a
    o=box('Receiver body '+name,(x,y,1.314),(.41,.21,.331),jade,.043);o.rotation_euler.z=a
    xx,yy=x+.125*math.sin(a),y-.125*math.cos(a)
    for rad,dist,m,n in [(.127,.008,alum,'flared bezel'),(.088,.027,signal[i],'lens')]:
        p=(xx+dist*math.sin(a),yy-dist*math.cos(a),1.429)
        o=cylinder('Receiver '+name+' '+n,p,rad,.036,m,.008)
        o.rotation_euler=(math.pi/2,0,a)
    empty('Receiver'+name,(xx+.055*math.sin(a),yy-.055*math.cos(a),1.429))
    o=label('Receiver ID '+name,name,(x,y,1.49),.116)
    o.rotation_euler.z=a
# Engraved task geometry: one inlet and three aligned index rows.
for i,(a,name) in enumerate(zip(det,['A','B','C'])):
    for j in range(5):
        d=reach+.31+j*.092
        x1,y1=-d*math.sin(a),d*math.cos(a)-.08
        o=box('Routing datum '+name+str(j),(x1,y1,1.098),(.031,.046,.006),alum,.002)
        o.rotation_euler.z=a
for i in range(12):
    x=-1.42+i*.055
    box('Optical input rule '+str(i),(x,-.08,1.098),(.028,.035,.006),alum,.002)

# Inspection cover pivots over the live grip. It can occlude without changing the product state.
shield=empty('ShieldPivot',(0,-.08+reach+.19,1.545))
top=attach(box('Grip service lid',(0,-.23,.019),(1.32,.48,.085),bronze,.019,'dynamic'),shield)
for x in [-.48,.48]:
    attach(box('Lid embossed warning rib',(x,-.241,.065),(.12,.418,.018),oxide,.009,'dynamic'),shield)
attach(box('Lid hem',(0,-.468,.012),(1.29,.032,.066),alum,.012,'dynamic'),shield)
top['dwa_occluder']=True
attach(rod('Service hinge pin',(-.67,0,0),(.67,0,0),.044,alum,'dynamic'),shield)
for x in [-.57,.57]:
    cylinder('Lid hinge ear',(x,-.08+reach+.19,1.305),.063,.47,bronze,.015)
shield.rotation_euler.x=-3.1

# Same neutral authoring color transform for the matched runtime when supported.
scene.view_settings.view_transform='AgX';scene.view_settings.look='None'
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.24,.32,.34,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.31
scene.camera=camera('Work',(3.66,-6.47,5.51),(.04,.40,1.11),46)
camera('Side',(-4.1,-3.6,3.3),(0,.39,1.22),35)
light('Large north softbox',(-2.8,-1.5,4.2),(0,.3,1),820,3.25,'ffe3b5')
light('Back wall return',(-2.5,3.22,2.8),(0,.3,1.2),225,2.3,'b0e8ed')
fill=light('Bench fill',(2.9,-2.36,3.1),(0,.45,1.19),255,2.0,'f0ffeb')
# A permanent live fill keeps engraved and moving parts legible, without baking the same lamp twice.
fill['dwa_live']=True
fill['dwa_rt_intensity']=70.0
# Live bench spot: localized shadow from the moving crank and service lid.
lamp=light('Bench task spot',(-.95,-.62,2.77),(0,.39,1.11),18,2,'ffd8a6')
lamp.data.type='SPOT'
lamp.data.spot_size=math.radians(65)
lamp.data.spot_blend=.53
lamp.data.shadow_soft_size=.055
lamp['dwa_live']=True
lamp['dwa_shadow']=True
lamp['dwa_shadow_range']=4.0
lamp['dwa_rt_intensity']=7.0
bpy.data.objects['Inset instrument deck']['dwa_lightmap_size']=256
empty('Reflection Origin',(0,.5,1.63))
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(args.out/'prism.blend'))
