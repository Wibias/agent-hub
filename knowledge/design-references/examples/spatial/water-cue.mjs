/** Draw non-interactive water crests at a committed event's normalized point. */
export function waterCrests(x, y, elapsed, { reducedMotion = false } = {}) {
  if (![x, y, elapsed].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1 || elapsed < 0) {
    throw new RangeError('Expected normalized water coordinates and elapsed milliseconds');
  }
  const depth = 0.4 + 0.6 * y;
  if (reducedMotion) return elapsed < 650 ? [{ x, y, rx: 12 * depth, ry: 4 * depth, opacity: .8 }] : [];
  return [0, 130, 260].flatMap(delay => {
    const age = (elapsed - delay) / 650;
    if (age < 0 || age >= 1) return [];
    const radius = depth * (7 + 34 * (1 - (1 - age) ** 2));
    return [{ x, y, rx: radius, ry: radius * (.26 + .08 * y), opacity: .9 * (1 - age) ** 1.4 }];
  });
}
