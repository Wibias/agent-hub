"""Lightmap packing invariants without importing Blender."""
from itertools import combinations
import unittest
from atlas import pack, tile_size


class AtlasTest(unittest.TestCase):
    def test_world_density_with_bounds(self):
        for area, expected in [(0, 32), (1, 32), (4, 64), (30, 128), (500, 128)]:
            self.assertEqual(tile_size(area, 20, 128), expected)
        for area in (-1, float("nan")):
            with self.assertRaises(ValueError):
                tile_size(area, 20, 128)

    def test_pack_is_repeatable_and_keeps_zone_and_gutters(self):
        parts = [dict(id=str(n), zone="west" if n < 20 else "east",
                      size=[128,64,32][n%3]) for n in range(40)]
        pages = pack(parts, 512, 4)
        self.assertEqual(pages, pack(list(reversed(parts)), 512, 4))
        self.assertEqual(sorted(row["id"] for page in pages for row,_,_ in page["entries"]),
                         sorted(row["id"] for row in parts))
        for page in pages:
            self.assertLessEqual(max(page["width"],page["height"]),512)
            rects=[]
            for row,x,y in page["entries"]:
                n=row["size"]
                self.assertEqual(row["zone"],page["zone"])
                self.assertTrue(4<=x and 4<=y and x+n+4<=page["width"] and y+n+4<=page["height"])
                rects.append((x-4,y-4,x+n+4,y+n+4))
            for (a,b,c,d),(e,f,g,h) in combinations(rects,2):
                self.assertTrue(c<=e or g<=a or d<=f or h<=b)

    def test_oversized_is_explicit_error(self):
        with self.assertRaises(ValueError):
            pack([dict(id="wall",zone="west",size=128)],128,4)


if __name__=="__main__":
    unittest.main()
