"""Sample garment points against a closed oriented body in metres."""
import json
import sys
import igl
import numpy as np


def audit(data, minimum):
    faces = data["faces"]
    if faces.ndim != 2 or faces.shape[1] != 3 or faces.dtype.kind not in "iu" or not faces.size:
        raise ValueError("Need triangle indices")
    body, cloth = data["body"], data["cloth"]
    for mesh in (body, cloth):
        if mesh.ndim != 3 or mesh.shape[-1] != 3 or not mesh.size or not np.isfinite(mesh).all():
            raise ValueError("Expected finite frames x vertices x xyz")
    if faces.min() < 0 or faces.max() >= body.shape[1] or not np.isfinite(minimum) or minimum < 0:
        raise ValueError("Invalid indices or clearance")
    edges = np.vstack([faces[:,[i,(i+1)%3]] for i in range(3)])
    pairs, counts = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    if np.any(counts != 2) or len(np.unique(edges,axis=0)) != len(edges):
        raise ValueError("Expected closed consistently oriented surface")
    report = []
    for frame,(vertices,samples) in enumerate(zip(body,cloth,strict=True)):
        a,b,c = vertices[faces].transpose(1,0,2)
        if np.sum(a*np.cross(b,c)) <= 0 or np.any(np.linalg.norm(np.cross(b-a,c-a),axis=1)==0):
            raise ValueError("Inverted or degenerate body")
        distances = igl.signed_distance(samples.astype(float), vertices.astype(float),
            faces.astype(np.int64), igl.SIGNED_DISTANCE_TYPE_PSEUDONORMAL)[0]
        if not np.isfinite(distances).all():
            raise ValueError("Invalid distances")
        report.append(dict(frame=frame, minimum=float(distances.min()), vertex=int(distances.argmin()),
                           below=int(np.count_nonzero(distances < minimum))))
    return report


if __name__ == "__main__":
    with np.load(sys.argv[1], allow_pickle=False) as data:
        rows = audit(data, float(sys.argv[2]))
    print(json.dumps(rows))
    sys.exit(2 if any(r["below"] for r in rows) else 0)
