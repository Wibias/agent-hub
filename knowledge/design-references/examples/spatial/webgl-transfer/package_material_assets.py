"""Extract byte-identical material inputs shared by distinct spatial packages."""
from collections import defaultdict
import hashlib
import math
import struct
from compression import _glb, _glb_bytes, _padded

EXT={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/ktx2":"ktx2"}


def raster_dimensions(mime,payload):
    if mime=="image/jpeg" and payload.startswith(b"\xff\xd8"):
        at=2
        while at<len(payload) and payload[at]==255:
            while at<len(payload) and payload[at]==255:
                at+=1
            if at>=len(payload):
                break
            marker=payload[at]
            at+=1
            if marker in (0xDA,0xD9) or at+2>len(payload):
                break
            size=int.from_bytes(payload[at:at+2],"big")
            if size<2 or at+size>len(payload):
                break
            if marker in (0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF) and size>=8:
                h,w=struct.unpack_from(">HH",payload,at+3)
                return w,h
            at+=size
    if mime=="image/webp" and len(payload)>=25 and payload[:4]==b"RIFF" and payload[8:12]==b"WEBP":
        kind=payload[12:16]
        if kind==b"VP8X" and len(payload)>=30:
            return 1+int.from_bytes(payload[24:27],"little"),1+int.from_bytes(payload[27:30],"little")
        if kind==b"VP8L" and payload[20]==0x2F:
            packed=int.from_bytes(payload[21:25],"little")
            return 1+(packed & 0x3FFF),1+((packed>>14) & 0x3FFF)
        if kind==b"VP8 " and len(payload)>=30 and payload[23:26]==b"\x9d\x01\x2a":
            return tuple(side & 0x3FFF for side in struct.unpack_from("<HH",payload,26))
    return None


def image_reserve(mime,payload):
    if mime=="image/png" and len(payload)>=24:
        w,h=struct.unpack_from(">II",payload,16)
    elif mime=="image/ktx2" and len(payload)>=28:
        w,h=struct.unpack_from("<II",payload,20)
    else:
        dimensions=raster_dimensions(mime,payload)
        if dimensions is None:
            if mime in ("image/jpeg","image/webp"):
                raise ValueError(f"Missing dimensions for {mime} material input")
            return max(len(payload)*8,256*256*4)
        w,h=dimensions
    if not (1<=w<=16384 and 1<=h<=16384):
        raise ValueError(f"Unbounded shared material input dimensions: {w}x{h}")
    return math.ceil(w*h*4*4/3)


def material_candidates(path):
    doc,buf=_glb(path.read_bytes())
    # The current exporter supports ordinary and Draco bufferViews. Unknown
    # layouts with raw buffer ranges cannot be repacked without interpretation.
    if "EXT_meshopt_compression" in doc.get("extensionsUsed", []):
        raise ValueError("Shared material extraction cannot repack meshopt ranges")
    references=set()
    def visit(value):
        if isinstance(value,dict):
            for key,child in value.items():
                if key=="bufferView" and type(child) is int:
                    references.add(child)
                elif key!="extras":
                    visit(child)
        elif isinstance(value,list):
            for child in value:
                visit(child)
    visit({k:v for k,v in doc.items() if k not in ("images","bufferViews")})
    result=[]
    for i,img in enumerate(doc.get("images",[])):
        mime=img.get("mimeType")
        idx=img.get("bufferView")
        if mime not in EXT or not isinstance(idx,int) or idx in references:
            continue
        view=doc["bufferViews"][idx]
        start=view.get("byteOffset",0)
        end=start+view["byteLength"]
        if not (0<=start<end<=len(buf)):
            raise ValueError(f"Invalid image range in {path.name}")
        payload=buf[start:end]
        rel=f"assets/{hashlib.sha256(payload).hexdigest()}.{EXT[mime]}"
        result.append((i,idx,rel,image_reserve(mime,payload)))
    return doc,buf,result


def sampler_variants(doc,index):
    # Distinct sampler/color combinations can allocate distinct native GPU storage.
    uses=set()
    def material_uses(node):
        if isinstance(node,dict):
            for name,child in node.items():
                if isinstance(child,dict) and name.lower().endswith("texture") and type(child.get("index")) is int:
                    yield child["index"],name.lower()
                elif name!="extras":
                    yield from material_uses(child)
        elif isinstance(node,list):
            for child in node:
                yield from material_uses(child)
    color={"basecolortexture","emissivetexture","specularcolortexture","sheencolortexture","diffuseTexture".lower()}
    for ti,role in material_uses(doc.get("materials",[])):
        texture=doc.get("textures",[])[ti]
        indices={texture.get("source")}
        indices.update(e.get("source") for e in texture.get("extensions",{}).values() if isinstance(e,dict))
        if index in indices:
            sampler_id=texture.get("sampler")
            sampler=doc.get("samplers",[])[sampler_id] if sampler_id is not None else {}
            uses.add(json_sampler(sampler,role in color))
    return uses


def json_sampler(sampler,is_color):
    return (sampler.get("magFilter",9729),sampler.get("minFilter",9987),
            sampler.get("wrapS",10497),sampler.get("wrapT",10497),is_color)


def externalize_material_assets(out,profiles):
    """profiles = [(package row, file path, dependency field)] for desktop/mobile."""
    owners=defaultdict(set)
    for row,path,_ in profiles:
        _,_,items=material_candidates(path)
        for _,_,name,_ in items:
            owners[name].add(row["id"])
    shared={name for name,rooms in owners.items() if len(rooms)>1}
    if not shared:
        return []
    (out/"assets").mkdir(exist_ok=True)
    metadata={}
    variants=defaultdict(set)
    for row,path,field in profiles:
        doc,buf,items=material_candidates(path)
        removed=set()
        inputs=set()
        for i,idx,name,reserve in items:
            if name not in shared:
                continue
            view=doc["bufferViews"][idx]
            start=view.get("byteOffset",0)
            end=start+view["byteLength"]
            if name not in metadata:
                (out/name).write_bytes(buf[start:end])
                metadata[name]=dict(path=name,bytes=end-start,decodedBytes=reserve)
            variants[name].update(sampler_variants(doc,i))
            img=doc["images"][i]
            img.pop("bufferView")
            img["uri"]=name
            removed.add(idx)
            inputs.add(name)
        if not removed:
            continue
        # Preserve numeric bufferView indices, including sparse and Draco
        # references. Replace only unused, exclusively image payload ranges.
        body=bytearray()
        for i,view in enumerate(doc["bufferViews"]):
            start=view.get("byteOffset",0)
            length=view["byteLength"]
            if not (0<=start<=start+length<=len(buf)) or view.get("buffer")!=0:
                raise ValueError(f"Invalid Blender bufferView in {path.name}")
            view["byteOffset"]=len(body)
            if i in removed:
                view["byteLength"]=1
                body.extend(b"\0"*4)
            else:
                body.extend(_padded(buf[start:start+length]))
        doc["buffers"][0]["byteLength"]=len(body)
        path.write_bytes(_glb_bytes(doc,bytes(body)))
        row[field]=sorted(inputs)
    for name,row in metadata.items():
        row["decodedBytes"]*=max(1,len(variants[name]))
    return [metadata[name] for name in sorted(metadata)]
