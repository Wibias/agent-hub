"""Run against the rendered .blend, without saving it. Uses evaluated meshes."""
import math
import sys
import unittest

import bpy
from mathutils import Vector


def vertices(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    o = obj.evaluated_get(dg)
    return [o.matrix_world @ v.co for v in o.data.vertices]


def uv_span(obj):
    return [max(v.uv[i] for v in obj.data.uv_layers.active.data)
            - min(v.uv[i] for v in obj.data.uv_layers.active.data) for i in range(2)]


class LeafGateFit(unittest.TestCase):
    def setUp(self):
        self.scene = bpy.context.scene
        self.joint = self.scene.objects['Leaf latch pivot']
        self.frame = self.scene.frame_current

    def tearDown(self):
        self.scene.frame_set(self.frame)

    def test_press_at_seat_then_clear_sheet_and_resettle(self):
        s = self.scene
        pad = s.objects['Compliant paper hold-down']
        sheet = s.objects['Specimen sheet']
        s.frame_set(1)
        closed_vertices = vertices(pad)
        sheet_vertices = vertices(sheet)
        sheet_surface = max(v.z for v in sheet_vertices)
        self.assertAlmostEqual(min(v.z for v in closed_vertices), sheet_surface, places=4)
        datum_inv = self.joint.parent.matrix_world.inverted()
        pad_y = [(datum_inv @ v).y for v in closed_vertices]
        sheet_y = [(datum_inv @ v).y for v in sheet_vertices]
        self.assertGreater(min(pad_y), min(sheet_y))
        self.assertLess(max(pad_y), max(sheet_y))
        s.frame_set(31)
        self.assertGreater(min(v.z for v in vertices(pad)) - sheet_surface, .35)
        s.frame_set(61)
        self.assertAlmostEqual(min(v.z for v in vertices(pad)), sheet_surface, places=4)

    def test_pin_follows_shared_bearing_axis_and_stops_before_crossing(self):
        s = self.scene
        pin = s.objects['End-of-travel pin']
        stops = [o for o in s.objects if o.name.startswith('Press-in travel stop')]
        self.assertEqual(len(stops), 2)
        guides = [o for o in s.objects if o.name.startswith('Arcuate guide cheek')]
        self.assertEqual(len(guides),2)
        inv=self.joint.parent.matrix_world.inverted()
        def axial_span(o):
            coords=[(inv @ v).x for v in vertices(o)]
            return min(coords),max(coords)
        pin_lo,pin_hi=axial_span(pin)
        for fixed in stops+guides:
            fixed_lo,fixed_hi=axial_span(fixed)
            self.assertGreater(min(pin_hi,fixed_hi)-max(pin_lo,fixed_lo),.008,fixed.name)
        radii = []
        for f in (1, 10, 20, 31):
            s.frame_set(f)
            datum_inv = self.joint.parent.matrix_world.inverted()
            a = datum_inv @ self.joint.matrix_world.translation
            b = datum_inv @ pin.matrix_world.translation
            radii.append(math.hypot(b.y-a.y,b.z-a.z))
            if f in (1,31):
                distance = min(Vector((b.y-c.y,b.z-c.z)).length for c in
                               (datum_inv @ o.matrix_world.translation for o in stops))
                # Ø20 mm pin vs. Ø22 mm stop, with <1 mm running clearance.
                self.assertGreaterEqual(distance,.021-1e-4)
                self.assertLess(distance,.022)
        self.assertAlmostEqual(max(radii),min(radii),places=5)

    def test_heading_inside_specimen_sheet(self):
        inv=self.joint.parent.matrix_world.inverted()
        sheet=[inv @ v for v in vertices(self.scene.objects['Specimen sheet'])]
        text=self.scene.objects['Specimen heading'].evaluated_get(bpy.context.evaluated_depsgraph_get())
        corners=[inv @ text.matrix_world @ Vector(corner) for corner in text.bound_box]
        for axis in (0,1):
            self.assertLessEqual(max(v[axis] for v in corners),max(v[axis] for v in sheet))
            self.assertGreaterEqual(min(v[axis] for v in corners),min(v[axis] for v in sheet))

    def test_support_foot_bears_on_plate_and_floor(self):
        floor_z = max(v.z for v in vertices(self.scene.objects['Limecrete floor']))
        for suffix in ('','.001'):
            # The plate is recessed into the floor by less than rounding tolerance.
            plate = vertices(self.scene.objects['Sandstone bedded foot plate'+suffix])
            leg = vertices(self.scene.objects['Independent support foot'+suffix])
            self.assertAlmostEqual(min(v.z for v in plate),floor_z,places=4)
            self.assertAlmostEqual(min(v.z for v in leg),max(v.z for v in plate),places=4)

    def test_reveal_is_a_real_opening_and_frame_has_full_bearings(self):
        s = self.scene
        depsgraph = bpy.context.evaluated_depsgraph_get()
        datum = s.objects['Clerestory masonry datum']
        pieces = list(datum.children)
        sill = s.objects['Lined sill']
        head = s.objects['Lined head']
        sill_top = max(v.z for v in vertices(sill))
        head_bottom = min(v.z for v in vertices(head))
        frames = [o for o in pieces if o.name.startswith('Recessed mullion')]
        self.assertEqual(len(frames),5)
        for frame in frames:
            verts = vertices(frame)
            self.assertAlmostEqual(min(v.z for v in verts),sill_top,places=4)
            self.assertAlmostEqual(max(v.z for v in verts),head_bottom,places=4)
            self.assertGreater(min(v.y for v in verts),datum.location.y+.27)
        cases = ((.28,2.82,'Diffuse sky plane'),(-2.51,2.38,'Left pier'),
                 (frames[0].matrix_world.translation.x,2.38,'Recessed mullion'))
        for x,z,prefix in cases:
            hit, _loc, _normal, _face, obj, _matrix = s.ray_cast(
                depsgraph, Vector((x,1.56,z)), Vector((0,1,0)), distance=3.0
            )
            self.assertTrue(hit and obj.name.startswith(prefix), (x,z,obj))

    def test_staggered_finish_has_mortar_contact_and_a_material_family(self):
        s = self.scene
        bed = vertices(s.objects['Dado bonded mortar bed'])
        bed_front = min(v.y for v in bed)
        tiles = [o for o in s.objects if o.name.startswith('Dado fired liner')]
        self.assertGreater(len(tiles),40)
        self.assertEqual(len({o.data.materials[0].name for o in tiles}),3)
        rows = {}
        for t in tiles:
            pts = vertices(t)
            self.assertGreaterEqual(max(v.y for v in pts)-bed_front, .0003)
            self.assertLess(max(v.y for v in pts)-bed_front, .0007)
            rows.setdefault(round(t.location.z,3),[]).append(t)
        self.assertEqual(len(rows),3)
        row_starts = [min(t.location.x for t in row) for row in rows.values()]
        self.assertNotAlmostEqual(row_starts[0],row_starts[1],places=2)

    def test_grip_section_materials_contact_and_matted_face(self):
        obj = self.scene.objects['Tactile registration grip']
        self.assertEqual(len(obj.data.vertices),48)
        self.assertEqual(len({round(v.co.z,4) for v in obj.data.vertices}),6)
        self.assertEqual({p.material_index for p in obj.data.polygons},{0,1,2})
        top = max(obj.data.polygons, key=lambda p:p.center.z)
        self.assertEqual(top.material_index,0)
        self.assertGreater(top.normal.z,.95)
        # Work in the hinge datum: compare against the two standoffs in local
        # space first, even with the whole assembly held open.
        self.scene.frame_set(1)
        inv = self.joint.matrix_world.inverted()
        grip_base = min((inv @ v).z for v in vertices(obj))
        posts = [o for o in self.scene.objects if o.name.startswith('Handle standoff')]
        self.assertEqual(len(posts),2)
        for post in posts:
            self.assertGreater(max((inv @ v).z for v in vertices(post)),grip_base+.009)
        image = next(n.image for n in obj.data.materials[0].node_tree.nodes
                     if n.type=='TEX_IMAGE' and n.image.name.endswith('roughness'))
        w,h = image.size
        def at(x,y):
            return image.pixels[4*(round(y*(h-1))*w+round(x*(w-1)))]
        self.assertLess(at(.50,.61),at(.12,.13)-.04)

    def test_material_detail_packed_and_frame_remains_exportable(self):
        s = self.scene
        grip = s.objects['Tactile registration grip']
        chassis = s.objects['Folded chassis']
        self.assertEqual(chassis.get('dwa_role'),'static')
        self.assertEqual(self.joint.get('dwa_role'),'dynamic')
        self.assertEqual(s.objects['Work'].type,'CAMERA')
        for obj in (grip,chassis):
            self.assertTrue(all(span>.8 for span in uv_span(obj)))
            material = obj.data.materials[0]
            textures = [n.image for n in material.node_tree.nodes if n.type=='TEX_IMAGE']
            self.assertEqual(len(textures),2)
            self.assertTrue(all(img.packed_file and img.size[0]==128 for img in textures))

suite = unittest.defaultTestLoader.loadTestsFromTestCase(LeafGateFit)
result = unittest.TextTestRunner(verbosity=2).run(suite)
if not result.wasSuccessful():
    sys.exit(1)
