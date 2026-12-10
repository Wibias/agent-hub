"""Leaf Gate optical registration bench: editable, non-product Asset Craft study."""
import argparse
import importlib.util
import math
from pathlib import Path
import random
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from mechanical_profiles import sheet_profile, sweep_rail, pin_at, section_loft
from profile_study import lathe, rod
from environment_profiles import Reveal, envelope, staggered_lining

spec = importlib.util.spec_from_file_location('tide_archive', HERE/'tide-archive.py')
tide = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tide)


def part(o, role):
    o['dwa_role'] = role
    return o


def actor(name, parent, point):
    return tide.empty(name, parent, point)


def solid(name, parent, point, size, material, edge=.01, role=None):
    o = tide.solid(name, parent, point, size, material, edge)
    return part(o, role) if role else o


def prof(name, outline, thickness, material, parent, point, edge=.004):
    o = tide.mesh(name, sheet_profile(outline, thickness), material, parent, point)
    mod = o.modifiers.new('Formed edges', 'BEVEL')
    mod.width, mod.segments = edge, 3
    o.modifiers.new('Face normals', 'WEIGHTED_NORMAL')
    return o


def round_part(name, profile, parent, point, mat, axis=(0, 0, 1), sides=48):
    o = tide.mesh(name, lathe(profile, axis=axis, segments=sides), mat, parent, point)
    for poly in o.data.polygons:
        poly.use_smooth = len(poly.vertices) == 4
    o.modifiers.new('Seat and shoulder normals', 'WEIGHTED_NORMAL')
    return o


def shell_uv(obj, sx, sy):
    """Stable per-face authored UVs, not dependent on the transformed bounding box."""
    uv = obj.data.uv_layers.new(name='Surface work')
    for face in obj.data.polygons:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        for li in face.loop_indices:
            v = obj.data.vertices[obj.data.loops[li].vertex_index].co
            if axis == 2:
                p = (v.x/sx+.5, v.y/sy+.5)
            elif axis == 1:
                p = (v.x/sx+.5, (.5+v.z/sy)*.4)
            else:
                p = (v.y/sy+.5, (.5+v.z/sx)*.4)
            uv.data[li].uv = p


def local_finish(mat, color, roughness, seed, mode):
    """Packed texture maps. Constrain local detail to the object it describes."""
    res = 128
    rng = random.Random(seed)
    color_image = bpy.data.images.new(mat.name+' - color', res, res)
    rough_image = bpy.data.images.new(mat.name+' - roughness', res, res)
    rough_image.colorspace_settings.name = 'Non-Color'
    c, r = [], []
    for j in range(res):
        y = j/(res-1)
        for i in range(res):
            x = i/(res-1)
            grain = rng.uniform(-.027, .027)
            if mode == 'grip':
                # Oval polished contact patch; coarse cast edges remain matte.
                local = math.exp(-((x-.50)/.29)**2-((y-.61)/.19)**2)
                grain += .11*local
            else:
                # A spent contact rim, with a mostly quiet central surface.
                rim = min(x,y,1-x,1-y)
                local = max(0,1-rim*14)*(.4+.6*rng.random())
                grain += .075*local + .012*math.sin(11*x+17*y)
            c.extend(tuple(max(0,min(1,k*(1+grain))) for k in color)+(1,))
            q = roughness-.17*local+.41*grain
            r.extend((q,q,q,1))
    for image, values in ((color_image,c),(rough_image,r)):
        image.pixels.foreach_set(values)
        image.update()
        image.pack()
    tree = mat.node_tree
    pbr = tree.nodes.get('Principled BSDF')
    for image, inp in ((color_image,'Base Color'),(rough_image,'Roughness')):
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        tree.links.new(node.outputs['Color'], pbr.inputs[inp])


