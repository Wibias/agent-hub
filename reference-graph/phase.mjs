export function definePhase(id, role) {
  if (!Number.isInteger(id) || id < 1) throw new TypeError('phase id must be a positive integer');
  if (typeof role !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(role)) {
    throw new TypeError('phase role must be kebab-case');
  }
  return { id, role };
}
