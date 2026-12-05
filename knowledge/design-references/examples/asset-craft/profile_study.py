"""Original desk-light study: compare primitive and profile-built objects.
Standard-library OBJ/MTL authoring; meters, Z up, named editable parts.
No external asset, network request, Blender add-on, or production dependency.
"""
import argparse
import math
from pathlib import Path

PALETTE = {
    'enamel': ((0.09, 0.26, 0.25), 0.35, 0.28),
    'brass': ((0.69, 0.48, 0.23), 0.76, 0.29),
    'dark': ((0.035, 0.045, 0.052), 0.15, 0.63),
    'ivory': ((0.83, 0.79, 0.65), 0.0, 0.50),
}

def add(a,b): return tuple(x+y for x,y in zip(a,b))
def mul(a,k): return tuple(x*k for x in a)
def sub(a,b): return add(a,mul(b,-1))
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a): return mul(a,1/math.sqrt(sum(x*x for x in a)))
def basis(axis):
    z=unit(axis); x=unit(cross((0,1,0) if abs(z[1])<.9 else (1,0,0),z)); return x,cross(z,x),z

def transform(v, origin, axis):
    x,y,z=basis(axis)
    return [add(origin,add(add(mul(x,a),mul(y,b)),mul(z,c))) for a,b,c in v]

def lathe(profile, origin=(0,0,0), axis=(0,0,1), segments=64):
    """Revolve an ordered closed section in radius/height. Axis points are poles.
    Omit a duplicate closing point. Section order: bottom outside -> top -> inside.
    """
    if len(profile)<3 or segments<3 or any(r<0 for r,z in profile): raise ValueError('invalid section')
    verts=[]; rings=[]; faces=[]
    for r,z in profile:
        start=len(verts)
        if r==0: verts.append((0,0,z)); rings.append([start]*segments)
        else:
            verts.extend((r*math.cos(k*math.tau/segments),r*math.sin(k*math.tau/segments),z) for k in range(segments))
            rings.append(list(range(start,start+segments)))
    for i,a in enumerate(rings):
        b=rings[(i+1)%len(rings)]
        for k in range(segments):
            j=(k+1)%segments
            face=tuple(dict.fromkeys((a[k],a[j],b[j],b[k])))
            if len(face)>=3: faces.append(face)
    return transform(verts,origin,axis),faces

def rod(a,b,r):
    length=math.dist(a,b)
    return lathe([(0,0),(r,0),(r,length),(0,length)],a,sub(b,a),32)

def sweep(points,r,segments=32):
    """Circular tube along a smooth XZ-plane centerline. End caps are real faces."""
    if len(points)<2 or r<=0 or segments<3 or any(abs(p[1]-points[0][1])>1e-9 for p in points):
        raise ValueError('expected an XZ-plane centerline, positive radius and at least three segments')
    verts=[]; faces=[]
    for i,p in enumerate(points):
        t=unit(sub(points[min(i+1,len(points)-1)],points[max(i-1,0)])); x,y,_=basis(t)
        verts.extend(add(p,add(mul(x,r*math.cos(j*math.tau/segments)),mul(y,r*math.sin(j*math.tau/segments)))) for j in range(segments))
    for i in range(len(points)-1):
        for k in range(segments):
            j=(k+1)%segments; a=i*segments; b=a+segments
            faces.append((a+k,a+j,b+j,b+k))
    faces.extend((tuple(reversed(range(segments))),tuple(range((len(points)-1)*segments,len(points)*segments))))
    return verts,faces

def bezier(a,b,c,d,steps=64):
    return [tuple((1-t)**3*a[i]+3*(1-t)**2*t*b[i]+3*(1-t)*t*t*c[i]+t**3*d[i] for i in range(3)) for t in (j/steps for j in range(steps+1))]

