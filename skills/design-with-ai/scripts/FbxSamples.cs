using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

public static class FbxSamples {
    public static void Run() => Sample(false);
    public static void World() => Sample(true);

    static void Sample(bool world) {
        var path = "Assets/Actor.fbx";
        var importer = (ModelImporter)AssetImporter.GetAtPath(path);
        importer.animationCompression = ModelImporterAnimationCompression.Off;
        importer.SaveAndReimport();
        var clip = AssetDatabase.LoadAllAssetsAtPath(path).OfType<AnimationClip>()
            .Single(c => !c.name.StartsWith("__preview__"));
        var obj = UnityEngine.Object.Instantiate(AssetDatabase.LoadAssetAtPath<GameObject>(path));
        var skin = obj.GetComponentsInChildren<SkinnedMeshRenderer>(true).Single();
        var bones = skin.bones.Distinct().ToArray();
        clip.SampleAnimation(obj, 0);
        var r = bones.Select(b => b.localRotation).ToArray();
        var p = bones.Select(b => b.localPosition).ToArray();
        var file = world ? "../../world.csv" : "../../unity.csv";
        using var output = new StreamWriter(File.Open(Path.Combine(Application.dataPath,file),FileMode.CreateNew));
        output.WriteLine(world ? "t,name,x,y,z,qx,qy,qz,qw" : "t,kind,name,value");
        for (int i=0;i<=24;i++) {
            float t = clip.length*i/24;
            clip.SampleAnimation(obj,t);
            if (world) {
                foreach (var bone in bones) {
                    var v = bone.position;
                    var q = bone.rotation;
                    output.WriteLine(FormattableString.Invariant($"{t:R},{bone.name},{-v.x:R},{v.y:R},{v.z:R},{q.x:R},{-q.y:R},{-q.z:R},{q.w:R}"));
                }
                continue;
            }
            void Emit(string kind,string name,float value) =>
                output.WriteLine(FormattableString.Invariant($"{t:R},{kind},{name},{value:R}"));
            for(int j=0;j<bones.Length;j++) {
                Emit("angle",bones[j].name,Quaternion.Angle(r[j],bones[j].localRotation)*Mathf.Deg2Rad);
                Emit("travel",bones[j].name,Vector3.Distance(p[j],bones[j].localPosition));
            }
            for(int j=0;j<skin.sharedMesh.blendShapeCount;j++)
                Emit("morph",skin.sharedMesh.GetBlendShapeName(j),skin.GetBlendShapeWeight(j)/100);
        }
    }
}
