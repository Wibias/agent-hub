"""Fathom Archive: a three-zone editable Blender throughput/transfer fixture."""
import argparse
import importlib.util
import math
import random
from pathlib import Path
import sys
import bpy

sys.dont_write_bytecode = True
ASSETS = Path(__file__).resolve().parents[2] / 'asset-craft'
sys.path.insert(0,str(ASSETS))
from profile_study import lathe, rod
from mechanical_profiles import sheet_profile
spec = importlib.util.spec_from_file_location('tide_archive',ASSETS/'tide-archive.py')
tide = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tide)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.name='Fathom Archive | three occupied bays'
    s.render.engine='CYCLES'
    s.cycles.samples=24
    s.cycles.use_denoising=True
    s.render.resolution_x,s.render.resolution_y=1440,900
    s.view_settings.view_transform='AgX'
    s.world=bpy.data.worlds.new('Overcast harbour sky')
    s.world.use_nodes=True
    bg=s.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value=(.29,.43,.58,1)
    bg.inputs[1].default_value=.35
    palette={
        'lime':tide.material('Limewashed ochre plaster',(.56,.48,.34),.75),
        'floor':tide.material('Salt-grey terrazzo',(.27,.29,.26),.65),
        'black':tide.material('Blued structural steel',(.05,.074,.082),.42,.5),
        'teal':tide.material('Deep petrol enamel',(.045,.15,.17),.43,.2),
        'sea':tide.material('Water green ceramic',(.15,.31,.25),.42,.1),
        'clay':tide.material('Lead-free fired scarlet clay',(.38,.095,.050),.56),
        'oak':tide.material('Quarter-cut tawny oak',(.37,.19,.076),.61),
        'gold':tide.material('Machine-polished brass',(.63,.39,.126),.26,.78),
        'ink':tide.material('Charcoal printed ink',(.035,.045,.045),.76),
        'paper':tide.material('Chart vellum',(.82,.71,.49),.86),
        'pane':tide.material('High window condenser',(.52,.72,.90),.72,0,1.3),
        'lamp':tide.material('Milk glass below brass hood',(.9,.68,.39),.52,0,2.1),
    }
    # Small, original packed terrazzo atlas. Chips vary in size, colour and
    # position. Per-metre UVs keep chip scale constant across the three bays.
    rng=random.Random(761)
    edge=256
    rgb=[(.44,.46,.43)]*(edge*edge)
    chips=((.58,.57,.53),(.35,.38,.38),(.49,.47,.42),(.57,.53,.42))
    for _ in range(260):
        cx,cy=rng.randrange(edge),rng.randrange(edge)
        r=rng.choices((1,2,3,4),weights=(8,6,3,1),k=1)[0]
        color=rng.choice(chips)
        for dx in range(-r,r+1):
            for dy in range(-r,r+1):
                if dx*dx+dy*dy <= r*r*(.61+.56*rng.random()):
                    rgb[((cy+dy)%edge)*edge+(cx+dx)%edge]=color
    pixels=[]
    for color in rgb:
        v=rng.uniform(-.012,.012)
        pixels.extend((*[c+v for c in color],1))
    texture=bpy.data.images.new('Salt-grey terrazzo grain',edge,edge,alpha=False)
    texture.pixels.foreach_set(pixels)
    texture.update()
    texture.pack()
    tree=palette['floor'].node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=texture
    tree.links.new(tex.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    zones={}
    batches={}
    for name,title in (('chart-stacks','Chart stacks'),('index-station','Index station'),
                       ('observation','Observation')):
        collection=bpy.data.collections.new(title)
        s.collection.children.link(collection)
        zones[name]=collection
        batch=bpy.data.objects.new(f'Editable {name} repeated architecture',None)
        batch['dwa_batch_zone']=True
        batch['dwa_zone']=name
        collection.objects.link(batch)
        batches[name]=batch

    def add_zone(o,zone,role=None,batch=False):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        zones[zone].objects.link(o)
        o['dwa_zone']=zone
        if role:
            o['dwa_role']=role
        if batch:
            o['dwa_instance']=True
            o.parent=batches[zone]
        return o

    def block(name,zone,loc,size,mat,raised=.014,bake=False):
        return add_zone(tide.solid(name,None,loc,size,palette[mat],raised),
                        zone,'static' if bake else None)

    modules={}
    def linked(name,zone,loc,size,finish,raised=.012,yaw=0):
        """One editable source mesh for interchangeable inert architectural parts."""
        key=(tuple(size),finish,raised)
        if key in modules:
            o=modules[key].copy()
            o.data=modules[key].data
            o.name=name
            o.location=loc
        else:
            o=tide.solid(name,None,loc,size,palette[finish],raised)
            # Evaluate the one authored bevel/normal stack once. Export can
            # now reuse exactly one mesh for every linked occurrence.
            bpy.context.view_layer.update()
            dg=bpy.context.evaluated_depsgraph_get()
            old=o.data
            baked=bpy.data.meshes.new_from_object(
                o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg
            )
            baked.name=f'{name} shared evaluated source'
            o.modifiers.clear()
            o.data=baked
            if old.users==0:
                bpy.data.meshes.remove(old)
            modules[key]=o
        o.rotation_euler.z=yaw
        return add_zone(o,zone,batch=True)

    def mesh(name,zone,geometry,mat,loc,parent=None,dynamic=False):
        return add_zone(tide.mesh(name,geometry,palette[mat],parent,loc),zone,
                        'dynamic' if dynamic else None)

    def label(name,zone,body,loc,size,mat='ink',up=False):
        data=bpy.data.curves.new(name,'FONT')
        data.body,data.size,data.extrude=body,size,.0003
        o=bpy.data.objects.new(name,data)
        o.data.materials.append(palette[mat])
        o.location=loc
        if up:
            o.rotation_euler.x=math.pi/2
        return add_zone(o,zone)

    stacks,index,obs=zones
    for name,x,wall,title in ((stacks,-5.7,'teal','01   CHART STACKS'),(index,0,'lime','02   REGISTER'),
                              (obs,5.7,'sea','03   OBSERVATION')):
        slab=block('Continuous terrazzo bay slab',name,(x,-3.69,-.14),(5.7,16.48,.28),'floor',bake=True)
        for loop,uv in zip(slab.data.loops,slab.data.uv_layers.active.data):
            coord=slab.data.vertices[loop.vertex_index].co
            uv.uv=((coord.x+x)*.84,(coord.y+slab.location.y+coord.z)*.84)
        block('Rear masonry lower course',name,(x,4.21,.86),(5.7,.50,1.72),wall,bake=True)
        block('Rear masonry head',name,(x,4.21,4.38),(5.7,.5,.75),'lime',bake=True)
        block('Deep limestone sill',name,(x,4.16,1.77),(5.68,.74,.15),'lime',bake=True)
        block('Inward soffit beam',name,(x,3.98,3.91),(5.7,.92,.19),'lime',bake=True)
        block('Quiet indirect curtain high window',name,(x,4.60,2.93),(5.7,.06,2.35),'pane',bake=True)
        for dx in (-2.62,-1.31,0,1.31,2.62):
            linked('Clerestory modular mullion',name,(x+dx,4.11,2.83),(.061,.16,2.05),'black')
        linked('Clerestory glazing bar',name,(x,4.11,2.29),(5.34,.09,.071),'black')
        block('Wayfinding enamel plaque',name,(x,3.92,1.55),(2.57,.086,.36),'paper',.027)
        label('Relief bay name',name,title,(x-1.10,3.873,1.49),.19,up=True)
        for side in (-1,1):
            # The structural frame connects named bays while preserving one walkable floor.
            if side==1 and name!=obs:
                continue
            linked('I-section pier stem',name,(x+side*2.83,1.82,2.12),(.25,.39,4.24),'black')
            for d in (-.185,.185):
                linked('I-section pier flange',name,(x+side*2.83,1.82+d,2.12),
                       (.47,.081,4.24),'black')
            block('Stone boot around steel pier',name,(x+side*2.83,1.82,.22),(.64,.62,.44),'lime',bake=True)
        block('Front crossbeam',name,(x,1.83,4.18),(5.70,.47,.23),'black',bake=True)
        for dx in (-2.55,-1.70,-.85,0,.85,1.70,2.55):
            linked('Ceiling joist module',name,(x+dx,2.95,4.34),(.12,2.58,.20),'oak')
        for d in range(11):
            linked('Flush navigation terrazzo insert',name,(x-2.58+d*.516,-1.94,.008),
                   (.36,.082,.016),'clay' if name==stacks else 'sea')

    block('Plaster ceiling backed by timber joists',index,(0,-2.36,4.59),(17.36,14.4,.28),'lime')
    block('Deep west end masonry',stacks,(-8.59,1.65,2.35),(.31,5.29,4.70),'teal',bake=True)
    block('Deep east end masonry',obs,(8.59,1.65,2.35),(.31,5.29,4.70),'sea',bake=True)
    # Index station occupies the forward working plane; more private reading bays behind it.
    for i,x in enumerate((-7.55,-5.70,-3.85)):
        block('Chart shelf case',stacks,(x,2.84,.92),(1.54,.48,1.84),'black',.024,True)
        for row in range(5):
            z=.18+row*.315
            linked('Rolled chart shelf tops',stacks,(x,2.54,z-.025),(1.46,.57,.047),'oak')
            for j in range(12):
                h=(.19,.233,.26)[(j+2*row+i)%3]
                tint=('paper','teal','clay','sea')[(j*19+row*7+3*i)%4]
                linked('Bound folio spine',stacks,(x-.64+j*.116,2.44,z+h/2),(.102,.29,h),tint,.008)
    for x in (-7.16,-5.45):
        block('Consultation leaning desk top',stacks,(x,.48,1.04),(1.37,.64,.085),'oak',bake=True)
        for dx in (-.52,.52):
            linked('Consultation desk truss',stacks,(x+dx,.48,.50),(.105,.47,1.0),'black')
        label('Chart under examination',stacks,'ESTUARY / SECTION A',(x-.43,.55,1.087),.065,'gold')
    for x in (4.11,6.11,7.89):
        block('Window bench oak plank',obs,(x,2.84,.55),(1.63,.66,.099),'oak',bake=True)
        for dx in (-.61,.61):
            linked('Formed seat pedestal',obs,(x+dx,2.84,.25),(.117,.55,.50),'black')
        for dx in (-.47,0,.47):
            linked('Observation seat rib',obs,(x+dx,2.84,.43),(.069,.62,.09),'gold')
    for i in range(28):
        x=3.10+i*.18
        linked('Glazed tile at stepped wall base',obs,(x,3.93,.77),(.17,.032,.24),
               'sea' if i%7 else 'clay',.008)
    # Focal instrument, with machined pivots, dimensional brass rim and physically supported base.
    block('Index station terrazzo foot',index,(0,-.40,.11),(3.86,1.55,.22),'floor',.057,True)
    block('Index station powder coated body',index,(0,-.39,.54),(3.72,1.42,.66),'teal',.063,True)
    block('Index station shaped wood fascia',index,(0,-1.09,.53),(3.49,.11,.44),'oak',.061,True)
    block('Index station overhanging slate top',index,(0,-.38,.90),(3.95,1.58,.13),'black',.041,True)
    for i in range(21):
        linked('Brass fascia pin',index,(-1.61+i*.161,-1.16,.54),(.019,.034,.32),'gold',.006)
    for x in (-.76,.76):
        block('Fixed index drum bearing',index,(x,-.40,1.105),(.26,.65,.28),'teal',.034)
        mesh('Fixed brass bearing bush',index,lathe(((.041,-.052),(.085,-.052),(.085,.052),(.041,.052)),axis=(1,0,0)),
             'gold',(x,-.40,1.305))
    drum=add_zone(tide.empty('Indexing drum pivot',None,(0,-.40,1.305)),index,'dynamic')
    drum['dwa_interact']=True
    drum['dwa_turn_axis']=(1.,0.,0.)
    mesh('Chart drum rolled shell',index,lathe(((.043,-.66),(.232,-.66),(.252,-.58),(.252,.58),(.232,.66),(.043,.66)),
         axis=(1,0,0)), 'paper',(0,0,0),drum)
    for x in (-.53,.53):
        mesh('Turning drum brass flange',index,lathe(((.216,-.025),(.258,-.025),(.264,.021),(.218,.021)),axis=(1,0,0)),
             'gold',(x,0,0),drum)
    for k in range(18):
        a=k*math.tau/18
        mark=mesh('Raised dial register tick',index,rod((-.50,0,0),(.50,0,0),.004),'ink',
                  (0,.254*math.cos(a),.254*math.sin(a)),drum)
        mark['graticule_index']=k
    mesh('Ground axle and crank',index,rod((-.88,0,0),(.96,0,0),.034),'gold',(0,0,0),drum)
    grip=mesh('Bent operating handle',index,sheet_profile(((-.078,-.027),(.095,-.027),(.148,.040),
         (.125,.093),(.04,.093),(-.078,.030)),.045),'black',(.96,0,0),drum)
    grip.rotation_euler.y=math.pi/2
    for frame,angle in ((1,0),(26,.91),(53,1.82)):
        drum.rotation_euler.x=angle
        drum.keyframe_insert(data_path='rotation_euler',index=0,frame=frame)
    drum.animation_data.action.name='Register a chart index'
    block('Dry chart sorting tray',index,(1.34,-.53,1.0),(.82,1.0,.068),'oak',.027)
    for d in range(3):
        block('Archived paper slip',index,(1.27+d*.08,-.57,1.039+d*.012),(.38,.60,.011),'paper',.003)
    label('Raised processing desk lettering',index,'FATHOM   /   CHART INDEX',(-.91,-1.16,.77),.127,'paper',up=True)

    for x,color in ((-5.7,(.7,.84,1)),(0,(.72,.87,1)),(5.7,(.66,.86,1))):
        tide.area('Overcast clerestory softbox',(x,4.17,3.34),(x,0,.9),850,color,3.5)
    tide.area('Open room-side bounce',(1,-4.5,4.2),(0,.2,1.05),800,(.97,.78,.56),6.4)
    tide.area('Broad neutral foreground fill',(-5,-4,4.45),(3,2,1),480,(.78,.85,1),4.3)
    for name,x,y,z,feature in ((stacks,-3.52,.65,2.46,False),(obs,3.64,.65,2.46,False),
                               (obs,6.1,.65,2.40,False),(index,0,-.96,2.90,True)):
        mesh('Spun hanging lamp outer shade',name,lathe(((.035,.13),(.082,.13),(.29,-.08),(.30,-.10),
             (.285,-.10),(.078,.114),(.035,.114))), 'gold',(x,y,z))
        mesh('Glowing milk-glass lamp diffuser',name,lathe(((0,-.002),(.278,-.002),(.276,.013),(0,.014))),
             'lamp',(x,y,z-.098))
        mesh('Copper ceiling suspension',name,rod((0,0,.11),(0,0,4.45-z),.014),'black',(x,y,z))
        d=bpy.data.lights.new('Live index lamp' if feature else 'Live warm work pool','SPOT')
        d.energy,d.color,d.spot_size,d.spot_blend=(95 if feature else 48),(1,.68,.39),1.2,.60
        d.use_custom_distance=True
        d.cutoff_distance=5.0 if feature else 3.0
        lamp=tide.aimed('Live index lamp' if feature else 'Live warm work pool',
                        d,(x,y,z-.14),(x,-.39,1.08) if feature else (x,y+.35,.62))
        lamp['dwa_role']='dynamic'
        lamp['dwa_zone']=name
        if feature:
            lamp['dwa_shadow']=True

    for name,x in ((stacks,-5.7),(index,0),(obs,5.7)):
        probe=tide.empty('Reflection Origin' if x==0 else f'Reflection {name}',None,(x,1.8,1.8))
        probe['dwa_probe_zone']=name
        probe['dwa_probe_half_extents']=(2.84,3.8,2.4)
    s.camera=tide.camera('Work',(2.65,-9.6,3.57),(.22,1.37,2.05),25)
    tide.camera('Index detail',(3.45,-4.05,2.56),(.04,-.30,1.11),53)
    s.frame_start,s.frame_end=1,53
    s.frame_set(1)
    return s


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path,help='New .blend in scratch')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    out=args.out.resolve()
    if out.exists() or out.suffix.lower()!='.blend':
        parser.error('Choose a new .blend output path')
    out.parent.mkdir(parents=True,exist_ok=True)
    scene=build()
    meshes=[o for o in scene.objects if o.type=='MESH']
    print(f'Fathom Archive: {len(meshes)} meshes; '
          f'{sum(o.get("dwa_role")=="static" for o in meshes)} bake surfaces; '
          f'{sum(bool(o.get("dwa_instance")) for o in meshes)} inert repeat candidates')
    bpy.ops.wm.save_as_mainfile(filepath=str(out))


if __name__=='__main__':
    main()
