/**
 * Return a CSS column-major homography that maps a local rectangle onto the
 * four normalized render corners [top-left, top-right, bottom-right, bottom-left].
 * Render and target must share the same crop and aspect ratio.
 */
export function projectPlane(corners, sourceWidth, sourceHeight, frameWidth, frameHeight) {
  if (
    ![sourceWidth, sourceHeight, frameWidth, frameHeight].every((n) => Number.isFinite(n) && n > 0) ||
    !Array.isArray(corners) || corners.length !== 4 ||
    !corners.every((p) => Array.isArray(p) && p.length === 2 &&
      p.every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
  ) throw new RangeError('Expected positive sizes and four on-frame normalized corners');

  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [corners[i], corners[(i + 1) % 4], corners[(i + 2) % 4]];
    const turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (turn < 1e-6) throw new RangeError('Projected plane is reversed, folded, or degenerate');
  }

  const [[x0,y0], [x1,y1], [x2,y2], [x3,y3]] = corners;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  if (Math.min(1 + g, 1 + h, 1 + g + h) <= 1e-6) {
    throw new RangeError('Projected plane crosses the view horizon');
  }
  return [
    (x1 - x0 + g*x1) * frameWidth/sourceWidth,
    (y1 - y0 + g*y1) * frameHeight/sourceWidth, 0, g/sourceWidth,
    (x3 - x0 + h*x3) * frameWidth/sourceHeight,
    (y3 - y0 + h*y3) * frameHeight/sourceHeight, 0, h/sourceHeight,
    0, 0, 1, 0,
    x0 * frameWidth, y0 * frameHeight, 0, 1,
  ];
}

export function cssMatrix(matrix) {
  if (!Array.isArray(matrix) || matrix.length !== 16 || !matrix.every(Number.isFinite)) {
    throw new RangeError('Expected a finite 4×4 CSS matrix');
  }
  return `matrix3d(${matrix.join(',')})`;
}

export function mountRegistration(corners, frame, observed) {
  const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  const { left, top, width, height } = frame ?? {};
  if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0 ||
      !Array.isArray(observed) || observed.length !== 4 || !observed.every(validPoint)) {
    throw new RangeError('Expected a visible image rect and four observed CSS pixel positions');
  }
  projectPlane(corners, 1, 1, width, height);
  return corners.map(([u, v], i) => {
    const expected = [left + u * width, top + v * height];
    const actual = observed[i];
    return { expected, actual, driftPx: Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) };
  });
}

/** Screen-space envelope of visible authored surface corners, not a raycast or WCAG verdict. */
export function measureProjectedFootprint(corners, width, height) {
  if (!Array.isArray(corners) || corners.length!==4 ||
      ![width,height].every(x=>Number.isFinite(x)&&x>0) ||
      !corners.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))) {
    throw new RangeError('Expected four projected pixel positions and a finite frame');
  }
  const perpendicular=(a,b,p)=>{
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(l<1e-6)return 0;
    return Math.abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/l;
  };
  const [a,b,c,d]=corners;
  return {
    readingSlopeDeg: Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,
    lineSeparationPx: Math.min(perpendicular(a,b,c),perpendicular(a,b,d)),
    crossSeparationPx: Math.min(perpendicular(a,d,b),perpendicular(a,d,c)),
    clipped: corners.some(([x,y])=>x<0||y<0||x>width||y>height),
  };
}
