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


class SceneFit(unittest.TestCase):
    def setUp(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        marker("origin", (0, 0, 0))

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
