export function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}
