import unreal as u
from pathlib import Path
root=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).parent
task=u.AssetImportTask()
task.filename=str(root/'unity/Assets/Actor.fbx')
task.destination_path='/Game/Probe'
task.automated=True
task.save=False
if u.EditorAssetLibrary.does_directory_exist('/Game/Probe'):
    raise RuntimeError('Use a fresh disposable project')
task.factory=u.FbxFactory()
opt=u.FbxImportUI()
opt.set_editor_property('automated_import_should_detect_type',False)
opt.set_editor_property('mesh_type_to_import',u.FBXImportType.FBXIT_SKELETAL_MESH)
opt.set_editor_property('import_as_skeletal',True)
opt.set_editor_property('import_animations',True)
opt.skeletal_mesh_import_data.set_editor_property('import_morph_targets', True)
task.options=opt
u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
assets=list(task.get_objects())
anim=u.load_object(None,'/Game/Probe/Actor_Anim.Actor_Anim')
if not isinstance(anim,u.AnimSequence) or anim.get_play_length() <= 0 or anim.get_editor_property('skeleton') != assets[0].get_editor_property('skeleton'):
    raise ValueError('Expected matching imported skeleton and Actor_Anim')

import json
lib=u.AnimationLibrary
names=lib.get_animation_track_names(anim)
first=[lib.get_bone_pose_for_time(anim,b,0,False) for b in names]
rows=[]
for i in range(25):
    t=anim.get_play_length()*i/24
    transforms=[lib.get_bone_pose_for_time(anim,b,t,False) for b in names]
    rows.append(dict(t=t,angle={str(b).lower():a.rotation.angular_distance(c.rotation) for b,a,c in zip(names,first,transforms)},travel={str(b).lower():a.translation.distance(c.translation)/100 for b,a,c in zip(names,first,transforms)}))
with (root/'unreal.json').open('x') as output:
    json.dump(rows,output,allow_nan=False)
