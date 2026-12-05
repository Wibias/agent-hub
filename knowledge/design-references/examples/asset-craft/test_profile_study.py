import collections
import math
import tempfile
import unittest
from pathlib import Path
from profile_study import lamp, lathe, write_obj, cross, sub


class ProfileStudyTests(unittest.TestCase):
    def test_closed_positive_volume_parts(self):
        for refined in (False, True):
            for name, _, vertices, faces in lamp(refined):
                with self.subTest(part=name):
                    edges = collections.Counter()
                    signed_volume = 0.0
                    for face in faces:
                        self.assertEqual(len(face), len(set(face)))
                        self.assertTrue(all(0 <= i < len(vertices) for i in face))
                        for a,b in zip(face, face[1:]+face[:1]):
                            edges[a,b] += 1
                        for i in range(1,len(face)-1):
                            a,b,c = (vertices[j] for j in (face[0],face[i],face[i+1]))
                            n = cross(sub(b,a),sub(c,a))
                            self.assertGreater(sum(x*x for x in n), 1e-20)
                            signed_volume += sum(x*y for x,y in zip(a,cross(b,c)))/6
                    for (a,b), count in edges.items():
                        self.assertEqual(count,1)
                        self.assertEqual(edges[b,a],1)
                    self.assertGreater(signed_volume,0)

    def test_hollow_section_has_real_inner_wall_and_open_center(self):
        # Closed annular section: no vertex or cap through the hole.
        vertices, faces = lathe([(0.1,0),(0.1,.05),(.09,.05),(.09,0)],segments=32)
        self.assertEqual(len(vertices),128)
        self.assertTrue(all(.09-1e-12 <= math.hypot(x,y) <= .1+1e-12 for x,y,z in vertices))
        self.assertTrue(all(len(f)==4 for f in faces))

    def test_export_preserves_named_parts_and_materials(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'profiled.obj'
            parts=lamp(True)
            write_obj(parts,path)
            lines=path.read_text().splitlines()
            self.assertEqual([x[2:] for x in lines if x.startswith('o ')], [p[0].replace(' ','_') for p in parts])
            self.assertEqual([x[7:] for x in lines if x.startswith('usemtl ')], [p[1] for p in parts])
            self.assertTrue(path.with_suffix('.mtl').is_file())
            self.assertEqual(sum(l.startswith('v ') for l in lines),sum(len(p[2]) for p in parts))


if __name__=='__main__':
    unittest.main()
