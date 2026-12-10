"""Opt-in Night Meridian dense fixture: calibrated brass and engraved atlas stations."""
import math
import bpy
import numpy as np

TAU=math.tau


def _image(name, size, colorspace, rgba):
    image=bpy.data.images.new(name,size,size,alpha=False)
    image.colorspace_settings.name=colorspace
    source=np.empty((size,size,4),dtype=np.float32)
    source[:,:,:3]=rgba
    source[:,:,3]=1
    image.pixels.foreach_set(source.ravel()); image.update(); image.pack()
    return image


def _finish(label, base, metallic, tide):
    mat=tide.material(label,base,.54 if not metallic else .34,metallic)
    mat['dwa_ktx']=True
    mat['dwa_ktx_quality']=94
    mat['dwa_ktx_mobile_max']=1024
    n=2048
    alpha=np.linspace(0,1,n,endpoint=False,dtype=np.float32)
    x,y=alpha[None,:],alpha[:,None]
    # Large weathered zones, fine ruled marks, and bifurcating oxidized edges.
    grid=np.maximum((x*32)%1>.982,(y*24)%1>.982)
    major=np.maximum((x*8)%1>.992,(y*6)%1>.992)
    patina=.5+.5*np.sin(TAU*(x*1.35+y*.39+.21*np.sin(TAU*y)))
    grooves=.5+.5*np.cos(TAU*(x*111+.16*np.sin(TAU*y*117)))
    field=1+.22*(patina-.5)+.048*grooves
    rgb=field[:,:,None]*np.asarray(base,dtype=np.float32)
    rgb-=grid[:,:,None]*(.045 if not metallic else .085)
    rgb+=major[:,:,None]*np.array([.14,.095,.028],dtype=np.float32)
    color=_image(label+' | ruled surface · 2K',n,'sRGB',np.clip(rgb,0,1))
    n=1024
    p=np.linspace(0,1,n,endpoint=False,dtype=np.float32)
    a,b=p[None,:],p[:,None]
    sx=.085*np.sin(TAU*(a*111+.16*np.sin(TAU*b*117)))
    sy=.044*np.sin(TAU*(b*96+.17*np.sin(TAU*a*37)))
    normal=_image(label+' | microgroove normal · 1K',n,'Non-Color',
        np.stack((.5+sx,.5+sy,.5+.5*np.sqrt(np.maximum(0,1-4*(sx*sx+sy*sy)))),axis=-1))
    tree=mat.node_tree
    pbr=tree.nodes.get('Principled BSDF')
    tex=tree.nodes.new('ShaderNodeTexImage');tex.image=color
    tree.links.new(tex.outputs['Color'],pbr.inputs['Base Color'])
    normal_tex=tree.nodes.new('ShaderNodeTexImage');normal_tex.image=normal
    normal_node=tree.nodes.new('ShaderNodeNormalMap')
    normal_node.inputs['Strength'].default_value=.43
    tree.links.new(normal_tex.outputs['Color'],normal_node.inputs['Color'])
    tree.links.new(normal_node.outputs['Normal'],pbr.inputs['Normal'])
    return mat


def _grid(steps, size, style):
    nu,nv=steps;w,h=size
    vertices=[]
    for j in range(nv+1):
        v=j/nv
        for i in range(nu+1):
            u=i/nu
            p,q=(u-.5)*2,(v-.5)*2
            # Quarterwave instrument plate uses analytic crater shoulders;
            # southern atlas uses converging curving contours around two peaks.
            if style=='spectral':
                rr=math.hypot(p*.95,q*.78)
                depth=.110*math.exp(-5*rr**2)+.012*math.sin(66*rr)
                depth+=.053*math.exp(-17*((p+.55)**2+(q-.37)**2))
            else:
                aa=math.hypot(p-.22,q+.16)
                bb=math.hypot(p+.48,q-.22)
                depth=.125*math.exp(-7*aa**2)-.046*math.exp(-9*bb**2)+.009*math.cos(78*aa)
            envelope=(math.sin(math.pi*u)*math.sin(math.pi*v))**.35
            vertices.append((w*(u-.5),-.025-envelope*depth,h*(v-.5)))
    stride=nu+1
    faces=[(j*stride+i,j*stride+i+1,(j+1)*stride+i+1,(j+1)*stride+i) for j in range(nv) for i in range(nu)]
    return (vertices,faces),[(i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)]


