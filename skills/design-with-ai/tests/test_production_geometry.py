"""Optional Windows geometry checks in the documented CPython environment."""
import importlib.util
from pathlib import Path
import unittest


def available(*names):
    missing = [name for name in names if importlib.util.find_spec(name) is None]
    return unittest.skipIf(bool(missing), "Optional geometry packages: " + ", ".join(missing))


if importlib.util.find_spec("numpy"):
    import numpy as np


def tool(name):
    path = Path(__file__).resolve().parents[1] / "scripts" / (name+".py")
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ProductionGeometry(unittest.TestCase):
    @available("numpy", "ipctk")
    def test_swept_contact(self):
        audit = tool("continuous-contact").audit
        faces = np.array([[0,1,2], [3,4,5]])
        mesh = np.array([[-1,-1,0],[1,-1,0],[0,1,0],[0,0,.1],[.1,0,.1],[0,.1,.1]])
        motion = np.stack([mesh,mesh])
        motion[1,3:,2] = .2
        self.assertFalse(audit(motion,faces)["review"])
        motion[1,3:,2] = -.1
        self.assertEqual(audit(motion,faces)["interval"], [0,1])
        with self.assertRaises(ValueError):
            audit(motion,faces+1)

    @available("numpy")
    def test_orientation(self):
        compare = tool("cross-engine-motion").compare
        def pose(t, z):
            return dict(t=t, root=[0]*3, points={"joint":[0,1,0]}, stance=[],
                        rotations={"joint":[0,0,z,np.sqrt(1-z*z)]})
        a, b = [pose(0,0),pose(1,.5)], [pose(0,0),pose(1,-.5)]
        self.assertEqual(compare(a,a,None,.001,.1,True)[1]["flags"], [])
        self.assertEqual(compare(a,b,None,.001,.1,True)[1]["flags"], ["angle:joint"])

    @available("manifold3d")
    def test_shell(self):
        buildings = list(tool("build-parametric-world").street(6))
        self.assertEqual([len(h["sills"]) for h in buildings], [2,2,4,4,6,6])
        self.assertEqual({h["side"] for h in buildings}, {-1,1})

    @available("numpy", "manifold3d", "fast_simplification")
    def test_lod(self):
        from manifold3d import Manifold
        source = Manifold.sphere(1,32).to_mesh()
        a = np.array(source.vert_properties[:, :3], dtype=float)
        vertices, faces = tool("replay-lod").reduce(
            dict(vertices=np.stack((a,a*1.1)), faces=np.asarray(source.tri_verts)), .5)
        self.assertEqual(len(vertices), 2)
        self.assertLess(len(faces), len(source.tri_verts))


if __name__ == "__main__":
    unittest.main()
