/** Pure snap/commit contract. A preview is not a product state change. */
export function detentAt(angle, detents, slack = 0.13) {
  if (!Number.isFinite(angle) || !Array.isArray(detents) || !detents.length || angle < detents[0] - slack || angle > detents.at(-1) + slack) return -1;
  return detents.reduce((best, value, i) => Math.abs(angle - value) < Math.abs(angle - detents[best]) ? i : best, 0);
}

export function createDetentedAction(detents, { initial = 0, canSelect = () => true, publish = () => {} } = {}) {
  const values = [...detents];
  if (!values.length || values.some((v, i) => !Number.isFinite(v) || (i > 0 && v <= values[i - 1])) || !Number.isInteger(initial) || initial < 0 || initial >= values.length) {
    throw new RangeError('Detents must be finite, increasing and include the initial position');
  }
  let selected = initial;
  let preview = null;
  let dragging = false;
  function select(index, input) {
    if (!Number.isInteger(index) || index < 0 || index >= values.length || !canSelect(index)) return false;
    if (selected !== index) {
      selected = index;
      publish({ index, angle: values[index], input });
    }
    return true;
  }
  return {
    get selected() { return selected; },
    get dragging() { return dragging; },
    get angle() { return dragging && preview !== null ? preview : values[selected]; },
    begin() { dragging = true; preview = values[selected]; },
    move(angle) {
      if (!dragging || !Number.isFinite(angle)) return;
      preview = Math.max(values[0] - .13, Math.min(values.at(-1) + .13, angle));
    },
    cancel() { dragging = false; preview = null; },
    release(angle) {
      if (!dragging) return false;
      this.cancel();
      return select(detentAt(angle, values), 'pointer');
    },
    select,
  };
}

/** A target must lie in the working frame; a real nearest-mesh hit still decides occlusion. */
export function frameContains(point, halfSize, width, height) {
  return [point.x, point.y, point.z, halfSize, width, height].every(Number.isFinite)
    && point.z >= -1 && point.z <= 1
    && point.x - halfSize >= 0 && point.y - halfSize >= 0
    && point.x + halfSize <= width && point.y + halfSize <= height;
}
