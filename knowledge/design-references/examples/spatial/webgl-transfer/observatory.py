"""Night Meridian | large editable connected observatory transfer fixture."""
import argparse
import importlib.util
import json
import math
from pathlib import Path
import random
import sys
import bpy
from mathutils import Vector

sys.dont_write_bytecode=True
ASSETS=Path(__file__).resolve().parents[2]/'asset-craft'
sys.path.insert(0,str(ASSETS))
from profile_study import lathe,rod
from mechanical_profiles import sheet_profile
spec=importlib.util.spec_from_file_location('tide_archive',ASSETS/'tide-archive.py')
tide=importlib.util.module_from_spec(spec)
spec.loader.exec_module(tide)


def packed_finish(mat,base,seed):
    """Object-scale colour and tangent-space subtle linear tooling; no input assets."""
    n=256
    rng=random.Random(seed)
    color=bpy.data.images.new(mat.name+' colour',n,n,alpha=False)
    normal=bpy.data.images.new(mat.name+' normal',n,n,alpha=False)
    normal.colorspace_settings.name='Non-Color'
    c,b=[],[]
    for y in range(n):
        grain=.013*math.sin(y*.34)+.009*math.sin(y*.87)
        slope=.048*math.cos(y*.34)+.021*math.cos(y*.87)
        for x in range(n):
            stain=.024*math.sin(x*.059+y*.083)*math.sin(y*.051)
            fuzz=rng.uniform(-.015,.015)
            c.extend(tuple(max(0,min(1,k+grain+stain+fuzz)) for k in base)+(1,))
            b.extend((.5,.5+slope+fuzz,.998,1))
    tree=mat.node_tree
    pbr=tree.nodes.get('Principled BSDF')
    norm=tree.nodes.new('ShaderNodeNormalMap')
    norm.inputs['Strength'].default_value=.27
    for im,px in ((color,c),(normal,b)):
        im.pixels.foreach_set(px)
        im.update()
        im.pack()
        node=tree.nodes.new('ShaderNodeTexImage')
        node.image=im
        if im==color:
            tree.links.new(node.outputs['Color'],pbr.inputs['Base Color'])
        else:
            tree.links.new(node.outputs['Color'],norm.inputs['Color'])
    tree.links.new(norm.outputs['Normal'],pbr.inputs['Normal'])


