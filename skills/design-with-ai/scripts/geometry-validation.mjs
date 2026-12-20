// Run from the consuming project. Input is data, never import a supplied scene as code.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const local = createRequire(resolve('package.json'))
const { Vector3, Line3, Box3, Ray, BufferGeometry, Float32BufferAttribute } = local('three')
const { MeshBVH } = local('three-mesh-bvh')

function point(value) {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) {
    throw Error('Expected three finite world coordinates')
  }
  return new Vector3(...value)
}

export function checkPath({ triangles, path, radius }) {
  if (!Array.isArray(triangles) || !triangles.length || !Array.isArray(path) ||
      path.length < 2 || !Number.isFinite(radius) || radius <= 0) {
    throw Error('Need triangle soup, two or more positions and a positive clearance')
  }
  const vertices = []
  for (const tri of triangles) {
    if (!Array.isArray(tri) || tri.length !== 3) throw Error('Invalid triangle')
    const [a,b,c] = tri.map(point)
    if (!new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a)).lengthSq()) {
      throw Error('Degenerate proxy')
    }
    vertices.push(...a.toArray(), ...b.toArray(), ...c.toArray())
  }
  const geometry = new BufferGeometry()
  const positions = new Float32BufferAttribute(vertices, 3)
  if (!positions.array.every(Number.isFinite)) throw Error('Proxy exceeds float32 range')
  geometry.setAttribute('position', positions)
  const tree = new MeshBVH(geometry)
  const points = path.map(point)
  const blocked = []
  for (let i = 1; i < points.length; ++i) {
    const line = new Line3(points[i-1], points[i])
    const box = new Box3().setFromPoints([line.start, line.end]).expandByScalar(radius)
    const ray = new Ray(line.start, line.delta(new Vector3()).normalize())
    const hit = new Vector3()
    const length = line.distance()
    const contact = tree.shapecast({
      intersectsBounds: bounds => bounds.intersectsBox(box),
      intersectsTriangle: tri => {
        if (!length) return tri.distanceToPoint(line.start) <= radius
        // Edge and endpoint distances alone can miss a crossing through the face.
        if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hit) &&
            hit.distanceTo(line.start) <= length) return true
        return tri.closestPointToSegment(line) <= radius
      }
    })
    if (contact) blocked.push(i - 1)
  }
  return { segments: points.length - 1, blocked }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = checkPath(JSON.parse(readFileSync(process.argv[2], 'utf8')))
  console.log(JSON.stringify(result))
  if (result.blocked.length) process.exitCode = 1
}