def work_assembly(parent, width, depth, contrasting):
    enamel = tide.material('Baked enamel', (.12,.042,.034) if not contrasting else (.016,.116,.147), .39,.27)
    contact = tide.material('Cast handle - hand polish', (.82,.32,.052) if not contrasting else (.51,.66,.45), .52,.1)
    local_finish(enamel, (.29,.15,.13) if not contrasting else (.11,.30,.34), .43,17,'edge')
    local_finish(contact, (.80,.38,.09) if not contrasting else (.62,.75,.35), .53,21,'grip')
    bronze = tide.material('Machined phosphor bronze', (.50,.28,.085), .28,.8)
    skin = tide.material('Fine dark oxide at handgrip core',(.045,.065,.060),.65,.24)
    steel = tide.material('Brushed dark steel', (.15,.19,.19), .35,.74)
    elastomer = tide.material('Carbon rubber feet and stops', (.028,.031,.028), .86)
    paper = tide.material('Translucent specimen paper', (.86,.77,.56), .76)
    ink = tide.material('Registration ink', (.10,.19,.13), .90)
    lightwell = tide.material('Backlight porcelain', (.88,.74,.50), .60,0,.47)

    base = prof('Folded chassis', [
        (-width/2,-depth/2+.065), (-width/2+.06,-depth/2), (width/2-.06,-depth/2),
        (width/2,-depth/2+.065), (width/2,depth/2), (-width/2,depth/2)
    ], .15,enamel,parent,(0,0,.087),.019)
    shell_uv(base,width,depth)
    part(base,'static')
    for x in (-width*.40,width*.40):
        for y in (-depth*.38,depth*.38):
            round_part('Seated isolator foot',[(0,0),(.043,0),(.047,.004),(.048,.014),(0,.014)],
                       parent,(x,y,0),elastomer, sides=32)
    solid('Light well inset',parent,(0,0,.17),(width*.83,depth*.80,.022),lightwell,.015,'static')
    sheet_w,sheet_d = width*.70,depth*.69
    solid('Specimen sheet',parent,(0,-.055,.186),(sheet_w,sheet_d,.006),paper,.001,'static')
    for x in (-sheet_w*.44,sheet_w*.44):
        for y in (-sheet_d*.46-.055,sheet_d*.46-.055):
            solid('Ink register upright',parent,(x,y,.190),(.004,.045,.0014),ink,.001)
            solid('Ink register crossbar',parent,(x,y,.191),(.046,.004,.0014),ink,.001)
    for i in range(9):
        solid('Paper line', parent,(-sheet_w*.18,.128-i*.027,.191),
              (sheet_w*(.26+(i%5)*.044),.0025,.0011),ink,.0007)
    tide.label('Specimen heading','F I B R E  /  L 7',(-sheet_w*.37,.221,.191),.044,ink,parent)
    # The paper itself carries a physical line pattern in a distinct inspection band.
    centre=(sheet_w*.245,.003)
    ink_verts, ink_faces = [], []
    for k in range(3):
        length=sheet_w*(.087+.021*k)
        outline=[(centre[0]+length*math.cos(i*math.tau/64),
                  centre[1]+length*math.sin(i*math.tau/64)*.81) for i in range(64)]
        for a,b in zip(outline,outline[1:]+outline[:1]):
            if k==1 and a[1]<centre[1]:continue
            tangent = math.atan2(b[1]-a[1],b[0]-a[0])
            dx,dy = -.0008*math.sin(tangent),.0008*math.cos(tangent)
            o=len(ink_verts)
            ink_verts.extend(((a[0]-dx,a[1]-dy,.191),(b[0]-dx,b[1]-dy,.191),
                              (b[0]+dx,b[1]+dy,.191),(a[0]+dx,a[1]+dy,.191)))
            ink_faces.append((o,o+1,o+2,o+3))
    tide.mesh('Printed fibre diagram',(ink_verts,ink_faces),ink,parent)
    tide.label('Specimen catalogue mark','L/07', (sheet_w*.164,-.218,.191),.036,ink,parent)
    for x in (-width*.43,width*.43):
        for y in (-depth*.42,depth*.27,depth*.42):
            round_part('Countersunk stud',[(0,0),(.009,0),(.013,.003),(.012,.006),(0,.007)],
                       parent,(x,y,.160),bronze,sides=12)
    hinge_y,hinge_z = depth*.39,.237
    joint = part(actor('Leaf latch pivot',parent,(0,hinge_y,hinge_z)),'dynamic')
    joint['open_degrees'] = 62
    joint['closed_degrees'] = 0
    joint['axis'] = 'local -X'
    # Rear hinge spans both frame and fixed bearing housings.
    tide.mesh('Continuous ground shaft',rod((-width*.49,0,0),(width*.49,0,0),.014),steel,parent,(0, hinge_y,hinge_z))
    for x in (-width*.42,width*.42):
        solid('Bearing seated into housing',parent,(x,hinge_y,.187),(.109,.13,.057),bronze,.013)
        round_part('Fixed hinge bushing',[(.013,-.024),(.028,-.024),(.028,.024),(.013,.024)],
                   parent,(x,hinge_y,hinge_z),bronze,(1,0,0))
    travel = depth*.77
    for i,x in enumerate((-width*.389,width*.389)):
        outline=[(x-.020,-travel+.032),(x+.019,-travel),(x+.019,-.02),(x+.036,.016),
                 (x-.026,.025),(x-.036,-.02)]
        prof('Brake-formed side leaf',outline,.032,steel,joint,(0,0,0))
        round_part('Moving hinge journal',[(.014,-.025),(.025,-.025),(.025,.025),(.014,.025)],
                   joint,(x,0,0),steel,(1,0,0))
    rail_x = width*.458
    reach = min(.21,depth*.31)
    # Continuous axis stops: an angular guide with visible metal behind, clear space
    # in the path and true stop discs tangential to both ends of the moving pin.
    stop_angle = math.radians(62)
    for n,r in enumerate((reach-.022,reach+.022)):
        outline=sweep_rail(r,.013, math.pi-stop_angle-.077,math.pi+.075)
        arc=prof('Arcuate guide cheek '+str(n+1),outline,.016,bronze,parent,(rail_x,hinge_y,hinge_z),.002)
        arc.rotation_euler=tuple(math.radians(v) for v in (90,0,90))
    solid('Guide shoe welded to chassis',parent,(rail_x,hinge_y-.124,.184),(.055,.185,.049),steel,.008)
    for a in (-.102,stop_angle+.102):
        y,z=pin_at(a,reach)
        round_part('Press-in travel stop',[(0,-.012),(.011,-.012),(.011,.013),(0,.013)],parent,
                   (rail_x,hinge_y+y,hinge_z+z),bronze,(1,0,0),24)
    round_part('End-of-travel pin',[(0,-.018),(.010,-.018),(.010,.060),(0,.060)],joint,
               (width*.389,-reach,0),steel,(1,0,0),20)
    # A true grip bridges the moving frame; no mesh crosses the open centre.
    solid('Moving crossbar',joint,(0,-travel+.016,0),(width*.81,.050,.037),steel,.012)
    solid('Compliant paper hold-down',joint,(0,-travel+.016,-.0365),(sheet_w*.87,.031,.023),elastomer,.007)
    for i,x in enumerate((-width*.082,width*.082)):
        solid('Handle standoff',joint,(x,-travel,.035),(.028,.044,.058),bronze,.009)
    grip_w = width*.225
    # Six separate cross sections build a thinner seated flange, exposed foot,
    # pronounced shoulder and thumb-side taper, not one beveled extrusion.
    # The coating, ferrule and hand-contact cap remain editable per face.
    outline = [(-.47,-.31),(-.32,-.51),(.30,-.51),(.49,-.29),(.49,.26),
               (.30,.48),(-.33,.48),(-.47,.24)]
    sections = [
        (-.027,.69,.69,.008),(-.022,.78,.77,.007),
        (-.011,.86,.84,.003),(-.004,1.00,1.00,0),
        (.014,.94,.92,-.003),(.023,.87,.82,-.006),
    ]
    outlines = [(z,[(x*grip_w*sx,y*.133*sy+dy) for x,y in outline])
                for z,sx,sy,dy in sections]
    mesh,bands = section_loft(outlines,(2,2,1,1,0,0,0))
    grip = tide.mesh('Tactile registration grip',mesh,contact,joint,(0,-travel,.070))
    for mat in (bronze,skin):
        grip.data.materials.append(mat)
    for face,band in zip(grip.data.polygons,bands):
        face.material_index=band
    grip['dwa_manufacturing'] = 'molded hand-contact cap, machined ferrule, oxide mounting flange'
    shell_uv(grip,grip_w,.124)
    mod = grip.modifiers.new('Tiny cutter radii', 'BEVEL')
    mod.width, mod.segments = .0013, 3
    grip.modifiers.new('Grip section normals', 'WEIGHTED_NORMAL')
    closed = 0
    open_ = -stop_angle
    joint.rotation_euler.x = closed
    joint.keyframe_insert(data_path='rotation_euler',index=0,frame=1)
    joint.rotation_euler.x = open_
    joint.keyframe_insert(data_path='rotation_euler',index=0,frame=31)
    joint.rotation_euler.x = closed
    joint.keyframe_insert(data_path='rotation_euler',index=0,frame=61)
    joint.animation_data.action.name = 'Release - examine - reseat'
    return joint


