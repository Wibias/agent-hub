import tempfile
import unittest
from pathlib import Path
from compression import _glb, _glb_bytes
from package_material_assets import externalize_material_assets

def glb(tmp,name,color,sampler=9729):
    pixel=b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x40\x00\x00\x00\x40"+bytes([color])*40
    binary=pixel+b"geomvary"
    doc={"asset":{"version":"2.0"},"buffers":[{"byteLength":len(binary)}],
         "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":len(pixel)},
                        {"buffer":0,"byteOffset":len(pixel),"byteLength":8}],
         "images":[{"name":"detailing", "mimeType":"image/png","bufferView":0}],
         "textures":[{"source":0,"sampler":0}],"samplers":[{"magFilter":sampler}],
         "materials":[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0}}}],
         "accessors":[{"bufferView":1,"count":1,"componentType":5126,"type":"SCALAR"}]}
    path=tmp/name
    path.write_bytes(_glb_bytes(doc,binary))
    return path,pixel

class MaterialAssets(unittest.TestCase):
    def test_extracts_only_cross_package_bytes_and_preserves_geometry_and_sampler(self):
        with tempfile.TemporaryDirectory() as t:
            tmp=Path(t)
            p,source=glb(tmp,"a.glb",1)
            q,_=glb(tmp,"b.glb",1,9728)
            unique,u=glb(tmp,"unique.glb",9)
            original=unique.read_bytes()
            a,b,c={"id":"west"},{"id":"east"},{"id":"north"}
            assets=externalize_material_assets(tmp,[(a,p,"materialAssets"),(b,q,"mobileMaterialAssets"),
                (c,unique,"materialAssets")])
            self.assertEqual(len(assets),1)
            path=assets[0]["path"]
            self.assertEqual(a["materialAssets"],[path])
            self.assertEqual(b["mobileMaterialAssets"],[path])
            self.assertEqual((tmp/path).read_bytes(),source)
            self.assertEqual(assets[0]["decodedBytes"],2*21846)
            self.assertEqual(unique.read_bytes(),original)
            for x in (p,q):
                doc,buf=_glb(x.read_bytes())
                self.assertEqual(doc["images"][0]["uri"],path)
                self.assertNotIn("bufferView",doc["images"][0])
                self.assertEqual(doc["accessors"][0]["bufferView"],1)
                self.assertEqual(buf[doc["bufferViews"][1]["byteOffset"]:][:8],b"geomvary")
                self.assertLess(len(buf),len(source))

    def test_does_not_extract_same_room_across_profiles(self):
        with tempfile.TemporaryDirectory() as t:
            tmp=Path(t)
            p,_=glb(tmp,"a.glb",1)
            q,_=glb(tmp,"a-mobile.glb",1)
            a={"id":"west"}
            self.assertEqual(externalize_material_assets(tmp,[(a,p,"materialAssets"),(a,q,"mobileMaterialAssets")]),[])

if __name__=="__main__":
    unittest.main()
