import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { projectPlane } from './projection.mjs';

/** Measure the same proposed control box at named row/column positions in CSS pixels. */
export function measureSurface(view, frameWidth, frameHeight, planeWidth, planeHeight, boxWidth, boxHeight) {
  if (!view || ![view.width, view.height, frameWidth, frameHeight, planeWidth, planeHeight, boxWidth, boxHeight]
    .every(value => Number.isInteger(value) && value > 0 && value <= 32768) ||
    boxWidth > planeWidth || boxHeight > planeHeight) {
    throw new RangeError('Expected positive frame, plane, and control sizes (integers ≤32768), with control inside plane');
  }
  const scale = Math.min(frameWidth / view.width, frameHeight / view.height);
  const width = view.width * scale;
  const height = view.height * scale;
  const m = projectPlane(view.corners, planeWidth, planeHeight, width, height);
  const project = (x, y) => {
    const w = m[3] * x + m[7] * y + 1;
    return [
      (m[0] * x + m[4] * y + m[12]) / w + (frameWidth - width) / 2,
      (m[1] * x + m[5] * y + m[13]) / w + (frameHeight - height) / 2,
    ];
  };
  const px = v => Math.round(v * 10) / 10;
  const samples = [];
  for (const [row, y] of [['top', 0], ['mid', (planeHeight - boxHeight) / 2], ['bottom', planeHeight - boxHeight]]) {
    for (const [column, x] of [['left', 0], ['right', planeWidth - boxWidth]]) {
      const corners = [
        project(x, y), project(x + boxWidth, y),
        project(x + boxWidth, y + boxHeight), project(x, y + boxHeight),
      ];
      const [[a,b],[c,d],[e,f],[g,h]] = corners;
      const readingSlope = px(Math.atan2(d - b, c - a) * 180 / Math.PI);
      const perpendicular = (u, v) => Math.abs((c - a) * (v - b) - (d - b) * (u - a)) / Math.hypot(c - a, d - b);
      samples.push({
        row, column,
        readingSlopeDeg: readingSlope,
        lineSeparationPx: px(Math.min(perpendicular(e, f), perpendicular(g, h))),
        cornersPx: corners.map(point => point.map(px)),
      });
    }
  }
  return { camera: view.camera, viewportPx: [frameWidth, frameHeight], fit: 'contain', samples };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [frameW, frameH, planeW, planeH, boxW, boxH, ...paths] = process.argv.slice(2);
  if (!paths.length) {
    console.error('Usage: node surface-study.mjs frameW frameH planeW planeH boxW boxH camera.json [camera2.json ...]');
    process.exitCode = 1;
  } else {
    try {
      const sizes = [frameW, frameH, planeW, planeH, boxW, boxH].map(Number);
      const rows = paths.map(path => measureSurface(JSON.parse(readFileSync(path, 'utf8')), ...sizes));
      console.log(JSON.stringify(rows, null, 2));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