def _ring(r,half_depth,steps,teeth):
    nu,nv=steps
    vertices=[]
    faces=[]
    coords=[]
    for j in range(nv+1):
        v=j/nv
        for i in range(nu+1):
            u=i/nu
            a=TAU*u
            b=TAU*v
            # Knurling physically belongs to the outer shoulder only.
            knurl=.006*(.30+.70*max(0,math.cos(b))**8)*math.cos(teeth*a)
            camber=.012*math.cos(b*2)+.004*math.sin(b*5)
            rad=r+.046*math.cos(b)+knurl+camber
            vertices.append((rad*math.cos(a),-half_depth*math.sin(b),rad*math.sin(a)))
            coords.append((u,v))
    stride=nu+1
    for j in range(nv):
        for i in range(nu):
            at=j*stride+i
            faces.append((at,at+1,at+stride+1,at+stride))
    return (vertices,faces),coords


def _skinned(tide,put,zone,name,form,material,origin):
    geometry,coords=form
    mesh=put(tide.mesh(name,geometry,material,None,origin),zone)
    layer=mesh.data.uv_layers.new(name='Calibrated face UV')
    for loop in mesh.data.loops:
        layer.data[loop.index].uv=coords[loop.vertex_index]
    for face in mesh.data.polygons:
        face.use_smooth=True
    return mesh


def add_dense_assets(scene,tide,put,box,words):
    """Four custom meshes in four separate packages; deliberately not instanced."""
    enamel=_finish('Bathymetric enamel',(.079,.222,.260),.18,tide)
    brass=_finish('Pantograph brass',(.64,.39,.148),.72,tide)
    placards=(
        ('plate-lab','SPECTRAL DATUM','spectral',(5.04,1.76,1.63),(1.63,1.07),(332,208)),
        ('instrument-bay','FIELD CONTOURS','atlas',(7.25,8.204,1.82),(2.02,.86),(352,210)),
    )
    for zone,title,style,(x,y,z),(w,h),detail in placards:
        box(zone,title+' recessed carrier',(x,y+.05,z),(w+.11,.15,h+.12),'iron',edge=.036)
        _skinned(tide,put,zone,title+' continuous engraved relief',_grid(detail,(w,h),style),enamel,(x,y-.025,z))
        for dx in (-w/2-.025,w/2+.025):
            box(zone,title+' brass rebate',(x+dx,y-.05,z),(.047,.06,h+.12),'brass',edge=.01)
        for dz in (-h/2-.029,h/2+.029):
            box(zone,title+' seated brass edge',(x,y-.05,z+dz),(w+.07,.06,.044),'brass',edge=.01)
        label_z=z-h*.5-.125 if style=='spectral' else z+h*.5+.045
        words(zone,title+' legend',title,(x-w*.46,y-.085,label_z),.079)
    annular=(
        ('chart-hall','ARC MINUTE CIRCLE',(-8.99,.56,1.53),.53,.062,(528,117),94),
        ('specimen','AZIMUTH COMPARATOR',(-5.09,8.48,1.55),.47,.077,(480,107),73),
    )
    for zone,title,(x,y,z),radius,half_depth,detail,teeth in annular:
        box(zone,title+' foot',(x,y-.01,.16),(1.35,.83,.32),'iron',edge=.05)
        for dx in (-radius*.59,radius*.59):
            box(zone,title+' seated yoke upright',(x+dx,y,.80),(.10,.18,1.13),'iron',edge=.015)
        box(zone,title+' recessed enamel scale',(x,y+.10,z),(radius*1.78,.086,radius*1.78),'teal',edge=.081)
        _skinned(tide,put,zone,title+' intricately knurled casting',
            _ring(radius,half_depth,detail,teeth),brass,(x,y,z))
        words(zone,title+' legend',title,(x-radius*.76,y-.096,z-.032),.084)
    scene["dwa_dense_fixture"]="Two individually engraved reliefs, two non-instanced knurled rings, shared 2K color and 1K normal families."
