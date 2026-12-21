import { BoxGeometry, Mesh, Vector3 } from 'three'

const width = 960, height = 540

export function views(actor, boxes) {
  const objects = boxes.map(([l,r,n,f,b,t], i) => {
    const mesh = new Mesh(new BoxGeometry(r-l,t-b,f-n))
    mesh.position.set((r+l)/2,(b+t)/2,(n+f)/2)
    mesh.updateMatrixWorld()
    return [mesh, i ? [47,160,169] : [76,98,125]]
  })
  actor.traverse(mesh => {
    if (mesh.isMesh) objects.push([mesh, mesh.name === 'SuperHero_Male' ? [250,188,112] : [50,45,50]])
  })
  const pixels = Buffer.alloc(width*height*3)
  const depth = new Float32Array(width*height)
  const key = new Vector3(0.4,-1,0.6).normalize()
  const normal = new Vector3(), edge = new Vector3()
  function triangle(a,b,c,color,offset) {
    const dx = b.x-a.x, dy = b.y-a.y, ex = c.x-a.x, ey = c.y-a.y
    const det = dx*ey-dy*ex
    if (Math.abs(det)<1e-6) return
    const light = 0.46 + 0.54*Math.max(0, normal.subVectors(a,c).cross(edge.subVectors(b,c)).normalize().dot(key)*Math.sign(det))
    const x0 = Math.max(offset,Math.ceil(Math.min(a.x,b.x,c.x)))
    const x1 = Math.min(offset+479,Math.floor(Math.max(a.x,b.x,c.x)))
    const y0 = Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)))
    const y1 = Math.min(height-1,Math.floor(Math.max(a.y,b.y,c.y)))
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      const u = ((x-a.x)*ey-(y-a.y)*ex)/det
      const v = ((y-a.y)*dx-(x-a.x)*dy)/det
      if (u<0 || v<0 || u+v>1) continue
      const z = a.z + u*(b.z-a.z) + v*(c.z-a.z)
      const i = y*width+x
      if (depth[i] >= z) continue
      depth[i] = z
      for(let j=0;j<3;j++) pixels[i*3+j] = color[j]*light
    }
  }
  return () => {
    depth.fill(-Infinity)
    pixels.fill(Buffer.from([22,32,49]))
    for(const [mesh,color] of objects) {
      const g = mesh.geometry, ids = g.index.array
      const points = Array.from({length:g.attributes.position.count},(_,i) =>
        mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld))
      for(const offset of [0,480]) {
        const axis = offset ? new Vector3(0.61,0.36,1).normalize() : new Vector3(-1,0,0)
        const right = new Vector3().crossVectors(new Vector3(0,1,0),axis).normalize()
        const up = new Vector3().crossVectors(axis,right)
        const projected = points.map(p => {
          const q = p.clone().sub(new Vector3(0,1.43,0.45)).multiplyScalar(145)
          return new Vector3(offset+240+q.dot(right),270-q.dot(up),q.dot(axis))
        })
        for(let i=0;i<ids.length;i+=3) triangle(projected[ids[i]],projected[ids[i+1]],projected[ids[i+2]],color,offset)
      }
    }
    return pixels
  }
}