def lamp(refined):
    parts=[]
    def put(name,material,mesh): parts.append((name,material,*mesh))
    axis=(-.4,0,.916515); top=(.06,0,.50); mouth=sub(top,mul(axis,.14))
    if not refined:
        put('Base','enamel',lathe([(0,0),(.125,0),(.125,.047),(0,.047)]))
        put('Stem','brass',rod((0,0,.047),(0,0,.5),.012))
        put('Arm','brass',rod((0,0,.5),top,.012))
        put('Solid shade','enamel',lathe([(0,0),(.115,0),(.115,.14),(0,.14)],mouth,axis))
        return parts
    put('Rubber foot','dark',lathe([(0,0),(.119,0),(.123,.003),(.123,.008),(0,.008)]))
    put('Spun enamel base','enamel',lathe([(0,.008),(.120,.008),(.126,.012),(.126,.018),(.123,.022),(.113,.029),(.088,.035),(.059,.040),(.035,.047),(.024,.050),(0,.050)]))
    put('Base seam','brass',lathe([(.123,.013),(.127,.013),(.127,.017),(.123,.017)]))
    put('Stem seat','brass',lathe([(0,.045),(.026,.045),(.026,.053),(.020,.058),(.017,.077),(0,.077)]))
    put('Bent tubular neck','brass',sweep(bezier((0,0,.065),(-.035,0,.36),(-.055,0,.69),top),.0105))
    put('Shade socket','brass',lathe([(0,.105),(.027,.105),(.033,.111),(.033,.128),(.025,.135),(.019,.15),(0,.15)],mouth,axis))
    # Flared, hollow section: interior is not a painted disk. Actual shell thickness.
    outer=[(.115,0),(.116,.004),(.114,.009),(.105,.025),(.094,.046),(.080,.070),(.065,.092),(.050,.111),(.034,.125),(.026,.131)]
    inner=[(.023,.128),(.031,.122),(.047,.108),(.062,.089),(.077,.067),(.091,.043),(.102,.023),(.111,.006),(.111,0)]
    put('Spun hollow shade','enamel',lathe(outer+inner,mouth,axis))
    # A thin interior reflector stays inset from the opening.
    put('Ivory reflector','ivory',lathe([(.110,.006),(.102,.024),(.091,.044),(.077,.068),(.062,.090),(.047,.109),(.031,.123),(.024,.128),(.023,.126),(.030,.121),(.046,.107),(.061,.088),(.076,.066),(.090,.042),(.101,.022),(.109,.006)],mouth,axis))
    put('Rolled brass lip','brass',lathe([(.109,-.001),(.113,-.003),(.118,0),(.119,.004),(.116,.008),(.113,.007)],mouth,axis))
    put('Opal light diffuser','ivory',lathe([(0,.082),(.028,.082),(.044,.088),(.05,.101),(.041,.114),(0,.118)],mouth,axis))
    put('Switch bezel','brass',lathe([(0,.030),(.014,.030),(.014,.035),(.011,.038),(0,.038)],(.075,-.04,0)))
    put('Switch knob','dark',lathe([(0,.036),(.009,.036),(.010,.043),(.008,.047),(0,.047)],(.075,-.04,0),segments=32))
    return parts

def write_obj(parts, out):
    """Each part stays separately named on import; MTL is only a starting palette."""
    out=Path(out); lines=['mtllib '+out.with_suffix('.mtl').name]; index=1
    for name,mat,verts,faces in parts:
        lines.extend(['o '+name.replace(' ','_'),'usemtl '+mat])
        lines.extend('v %.8f %.8f %.8f'%v for v in verts)
        lines.append('s 1')
        lines.extend('f '+' '.join(str(index+i) for i in face) for face in faces)
        index+=len(verts)
    out.write_text('\n'.join(lines)+'\n',encoding='utf-8')
    mtl=[]
    for name,(color,metal,rough) in PALETTE.items():
        mtl.extend([f'newmtl {name}','Kd %.4f %.4f %.4f'%color,'Ks %.4f %.4f %.4f'%((metal,)*3),f'Ns {max(1, (1-rough)*300):.4f}','illum 2',''])
    out.with_suffix('.mtl').write_text('\n'.join(mtl),encoding='utf-8')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('out',type=Path); args=p.parse_args()
    args.out.mkdir(parents=True,exist_ok=False)
    for variant,refined in [('primitive',False),('profiled',True)]: write_obj(lamp(refined),args.out/(variant+'.obj'))