def build(variant):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.name='Leaf Gate - optical registration'
    s.render.engine='CYCLES'
    s.cycles.samples=28
    s.cycles.use_denoising=True
    s.render.resolution_x,s.render.resolution_y,s.render.resolution_percentage=1240,820,100
    s.view_settings.view_transform='AgX'
    s.world=bpy.data.worlds.new('Conservation room ambient')
    s.world.use_nodes=True
    s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.30,.38,.49,1)
    s.world.node_tree.nodes.get('Background').inputs[1].default_value=.22
    other = variant=='book'
    chalk=tide.material('Chalk and clay limewash',(.50,.40,.30),.88)
    soap=tide.material('Honed graphite soapstone',(.12,.17,.16),.65)
    wood=tide.material('Warm laminar spruce',(.39,.20,.095),.61)
    steel=tide.material('Steel mullions and table brackets',(.042,.065,.060),.48,.46)
    accent=tide.material('Oxide red ceramic dado',(.29,.084,.046),.51)
    amber=tide.material('Warm shelf ledge',(.39,.22,.11),.65)
    fog=tide.material('Light behind clerestory',(.62,.81,.94),.65,0,1.3)
    dark=tide.material('Shadow behind accession slots',(.04,.06,.053),.91)
    crate=tide.material('Acid-free board',(.73,.61,.41),.83)
    tide.mineral_finish(chalk,13,.19,.013)
    tide.mineral_finish(soap,107,.26,.003)

    solid('Limecrete floor',None,(0,0,-.07),(7,8,.14),chalk,.014,'static')
    aperture = actor('Clerestory masonry datum',None,(0,1.96,0))
    opening = (-1.91,1.87 if other else 2.00,1.53,3.15)
    mullions = (-1.49,-.80,-.11,.58,1.27) if other else (-1.59,-.84,-.09,.66,1.41)
    reveal = Reveal(opening,(-3,3,0,3.62),.44 if other else .56,
                    .077,.075,.32 if other else .43,.034,mullions)
    finishes = {'wall':chalk,'lining':wood,'frame':steel}
    for piece in envelope(reveal):
        # The four main courses bake. Recess details still cast into the static bake.
        solid(piece.name,aperture,piece.center,piece.size,finishes[piece.finish],
              piece.edge,'static' if piece.finish=='wall' else None)
    solid('West wall return',None,(-2.87,.69,1.71),(.19,3.1,3.42),chalk,.015,'static')
    solid('East wall reveal',None,(2.88,1.52,1.71),(.19,1.30,3.42),chalk,.015,'static')
    solid('Sill water table nosing',aperture,(.03,.095,1.537),(4.03,.36,.065),soap,.011)
    solid('Inner head drip detail',aperture,(.03,.066,3.105),(4.03,.20,.045),wood,.008)
    left,right,_,_=reveal.opening
    solid('Recessed low horizontal glazing bar',aperture,((left+right)/2,reveal.frame_at,1.85),
          (right-left-2*reveal.lining,.036,.027),steel,.003)
    solid('Diffuse sky plane beyond real opening',None,(0,3.55,3.16),(7,.05,4.27),fog,.004)
    # Low rooftop volumes sit on one continuous exterior slab; their heights
    # soften into the blue light rather than cluttering the specimen silhouette.
    roof=tide.material('Weathered zinc beyond the clerestory',(.22,.31,.36),.79)
    solid('Exterior continuous parapet',None,(0,3.04,1.61),(6,.29,.71),roof,.011)
    for i,h in enumerate((.71,.56,.63,.36)):
        x=-2.21+i*1.24
        solid('Seated roof volume',None,(x,3.13,1.95+h/2),(1.24,.49,h),roof,.012)
        solid('Rooftop coping',None,(x,3.10,1.96+h),(1.25,.55,.045),chalk,.008)
    # Matte mortar and fired faces establish scale without tying the technique to
    # a particular tile, room theme or repetition count.
    mortar = tide.material('Dado mortar',(.13,.092,.068),.89)
    clay = [accent,tide.material('Fired sienna',(.33,.107,.057),.48),
            tide.material('Fired iron',(.25,.079,.049),.55)]
    muted = [tide.material('Fired olive '+str(i),c,r) for i,(c,r) in enumerate((
        ((.21,.23,.115),.54),((.20,.213,.13),.50),((.26,.24,.13),.56)))]
    for i, mat in enumerate(muted if other else clay):
        tide.mineral_finish(mat,76+9*i,.14,.003)
    solid('Dado bonded mortar bed',aperture,(0,-.015,.605),(5.32,.031,.41),mortar,.005)
    rng = random.Random(901)
    for row,a,b in staggered_lining(5.32,.33 if other else .27,.011,3):
        x=-2.66+(a+b)/2
        solid('Dado fired liner',aperture,(x,-.040,.473+row*.132),
              (b-a,.020,.121),rng.choice(muted if other else clay),.005)
    # Offset stacks are not the interface: they locate the instrument in an active archive.
    side=actor('Archive drawer bank',None,(-1.92,1.31,0))
    solid('Cabinet case',side,(0,0,.36),(1.10,.88,.72),dark,.026)
    for z in (.19,.35,.51):
        solid('Part-open accession tray',side,(0,-.47 if z==.35 else -.39,z),(1.03,.22,.132),wood,.015)
        solid('Label window',side,(.23,-.59 if z==.35 else -.50,z),(.124,.010,.042),crate,.002)
    solid('Cabinet cap',side,(0,0,.74),(1.16,.94,.085),soap,.02)
    for i in range(4):
        box=solid('Staggered accession file',side,(-.29+i*.14,.12,.87),(.105,.32,.19+.022*(i%2)),crate,.008)
        box.rotation_euler.z=math.radians(11-6*i)
    for i,z in enumerate((1.10,1.34)):
        for x in (-2.60,-1.66):
            solid('Shelving corbel',None,(x,1.93,z-.078),(.065,.17,.13),steel,.008)
        solid('Wall rack solid shelf',None,(-2.14,1.79,z),(1.24,.42,.045),amber,.009)
        for j in range(3+i):
            solid('Mounted specimen box',None,(-2.53+j*.28,1.82,z+.085),(.21,.24,.14),crate,.009)
    station=actor('Load bearing station datum',None,(.20,-.26,.98))
    station.rotation_euler.z=math.radians(6 if other else -7)
    solid('Bevelled soapstone slab',station,(0,0,-.046),(2.58,1.24,.092),soap,.038,'static')
    for x in (-.94,.94):
        solid('Independent support foot',station,(x,.135,-.475),(.11,.83,.86),steel,.032)
        solid('Sandstone bedded foot plate',station,(x,.135,-.9425),(.28,.92,.075),chalk,.019)
    solid('Lower frame brace',station,(0,.27,-.78),(1.82,.095,.098),steel,.010)
    hero=actor('Registration assembly datum',station,(-.22,.09,0))
    work_assembly(hero,1.21 if other else 1.49,.72 if other else .90,other)
    solid('Document rest bevel',station,(.81,-.03,.020),(.66,.69,.041),wood,.015)
    for i in range(3):
        solid('Backing board in stack',station,(.79+i*.005,-.05,.043+i*.009),(.56,.60,.008),crate,.004)
    tide.label('Station mark on backing board','L 7   /   R E G I S T E R',(.56,-.27,.063),.023,dark,station)
    solid('Foreground shot reveal',None,(2.57,-1.60,.55),(.39,1.25,1.10),chalk,.05)
    tide.area('North clerestory softbox',(.1,2.18,2.87),(.15,-.34,.88),390 if other else 430,(.57,.79,1),2.7)
    tide.area('Warm task-side bounce',(1.18,-1.85,3.05),(.12,-.15,.93),145,(1,.72,.44),2.5)
    tide.area('Broad neutral overhead',(-1.35,-.2,3.7),(.0,0,.9),125,(.85,.94,1),2.2)
    s.camera=tide.camera('Work',(3.35,-4.35,3.08),(.01,.20,1.12),49)
    s.camera.data.sensor_fit='HORIZONTAL'
    tide.camera('Hand clearance',(1.14,-2.36,2.27),(.0,-.15,1.10),45)
    tide.camera('Room',(-2.11,-4.80,2.78),(.03,.81,1.27),37)
    s.frame_start,s.frame_end=1,61
    s.frame_set(31)
    return s


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path,help='New .blend path in a scratch directory')
    parser.add_argument('--variant',choices=['linen','book'],default='linen')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    out=args.out.resolve()
    if out.exists() or out.suffix.lower()!='.blend':
        parser.error('Choose a new .blend output path')
    out.parent.mkdir(parents=True,exist_ok=True)
    build(args.variant)
    bpy.ops.wm.save_as_mainfile(filepath=str(out))


if __name__=='__main__':
    main()
