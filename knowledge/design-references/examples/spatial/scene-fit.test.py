"""Run with the Blender command documented in README.md."""
import importlib.util
import sys
import unittest
from pathlib import Path

import bpy
from mathutils import Vector

spec = importlib.util.spec_from_file_location("scene_fit", Path(__file__).with_name("scene-fit.py"))
fit = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = fit
spec.loader.exec_module(fit)


def box(name, at, size=(1, 1, 1)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.name = name
    o.scale = size
    return o


def marker(name, at):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    return o


def motion(kind, values, moving=("part",), obstacles=("wall",), axis=(0, 0, 1)):
    return {"motions": [{"name": "fit", "kind": kind, "origin": "origin",
                         "moving": moving, "obstacles": obstacles, "axis": axis, "values": values}]}


def results(report):
    return [s["pairs"][0]["result"] for s in report["motions"][0]["samples"]]


def installed(**options):
    spec = {"members": ["part"], "first": 1, "last": 1, **options}
    return fit.inspect({"evaluated": spec})["evaluated"]


class SceneFit(unittest.TestCase):
    def setUp(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        marker("origin", (0, 0, 0))

    def test_evaluated_subframe_finds_new_neighbor_and_restores_scene(self):
        scene = bpy.context.scene
        carriage = marker("rig", (-2, 0, 0))
        part = box("part", (0, 1, 0), (.3, .3, .3))
        part.parent = carriage
        carriage.keyframe_insert("location", frame=1)
        carriage.location.x = 2
        carriage.keyframe_insert("location", frame=2)
        wall = box("wall", (8, 1, 0))
        scene.frame_set(1, subframe=.25)
        before = part.matrix_world.copy()
        config = {"evaluated": {"members": ["part"], "first": 1, "last": 2,
                                "substeps": 2, "expected": ["wall"]}}
        self.assertEqual(fit.inspect(config, scene)["evaluated"]["status"], "no_hit")
        box("added", (.5, 1, 0))
        report = fit.inspect(config, scene)["evaluated"]
        self.assertEqual(report["status"], "hit")
        self.assertEqual([(s["frame"], s["subframe"], s["status"]) for s in report["samples"]],
                         [(1, 0, "no_hit"), (1, .5, "hit"), (2, 0, "no_hit")])
        self.assertEqual(report["findings"], [{"frame": 1, "subframe": .5,
                                             "pair": ["added", "part"], "result": "surface_overlap"}])
        self.assertEqual(report["samples"][1]["objects"], ["added", "part", wall.name])
        self.assertEqual((scene.frame_current, scene.frame_subframe), (1, .25))
        self.assertEqual(part.matrix_world, before)

    def test_allowed_contact_is_pair_specific_and_cannot_hide_containment(self):
        box("part", (0, 0, 0))
        guide = box("guide", (.8, 0, 0), (1, 2, 2))
        contact = {"pair": ["part", "guide"], "reason": "Seat in fixed guide"}
        spec = {"members": ["part", "guide"], "allowed_contacts": [contact]}
        self.assertEqual(installed(members=spec["members"])["status"], "hit")
        allowed = installed(**spec)
        self.assertEqual(allowed["status"], "no_hit")
        self.assertEqual(allowed["samples"][0]["pairs"], [
            {"pair": ["guide", "part"], "result": "surface_overlap", "reason": contact["reason"]}])
        box("obstacle", (-.8, 0, 0))
        self.assertEqual([p["pair"] for p in installed(**spec)["findings"]], [["obstacle", "part"]])
        guide.location.x = 0
        guide.scale.x = 1.2
        self.assertIn({"frame": 1, "subframe": 0, "pair": ["guide", "part"], "result": "containment"},
                      installed(**spec)["findings"])

    def test_contact_cannot_mask_another_shell_inside_the_same_neighbor(self):
        part = box("part", (0, 0, 0))
        box("guide", (.8, 0, 0), (1, 2, 2))
        inner = box("inner", (1.05, 0, 0), (.2, .2, .2))
        spec = {"members": ["part"], "allowed_contacts": [
            {"pair": ["part", "guide"], "reason": "Seat in fixed guide"}]}
        self.assertEqual(installed(members=["inner"])["findings"][0]["result"], "containment")
        inner.select_set(True)
        part.select_set(True)
        bpy.context.view_layer.objects.active = part
        bpy.ops.object.join()
        self.assertEqual(installed(**spec)["status"], "hit")
        self.assertEqual(installed(**spec)["findings"][0]["pair"], ["guide", "part"])

    def test_evaluated_rejects_malformed_config_and_oversized_ranges(self):
        for config in ({"evaluated": None}, {"evaluated": {"members": ["part"], "first": 0, "last": 2,
                                                           "substeps": 5000}},
                       {"evaluated": {"members": ["part"], "first": 0, "last": 1,
                                      "allowed_contacts": [None]}}):
            with self.subTest(config=config), self.assertRaises(ValueError):
                fit.inspect(config)

    def test_evaluated_requires_coverage(self):
        part = box("part", (1, 0, 0))
        self.assertEqual(installed()["status"], "unverified")
        wall = box("wall", (4, 0, 0))
        for missing in ({"members": ["part", "absent"]}, {"expected": ["wall", "absent"]},
                        {"members": ["origin"]}):
            with self.subTest(missing=missing):
                self.assertEqual(installed(**missing)["status"], "unverified")
        wall.hide_set(True)
        box("other", (7, 0, 0))
        self.assertEqual(installed(expected=["wall"])["status"], "unverified")
        part.hide_render = True
        self.assertEqual(installed()["status"], "unverified")
        part.hide_render = False
        modifier = wall.modifiers.new("Render-only geometry", "ARRAY")
        modifier.show_viewport = False
        wall.hide_set(False)
        self.assertEqual(installed(expected=["wall"])["status"], "unverified")

    def test_empty_mesh_and_negative_source_subframe(self):
        scene = bpy.context.scene
        box("part", (0, 0, 0))
        wall = box("wall", (4, 0, 0))
        scene.frame_set(-2, subframe=.25)
        original = scene.frame_current, scene.frame_subframe
        self.assertEqual(installed()["status"], "no_hit")
        self.assertEqual((scene.frame_current, scene.frame_subframe), original)
        wall.data.clear_geometry()
        self.assertEqual(installed()["status"], "unverified")

    def test_only_nearby_unrealized_instance_blocks_clearance(self):
        box("part", (0, 0, 0))
        box("wall", (4, 0, 0))
        source = box("source", (0, 0, 0))
        collection = bpy.data.collections.new("nested")
        bpy.context.scene.collection.objects.unlink(source)
        collection.objects.link(source)
        instance = marker("assembly", (8, 0, 0))
        instance.instance_type = "COLLECTION"
        instance.instance_collection = collection
        self.assertEqual(installed()["status"], "no_hit")
        instance.location.x = 0
        report = installed()
        self.assertEqual(report["status"], "unverified")
        self.assertTrue(any("source" in issue["message"] for issue in report["issues"]))

    def test_evaluated_curve_proxy_is_not_a_second_object(self):
        box("part", (0, 0, 0), (.1, .1, .1))
        bpy.ops.curve.primitive_bezier_circle_add()
        ring = bpy.context.object
        ring.data.bevel_depth = .05
        self.assertEqual(installed(expected=[ring.name])["status"], "no_hit")
        # Same source and transform, but a separate collection instance.
        collection = bpy.data.collections.new("second copy")
        collection.objects.link(ring)
        instance = marker("assembly", (0, 0, 0))
        instance.instance_type = "COLLECTION"
        instance.instance_collection = collection
        self.assertEqual(installed(expected=[ring.name])["status"], "unverified")

    def test_evaluated_rejects_bad_sampling_and_blanket_contacts(self):
        for invalid in [{"members": []}, {"last": 0}, {"first": .5}, {"substeps": 0},
                        {"allowed_contacts": [{"pair": ["part", "wall"], "reason": " "}]},
                        {"allowed_contacts": [{"pair": ["part"], "reason": "Everywhere"}]}]:
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    installed(**invalid)

    def test_loose_curve_bounds_do_not_report_distant_open_surfaces(self):
        box("part", (0, 0, 0), (.1, .1, .1))
        curve = bpy.data.curves.new("lip", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = .01
        line = curve.splines.new("POLY")
        line.points.add(1)
        line.points[0].co, line.points[1].co = (-1, 0, 0, 1), (1, 0, 0, 1)
        lip = bpy.data.objects.new("lip", curve)
        bpy.context.scene.collection.objects.link(lip)
        lip.location.z = .3
        self.assertEqual(installed()["status"], "no_hit")
        lip.location.z = 0
        self.assertEqual(installed()["findings"][0]["result"], "surface_overlap")

    def test_intermediate_hinge_collision_and_unchanged_source(self):
        part = box("part", (2, 0, 0), (1.3, .25, .6))
        box("wall", (1.42, 1.42, 0), (.36, .44, .68))
        before = part.location.copy(), part.rotation_euler.copy(), part.scale.copy()
        config = motion("hinge", [0, 45, 90])
        self.assertEqual(results(fit.inspect(config)), ["no_hit", "surface_overlap", "no_hit"])
        self.assertEqual(before, (part.location, part.rotation_euler, part.scale))

    def test_transformed_slide_axis_and_containment(self):
        rig = marker("rig", (2, 1, 0))
        rig.rotation_euler.z = 1.57079632679
        rig.scale = (2, 1, .6)
        bpy.data.objects["origin"].parent = rig
        box("part", (2, 1, .05), (.24, .24, .25))
        box("wall", (2, 2.8, 0), (1, 1, 1))
        report = fit.inspect(motion("slide", [0, 1.8, 3.6], axis=(1, 0, 0)))
        self.assertEqual(results(report), ["no_hit", "containment", "no_hit"])
        self.assertAlmostEqual(report["motions"][0]["axis_world"][1], 1)
        self.assertAlmostEqual(report["motions"][0]["pivot_world"][0], 2)

    def test_real_boolean_opening_not_box_clearance(self):
        opening = box("wall", (0, 0, 0), (1, 4, 4))
        cut = box("cut", (0, 0, 0), (2, 1, 1))
        mod = opening.modifiers.new("Through opening", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = cut
        box("part", (-1, 0, 0), (.15, .55, .55))
        config = motion("slide", [0, .5, 1, 1.5, 2], axis=(1, 0, 0))
        self.assertEqual(results(fit.inspect(config)), ["no_hit"] * 5)
        mod.show_viewport = False
        bpy.context.view_layer.update()
        self.assertEqual(results(fit.inspect(config))[2], "containment")

        # A hidden cutter modifies the wall but is not itself a solid in the scene.
        cut.hide_set(True)
        cut.hide_render = True
        bpy.data.objects["part"].location.x = 0
        mod.show_viewport = True
        report = installed()
        self.assertEqual(report["status"], "no_hit")
        self.assertEqual(report["samples"][0]["pairs"], [{"pair": ["part", "wall"], "result": "no_hit"}])
        mod.show_viewport = mod.show_render = False
        self.assertEqual(installed()["findings"][0]["result"], "containment")

    def test_directional_section_reports_actual_faces_and_miss(self):
        a = box("inner", (0, .4, 0), (1, .2, 1))
        b = box("outer", (0, 1, 0), (1, .3, 1))
        parent = marker("panel datum", (4, 0, 0))
        a.parent = parent
        b.parent = parent
        box("decoy", (0, 0, 0))
        marker("start", (4.11, 0, .12)); marker("end", (4.11, 2, .12))
        check = {"name": "section", "start": "start", "end": "end",
                 "targets": ["decoy", "outer", "inner"]}
        s = fit.inspect({"sections": [check]})["sections"][0]
        self.assertIsNone(s["hits"]["decoy"])
        self.assertAlmostEqual(s["hits"]["inner"]["distance"], .3, places=5)
        self.assertAlmostEqual(s["surface_spacing"][0]["distance"], .55, places=5)
        self.assertAlmostEqual(s["hits"]["outer"]["position_world"][0], 4.11, places=5)

    def test_mating_gap_needs_opposing_faces(self):
        # A is a 0.2-unit thick foot, B a 0.4-unit thick support. Their
        # nominated mating faces are tested on the same line in both directions.
        a = box("A", (0, 0, .3), (1, 1, .2))
        box("B", (0, 0, 0), (2, 2, .4))
        marker("above", (.1, .12, 1))
        marker("below", (.1, .12, -1))
        config = {"sections": [
            {"name": "forward", "start": "above", "end": "below", "targets": ["A", "B"]},
            {"name": "reverse", "start": "below", "end": "above", "targets": ["A", "B"]},
        ]}
        for offset, expected in ((0, 0), (.3, .3), (-.05, -.05)):
            with self.subTest(offset=offset):
                a.location.z = .3 + offset
                bpy.context.view_layer.update()
                forward, reverse = fit.inspect(config)["sections"]
                # The weak original assertion passes all three arrangements.
                self.assertTrue(all(forward["hits"].values()))
                length = (Vector(forward["start_world"]) - Vector(forward["end_world"])).length
                gap = forward["hits"]["B"]["distance"] - (length - reverse["hits"]["A"]["distance"])
                self.assertAlmostEqual(gap, expected, places=5)
                self.assertEqual(-.001 <= gap <= .001, offset == 0)

    def test_disjoint_intervals_do_not_use_containment_rays(self):
        class UnexpectedTree:
            def overlap(self, _):
                self.fail_if_called()

            def find_nearest(self, _):
                self.fail_if_called()

            def fail_if_called(self):
                raise AssertionError("disjoint closed extents need no triangle or ray checks")

        first = UnexpectedTree(), [Vector((0, 0, 0))], ((0, 1), (0, 1), (0, 1))
        second = UnexpectedTree(), [Vector((0, 2, 0))], ((0, 1), (2, 3), (0, 1))
        self.assertEqual(fit.relation(first, second, True, True, 1e-6), "no_hit")

    def test_open_mesh_not_reported_clear(self):
        box("part", (0, 0, 0))
        bpy.ops.mesh.primitive_plane_add(location=(3, 0, 0))
        bpy.context.object.name = "wall"
        self.assertEqual(results(fit.inspect(motion("slide", [0, .3]))), ["surface_only"] * 2)

    def test_disconnected_shell_containment_detected(self):
        a = box("part", (0, 0, 0), (.3, .3, .3))
        b = box("detached", (3, 0, 0), (.3, .3, .3))
        a.select_set(True)
        bpy.context.view_layer.objects.active = b
        bpy.ops.object.join()
        b.name = "assembly"
        box("wall", (3, 0, 0), (1, 1, 1))
        self.assertEqual(results(fit.inspect(motion("slide", [0, .2], moving=("assembly",)))),
                         ["containment"] * 2)

    def test_rejects_empty_zero_axis_and_nonfinite_pose(self):
        box("part", (0, 0, 0))
        box("wall", (0, 0, 2))
        for bad in [motion("slide", [0, 1], moving=()),
                    motion("slide", [0, 1], axis=(0, 0, 0)),
                    motion("hinge", [0, float("inf")])]:
            with self.assertRaises(ValueError):
                fit.inspect(bad)


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(SceneFit)
    if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful():
        raise RuntimeError("Scene fit tests failed")