def build(*, dense=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.name='Night Meridian | optical observatory and service wing'
    s.render.engine='CYCLES'
    s.cycles.samples=24
    s.cycles.use_denoising=True
    s.render.resolution_x,s.render.resolution_y=1440,900
    s.view_settings.view_transform='AgX'
    s.world=bpy.data.worlds.new('Night blue atmospheric fill')
    s.world.use_nodes=True
    b=s.world.node_tree.nodes.get('Background')
    b.inputs[0].default_value=(.24,.32,.49,1)
    b.inputs[1].default_value=.28
    defs={
        'lime':((.54,.48,.37),.72,0),'mortar':((.29,.29,.26),.8,0),
        'iron':((.046,.075,.09),.38,.54),'blue':((.055,.15,.23),.43,.2),
        'pine':((.36,.205,.102),.59,0),'clay':((.36,.105,.061),.62,0),
        'teal':((.062,.205,.16),.45,.24),'light':((.57,.72,.93),.48,0),
        'brass':((.63,.37,.11),.26,.78),'paper':((.83,.72,.49),.79,0),
        'black':((.030,.029,.026),.77,0),'red':((.56,.075,.036),.48,.13),
        'lens':((.09,.26,.42),.19,.66),'rubber':((.025,.032,.029),.71,0),
    }
    mats={k:tide.material(k,v[0],v[1],v[2],.70 if k=='light' else 0) for k,v in defs.items()}
    packed_finish(mats['pine'],(.51,.32,.16),49)
    packed_finish(mats['mortar'],(.46,.45,.41),12)
    for name in ('pine','mortar'):
        mats[name]['dwa_ktx']=True
        mats[name]['dwa_ktx_quality']=90
    floors={
        'chart-hall':(-7,1,'Chart Hall','clay'),
        'meridian':(0,1,'Meridian','teal'),
        'plate-lab':(7,1,'Plate Lab','blue'),
        'specimen':(-7,8,'Specimens','blue'),
        'lantern-court':(0,8,'Lantern Court','clay'),
        'instrument-bay':(7,8,'Instrument Bay','teal'),
    }
    collections={}
    groups={}
    prototypes={}

    for zone,(x,y,title,finish) in floors.items():
        coll=bpy.data.collections.new(title)
        s.collection.children.link(coll)
        collections[zone]=coll
        p=bpy.data.objects.new(title+' / shared inert details',None)
        coll.objects.link(p)
        p['dwa_batch_zone']=True
        p['dwa_zone']=zone
        groups[zone]=p

    def put(o,z,role=None,repeat=False):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        collections[z].objects.link(o)
        o['dwa_zone']=z
        if role:
            o['dwa_role']=role
        if repeat:
            o['dwa_instance']=True
            o.parent=groups[z]
        return o

    def uv_metric(o):
        data=o.data
        uv=data.uv_layers.active.data
        for poly in data.polygons:
            axis=max(range(3),key=lambda q: abs(poly.normal[q]))
            aa,bb=((1,2),(0,2),(0,1))[axis]
            for i in poly.loop_indices:
                p=data.vertices[data.loops[i].vertex_index].co
                uv[i].uv=((p[aa]+o.location[aa])*.68,(p[bb]+o.location[bb])*.68)

    def box(z,name,loc,dimensions,mat,static=False,edge=.015):
        o=tide.solid(name,None,loc,dimensions,mats[mat],edge)
        if mat in {'pine','mortar'}:
            uv_metric(o)
        return put(o,z,'static' if static else None)

    def prop(z,name,loc,dimensions,finish,edge=.010):
        k=(tuple(dimensions),finish,edge)
        if k not in prototypes:
            o=tide.solid(name,None,loc,dimensions,mats[finish],edge)
            dg=bpy.context.evaluated_depsgraph_get()
            old=o.data
            new=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
            o.modifiers.clear()
            o.data=new
            if old.users==0:
                bpy.data.meshes.remove(old)
            prototypes[k]=o
        else:
            o=prototypes[k].copy()
            o.name=name
            o.location=loc
        return put(o,z,repeat=True)

    def art(z,name,geo,mat,loc,parent=None):
        return put(tide.mesh(name,geo,mats[mat],parent,loc),z)

    def words(z,name,body,p,size,mat='paper',upright=True):
        data=bpy.data.curves.new(name,'FONT')
        data.body,data.size,data.extrude=body,size,.001
        o=bpy.data.objects.new(name,data)
        o.location=p
        if upright:
            o.rotation_euler.x=math.pi/2
        data.materials.append(mats[mat])
        return put(o,z)

    def portal(z,x,y,title):
        # Wide cut-through, deep rectangular jambs, twin skewbacks and a lintel.
        for dx in (-2.34,2.34):
            box(z,'Deep channel jamb',(x+dx,y,1.56),(2.32,.42,3.12),'lime')
            box(z,'Padded plinth foot',(x+math.copysign(1.13,dx),y,.065),(.26,.66,.13),'iron')
        box(z,'Load-bearing header',(x,y,3.69),(6.99,.43,1.15),'lime')
        box(z,'Channel passage lined head',(x,y,3.13),(2.33,.58,.13),'pine')
        box(z,'Set-in threshold',(x,y,.021),(2.15,.85,.042),'iron')
        words(z,'Recess route marker',title,(x-1.11,y-.245,3.27),.16,'iron')

    for zone,(x,y,title,finish) in floors.items():
        lower=y<5
        length=12.1 if lower else 7
        cy=y-2.55 if lower else y
        box(zone,'Monolithic wearing course',(x,cy,-.121),(7,length,.24),'mortar',True)
        box(zone,'Coffered acoustic ceiling',(x,cy,4.35),(7,length,.18),'lime')
        for vx in (-3.38,3.38):
            prop(zone,'Weathered timber side beam',(x+vx,cy,4.15),(.20,length,.23),'pine',.013)
        for i in range(10 if lower else 6):
            yy=(cy-length/2+.68)+i*(length/(10 if lower else 6))
            prop(zone,'Transverse tongue-and-groove ceiling rib',(x,yy,4.12),(6.93,.11,.25),'pine',.010)
        for dx in (-3.48,3.48):
            if dx>0 and x<7: continue
            for dy in (-2.54,2.54):
                box(zone,'Side screen between unobstructed doorways',(x+dx,y+dy,1.58),
                    (.23,1.82,3.16),finish)
            box(zone,'Side screen lintel',(x+dx,y,3.65),(.23,7,1.05),'lime')
        if lower:
            portal(zone,x,4.5,{'chart-hall':'SPECIMEN STORE','meridian':'LANTERN COURT','plate-lab':'INSTRUMENT BAY'}[zone])
        else:
            box(zone,'Back painted masonry',(x,11.44,.80),(6.99,.33,1.60),finish,True)
            box(zone,'Thermal head wall',(x,11.44,4.03),(6.99,.33,.52),'lime',True)
            box(zone,'Daylight behind iron mullions',(x,11.68,2.73),(6.99,.07,2.26),'light',True)
            box(zone,'Broad stone window stool',(x,11.40,1.63),(6.99,.60,.11),'lime')
            for k in range(12):
                prop(zone,'Daylight frame mullion',(x-3.24+k*.59,11.32,2.68),(.050,.19,2.08),'iron')
        for k in range(7):
            yy=y-2.80+k*.72
            for dx in (-2.9,2.9):
                prop(zone,'Inset floor wayfinding runner',(x+dx,yy,.002),(.13,.47,.008),finish,.002)
        probe=tide.empty('Reflection Origin' if zone=='meridian' else 'Reflection '+title,None,(x,y,1.75))
        probe['dwa_probe_zone']=zone
        probe['dwa_probe_half_extents']=(3.47,3.46,2.41)
        tide.area('North-facing clerestory fill',(x,y+2.55,3.33),(x,y-.45,1.05),
                  410 if lower else 630,(.68,.78,1),2.6)
        tide.area('Room bounce',(x-1.87,y-.9,3.86),(x+.95,y,1.19),200,(1,.80,.62),2.8)
        shade=(x-.34,y-1.02,2.98)
        art(zone,'Original spun pendant',lathe(((.04,.17),(.11,.17),(.38,-.095),(.36,-.105),(.093,.155),(.04,.155))),
            'brass',shade)
        art(zone,'Seated pendant raceway',rod((0,0,.17),(0,0,1.28),.012),'iron',shade)
        lamp_data=bpy.data.lights.new('Night work pool','SPOT')
        lamp_data.energy,lamp_data.color=85,(1,.62,.34)
        lamp_data.spot_size,lamp_data.spot_blend=1.35,.72
        lamp_data.use_custom_distance=True
        lamp_data.cutoff_distance=5.0
        lamp=tide.aimed('Night work pool',lamp_data,(shade[0],shade[1],shade[2]-.13),(x,y+.22,.70))
        put(lamp,zone,'dynamic')
        if zone in {'meridian','plate-lab'}:
            lamp['dwa_shadow']=True

    # Functionally distinct surroundings, same formal vocabulary. Reuse shelving
    # joints and fasteners while changing purposes and arrangement.
    for z in ('chart-hall','specimen','instrument-bay'):
        x,y,_title,_finish=floors[z]
        for i in range(4):
            sx=x-2.36+i*1.52
            box(z,'Folio bank back and top',(sx,y+2.53,1.13),(1.41,.42,2.26),'iron')
            for row in range(6):
                zz=.17+.33*row
                prop(z,'Folio bank shelf',(sx,y+2.25,zz-.025),(1.32,.50,.048),'pine')
                for j in range(10):
                    tint=('paper','teal','blue','clay')[(j*19+row*7+3*i)%4]
                    h=(.19,.233,.26)[(j+2*row+i)%3]
                    prop(z,'Interchangeable carton',(sx-.57+j*.125,y+2.19,zz+h/2),(.111,.32,h),tint,.008)
    # Rear technical rooms expose hundreds of physical rack bins and separate
    # compartments; test count is in authored objects, not accidental duplicates.
    for z in ('specimen','instrument-bay'):
        x,y,_t,_f=floors[z]
        for side in (-1,1):
            for bank in range(3):
                yy=y-1.88+bank*1.14
                xx=x+side*2.88
                box(z,'Side sample cabinet housing',(xx,yy,.98),(.42,1.10,1.96),'iron')
                for row in range(6):
                    zz=.21+row*.268
                    prop(z,'Sample cabinet folder rail',(xx-side*.252,yy,zz-.025),(.22,1.05,.043),'pine')
                    for j in range(12):
                        pos=(xx-side*.24,yy-.471+.085*j,zz+.088)
                        prop(z,'Glass negative package',pos,(.37,.074,.176),
                             ('paper','clay','teal','blue')[(j+row*2+bank+side)%4],.006)
    for z in ('chart-hall','lantern-court','specimen'):
        x,y,_t,_f=floors[z]
        for dx in (-2.1,2.1):
            box(z,'Honed backed waiting bench',(x+dx,y+.66,.54),(1.61,.64,.105),'pine',True)
            for off in (-.58,.58):
                prop(z,'Folded bench seat trestle',(x+dx+off,y+.66,.24),(.15,.55,.49),'iron')
    for z in ('lantern-court','instrument-bay'):
        x,y,_t,_f=floors[z]
        for i in range(18):
            prop(z,'Glazed ceramic shoe course',(x-3.04+i*.354,y+3.26,.29),(.34,.18,.43),
                 ('teal','blue','clay')[i%3],.019)
    for z in ('chart-hall','plate-lab','meridian'):
        x,y,title,finish=floors[z]
        box(z,'Vitriol enamel wayfinding plate',(x,y+2.15,3.12),(2.37,.092,.35),finish)
        # Hanging identifiers use two actual yoke straps.
        for dx in (-1.04,1.04):
            prop(z,'Suspended enamel plate yoke',(x+dx,y+2.15,3.69),(.036,.054,1.12),'iron')
        words(z,'Named work area',title.upper(),(x-1.00,y+2.095,3.02),.187)

    def pivot(z,name,stable_id,loc,axis,poses):
        o=put(tide.empty(name,None,loc),z,'dynamic')
        o['dwa_interact']=True
        o['dwa_id']=stable_id
        o['dwa_turn_axis']=axis
        component=max(range(3),key=lambda i:abs(axis[i]))
        for frame,value in poses:
            o.rotation_euler[component]=value
            o.keyframe_insert(data_path='rotation_euler',index=component,frame=frame)
        o.animation_data.action.name=name+' movement'
        return o

    mer='meridian'
    base=box(mer,'Stone telescope raft',(0,-.52,.17),(2.68,1.63,.34),'mortar',True,.049)
    box(mer,'Weighted observatory pier',(0,-.52,.71),(1.47,1.04,.74),'teal',True,.087)
    box(mer,'Machined telescope support plate',(0,-.52,1.13),(1.86,.94,.13),'iron',True,.033)
    for x in (-.67,.67):
        box(mer,'Telescope bearing pillow',(x,-.52,1.34),(.37,.45,.41),'brass',edge=.061)
        art(mer,'Elevation plain bearing',lathe(((.105,-.18),(.181,-.18),(.181,.18),(.105,.18)),axis=(1,0,0)),
            'iron',(x,-.52,1.55))
    telescope=pivot(mer,'Refractor altitude','refractor-altitude',(0,-.52,1.55),(1.,0.,0.),
                    ((1,.17),(32,.57),(61,.17)))
    art(mer,'Turned aluminium refractor body',lathe(((0,-.92),(.21,-.92),(.217,-.85),(.173,-.55),
        (.166,.34),(.257,.62),(.276,.88),(.236,.92),(0,.92)),axis=(0,1,0)),'iron',(0,0,0),telescope)
    for y,outer in ((-.79,.232),(.48,.223),(.86,.286)):
        art(mer,'Brass refractor ferrule',lathe(((outer-.037,-.034),(outer,-.034),(outer,.034),
            (outer-.037,.034)),axis=(0,1,0)),'brass',(0,y,0),telescope)
    art(mer,'Recessed cold optical face',lathe(((0,0),(.205,0),(.21,.02),(.12,.044),(0,.052)),axis=(0,1,0)),
        'lens',(0,.899,0),telescope)
    art(mer,'Turned elevation journals',rod((-.87,0,0),(.89,0,0),.099),'brass',(0,0,0),telescope)
    art(mer,'Operator focus dial',lathe(((0,0),(.157,0),(.163,.029),(.145,.07),(0,.07)),axis=(1,0,0)),
        'red',(.90,0,0),telescope)
    for h in range(20):
        a=h*math.tau/20
        art(mer,'Individual grip flute',rod((0,0,0),(.043,0,0),.011),'rubber',
            (.914,.16*math.cos(a),.16*math.sin(a)),telescope)

    lab='plate-lab'
    box(lab,'Plate comparator isolated floor foot',(7,-.12,.18),(2.96,1.66,.36),'iron',True,.055)
    box(lab,'Comparator housing',(7,-.12,.71),(2.79,1.62,.75),'blue',True,.075)
    box(lab,'Timber frame bed',(7,-.12,1.12),(2.91,1.68,.14),'pine',True,.029)
    for x in (6.36,7.64):
        box(lab,'Inclined comparator axle support',(x,-.12,1.36),(.33,.51,.36),'iron',edge=.032)
    wheel=pivot(lab,'Filter wheel index','filter-wheel',(7,-.18,1.84),(0.,1.,0.),((1,0),(32,1.04),(61,2.08)))
    art(lab,'Calibrated wheel raised annular body',lathe(((.085,-.055),(.57,-.055),(.59,-.035),
        (.59,.046),(.55,.078),(.085,.075)),axis=(0,1,0)),'brass',(0,0,0),wheel)
    for i in range(8):
        a=i*math.tau/8
        pos=(.425*math.cos(a),-.065,.425*math.sin(a))
        art(lab,'Replaceable optical filter seat',lathe(((0,-.018),(.097,-.018),(.103,.015),(0,.015)),
            axis=(0,1,0)),('lens','red','teal','paper')[i%4],pos,wheel)
    art(lab,'Filter indexing fixed central spindle',rod((0,-.32,0),(0,.36,0),.083),'iron',(7,-.18,1.84))
    box(lab,'Rear transmission casting seated on comparator bed',(7,.30,1.5275),(.34,.31,.675),'iron',edge=.033)
    words(lab,'Bench label','PLATE COMPARATOR',(6.07,-.94,.76),.13)

    court='lantern-court'
    box(court,'Central reading table slab',(0,7.99,.83),(3.75,1.68,.13),'pine',True,.05)
    for x in (-1.50,1.50):
        box(court,'Slotted reading table leg',(x,7.99,.384),(.35,1.46,.768),'iron')
    for i,x in enumerate((-.90,0,.90)):
        box(court,'Original raised chart folio cradle',(x,7.98,.93),(.68,.81,.065),'teal')
        words(court,'Folio inscription',f'FIELD NOTE {i+1}',(x-.25,7.94,.966),.058,'paper',False)
    inb='instrument-bay'
    box(inb,'Instrument console',(7,8,.49),(2.9,1.12,.98),'blue',True,.04)
    box(inb,'Return instrument oak cap',(7,8,1.05),(3,1.21,.14),'pine',True,.035)
    for j in range(7):
        pos=(5.86+j*.38,7.96,1.17)
        art(inb,'Seated turn-by-turn chronometer',
            lathe(((0,0),(.142,0),(.162,.037),(.142,.088),(.12,.096),(0,.096))),'brass',pos)
        words(inb,'Chronometer etched numeral',str(j+1),(pos[0]-.04,pos[1]-.029,1.272),.11,'iron',False)

    # Transparent archival reticle film, attached to the moving filter assembly.
    film=tide.material('Transparent etched filter scale',(.04,.04,.034),.75)
    film.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.99
    pixels=[]
    for y in range(128):
        for x in range(128):
            radius=math.hypot(x-63.5,y-63.5)
            ink=46<radius<48 or (7<radius<53 and (x==63 or y==63))
            pixels.extend((.09,.075,.05,1 if ink else 0))
    image=bpy.data.images.new('Generated etched reticle mask',128,128,alpha=True)
    image.pixels.foreach_set(pixels)
    image.update()
    image.pack()
    tree=film.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    pbr=tree.nodes.get('Principled BSDF')
    tree.links.new(tex.outputs['Color'],pbr.inputs['Base Color'])
    tree.links.new(tex.outputs['Alpha'],pbr.inputs['Alpha'])
    film_mesh=art(lab,'Mounted clear filter reticle',
                  ([(0,-.074,0),(.535,-.074,0),(.535,-.074,.535),(0,-.074,.535)],[(0,1,2,3)]),
                  'paper',(-.267,0,-.267),wheel)
    film_mesh.data.materials[0]=film
    uvs=film_mesh.data.uv_layers.new(name='Reticle alignment')
    for loop,xy in zip(uvs.data,((0,0),(1,0),(1,1),(0,1))):
        loop.uv=xy

    # Authored optical jug shape / same envelope at two densities. Keep the
    # low mesh out of the Blender bake and beauty render.
    for z,label,x,y in (('chart-hall','chart-jug',-8.94,1.66),
                        ('lantern-court','court-jug',1.50,9.78),
                        ('instrument-bay','bay-jug',7.54,10.36)):
        box(z,'Ceramic wick stand',(x,y,.36),(.61,.55,.72),'iron')
        p=put(tide.empty(label+' detailing family',None,(x,y,.72)),z)
        p['dwa_lod']=True
        p['dwa_visibility_inert']=True
        profile=((0,0),(.148,0),(.165,.102),(.135,.236),(.091,.288),
                 (.097,.327),(.077,.338),(.067,.321),(.075,.281),(.089,.223),(.111,.111),(0,.045))
        for level,segs in ((0,64),(1,12)):
            mesh=art(z,'Turned ceramic wick vessel' if level==0 else 'Wick vessel silhouette',
                     lathe(profile,segments=segs),'clay',(0,0,0),p)
            mesh['dwa_lod_level']=level
            if level==1:
                mesh.hide_render=True
    # A fully opaque solid divider supplies a conservative occluder.
    block=box(inb,'Opaque cut-to-size instrument divider',(7.25,8.35,1.15),
              (2.1,.24,2.30),'lime',True,0)
    block.modifiers.clear()
    block['dwa_occluder']=True
    for i in range(3):
        part=box(inb,'Back-room sealed equipment case',(6.63+i*.51,9.42,.235),
                 (.41,.62,.47),'blue')
        part['dwa_visibility_inert']=True
        part['dwa_occludee']=True

    # Continuous brass changes at the rear threshold belong to both rooms,
    # and remain resident independently of the active sector.
    for y in (4.02,4.98):
        strip=tide.solid('Shared threshold brass bedding',None,(0,y,.003),(2.14,.043,.009),mats['brass'],.002)
        strip['dwa_zone']='shared'
    # Two axes overlap at the three-room side passage; adjacent surfaces use
    # the same world-space field instead of hard switching to room assignments.
    for title,pair,axis,band,pos in (
        ('Meridian to Lantern Court','lantern-court,meridian','z',(-4.89,-4.11),(0,4.5,1.63)),
        ('Chart Hall to Specimens','specimen,chart-hall','z',(-4.89,-4.11),(-7,4.5,1.63)),
        ('Specimens to Lantern Court','specimen,lantern-court','x',(-3.90,-3.10),(-3.5,8,1.63)),
        ('Chart Hall to Meridian','chart-hall,meridian','x',(-3.90,-3.10),(-3.5,1,1.63)),
        ('Plate Lab to Instrument Bay','instrument-bay,plate-lab','z',(-4.89,-4.11),(7,4.5,1.63)),
    ):
        doorway=tide.empty(title+' reflection hand-off',None,pos)
        doorway['dwa_probe_between']=pair
        doorway['dwa_probe_axis']=axis
        # Composer WebGL convention maps Blender +Y to -Z.
        doorway['dwa_probe_band']=band

    visible={
        'meridian':('chart-hall','plate-lab','specimen','lantern-court','instrument-bay'),
        'chart-hall':('specimen','meridian'),
        'plate-lab':('instrument-bay',),
        'lantern-court':('specimen','instrument-bay'),
        'instrument-bay':('lantern-court',),
        'specimen':('lantern-court',),
    }
    neighbors={
        'meridian':('chart-hall','plate-lab','lantern-court'),
        'chart-hall':('meridian','specimen'),
        'plate-lab':('meridian','instrument-bay'),
        'lantern-court':('meridian','specimen','instrument-bay'),
        'instrument-bay':('plate-lab','lantern-court'),
        'specimen':('chart-hall','lantern-court'),
    }
    views=(
        ('Work','meridian',(3.17,-10.65,3.67),(0,2.05,1.47),27),
        ('View A','chart-hall',(-7.65,-4.40,2.81),(-7,2.19,1.62),35),
        ('View B','plate-lab',(7.84,-5.7,2.86),(7.13,.45,1.57),48),
        ('View C','lantern-court',(2.54,5.14,2.51),(.91,8.48,1.48),34),
        ('View D','instrument-bay',(7.72,4.74,2.66),(6.96,9.1,1.55),35),
        ('View E','specimen',(-6.19,5.20,2.59),(-7.43,8.99,1.52),37),
    )
    for name,zone,position,aim,focal_length in views:
        camera=tide.camera(name,position,aim,focal_length)
        camera['dwa_view_zone']=zone
        camera['dwa_preview_neighbors']=','.join(neighbors[zone])
        camera['dwa_view_visible']=','.join(visible[zone])
        if name=='Work':
            s.camera=camera
    # Swept corridor, not an interpolation between isolated camera screenshots.
    # Aim across the real divider material and follow the central threshold before settling.
    s["dwa_camera_rails"]=json.dumps([
        {"from":"plate-lab","to":"instrument-bay","seconds":3.4,
         "coverage":["meridian"],
         "waypoints":[{"position":[7.65,-2.4,2.77],"target":[7.04,3.8,1.81]},
                      {"position":[7.0,2.9,2.67],"target":[7.0,8.52,1.96]},
                      {"position":[7.08,4.52,2.59],"target":[7.25,9.0,1.67]}]},
        {"from":"chart-hall","to":"specimen","seconds":3.4,
         "coverage":["plate-lab","instrument-bay"],
         "waypoints":[{"position":[-7.35,-1.7,2.72],"target":[-6.92,4.8,1.74]},
                      {"position":[-7.0,3.08,2.65],"target":[-7.0,8.6,1.90]},
                      {"position":[-6.98,4.53,2.59],"target":[-7.36,9.3,1.72]}]}
    ])
    if dense:
        spec=importlib.util.spec_from_file_location("night_meridian_dense", Path(__file__).with_name("night-meridian-dense.py"))
        study=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(study)
        study.add_dense_assets(s,tide,put,box,words)
    s.frame_start,s.frame_end=1,61
    s.frame_set(1)
    return s


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path,help='New .blend in scratch')
    parser.add_argument("--dense",action="store_true",help="Include the opt-in complex asset and high-resolution texture workload")
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    out=args.out.resolve()
    if out.exists() or out.suffix.lower()!='.blend':
        parser.error('Choose an unused scratch .blend path')
    out.parent.mkdir(parents=True,exist_ok=True)
    scene=build(dense=args.dense)
    meshes=[o for o in scene.objects if o.type=='MESH']
    print(f'Night Meridian: {len(meshes)} meshes; '
          f'{sum(o.get("dwa_role")=="static" for o in meshes)} bake surfaces; '
          f'{sum(bool(o.get("dwa_instance")) for o in meshes)} inert repeat candidates')
    bpy.ops.wm.save_as_mainfile(filepath=str(out))


if __name__=='__main__':
    main()
