function validate({ viewport, regions }) {
  if (![viewport?.width, viewport?.height].every(n => Number.isInteger(n) && n > 0) ||
      !Array.isArray(regions) || !regions.length) throw Error('Expected viewport and regions')
  const seen = new Set()
  for (const { selector, rect = {}, styles = {}, noOverflow = false } of regions) {
    if (typeof selector !== 'string' || !selector.trim() || seen.has(selector) ||
        typeof noOverflow !== 'boolean' ||
        ![rect, styles].every(value => value && typeof value === 'object' && !Array.isArray(value)) ||
        (!Object.keys(rect).length && !Object.keys(styles).length && !noOverflow) ||
        !Object.entries(rect).every(([k, v]) => ['x', 'y', 'width', 'height'].includes(k) && Number.isFinite(v)) ||
        !Object.entries(styles).every(([k, v]) => k && typeof v === 'string' && v.trim())) {
      throw Error('Expected unique selectors and explicit rectangle, CSS or overflow checks')
    }
    seen.add(selector)
  }
}

export async function designSourceDiff(page, contract) {
  validate(contract)
  return page.evaluate(async ({ viewport, regions }) => {
    await document.fonts.ready
    if (innerWidth !== viewport.width || innerHeight !== viewport.height) {
      throw Error('Reference viewport mismatch')
    }
    const findings = []
    const mappings = []
    for (const { selector, rect = {}, styles = {}, noOverflow } of regions) {
      const nodes = document.querySelectorAll(selector)
      const node = nodes.length === 1 ? nodes[0] : null
      const mapping = {
        selector, source: node?.getAttribute('data-at') || null,
        component: node?.getAttribute('data-in') || null,
      }
      mappings.push(mapping)
      const check = (property, expected, actual) => {
        if (actual !== expected) findings.push({ ...mapping, property, expected, actual })
      }
      if (!node) {
        check('matches', 1, nodes.length)
        continue
      }
      const box = node.getBoundingClientRect()
      const css = getComputedStyle(node)
      check('visible', true, box.width > 0 && box.height > 0 &&
        node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      for (const [key, value] of Object.entries(rect)) check('rect.' + key, value, box[key])
      for (const [key, value] of Object.entries(styles)) check(key, value, css.getPropertyValue(key))
      if (noOverflow) check('overflow', false,
        node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight)
    }
    return { viewport, mappings, findings }
  }, contract)
}
