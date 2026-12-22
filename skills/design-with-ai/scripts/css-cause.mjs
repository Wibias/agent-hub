import { SourceMap } from 'node:module'

function candidate(rule, declaration, headers, maps, depth) {
  const { name, value, important, range } = declaration
  const header = headers.get(rule.styleSheetId)
  const url = header?.sourceURL || null
  const location = range && header ? {
    line: header.startLine + range.startLine + 1,
    column: range.startColumn + (range.startLine ? 0 : header.startColumn) + 1
  } : null
  let original = null
  if (location && url && !header.isInline && maps.has(url)) {
    const entry = new SourceMap(maps.get(url)).findEntry(location.line - 1, location.column - 1)
    if (entry?.generatedLine === location.line - 1 && entry.originalSource) {
      original = { source: entry.originalSource, line: entry.originalLine + 1, column: entry.originalColumn + 1 }
    }
  }
  return { depth, selector: rule.selectorList?.text ?? '<inline>', name, value,
    important: !!important, url, location, original, layers: rule.layers?.map(l => l.text) }
}

export async function cssCause(page, { selector, property, override, metric, expected, maps = new Map() }) {
  if (!['width','height','x','y','scrollWidth','scrollHeight'].includes(metric) ||
      !Number.isFinite(expected) || typeof override !== 'string' || !override.trim() ||
      typeof property !== 'string' || !/^(?:[a-z][a-z-]*|--[a-zA-Z_][\w-]*)$/.test(property)) throw Error('Invalid experiment')
  const session = await page.context().newCDPSession(page)
  const headers = new Map()
  session.on('CSS.styleSheetAdded', ({ header }) => headers.set(header.styleSheetId, header))
  try {
    await session.send('DOM.enable')
    await session.send('CSS.enable')
    const { root } = await session.send('DOM.getDocument')
    const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
    if (nodeIds.length !== 1) throw Error('Expected one target, got ' + nodeIds.length)
    const nodeId = nodeIds[0]
    const matched = await session.send('CSS.getMatchedStylesForNode', { nodeId })
    const candidates = []
    for (const [depth, group] of [matched, ...(matched.inherited ?? [])].entries()) {
      const rules = group.matchedCSSRules.map(match => match.rule)
      if (group.inlineStyle) rules.push({ style: group.inlineStyle })
      for (const rule of rules) {
        for (const d of rule.style.cssProperties) {
          if (d.disabled || d.parsedOk === false || !d.text) continue
          if (d.name === property || d.name.startsWith('--') ||
              d.longhandProperties?.some(p => p.name === property)) {
            candidates.push(candidate(rule, d, headers, maps, depth))
          }
        }
      }
    }
    const { object } = await session.send('DOM.resolveNode', { nodeId })
    const result = await session.send('Runtime.callFunctionOn', {
      objectId: object.objectId, returnByValue: true,
      arguments: [selector, property, override, metric].map(value => ({ value })),
      functionDeclaration: function(selector, property, override, metric) {
        const node = this
        if (!node.isConnected || document.querySelector(selector) !== node ||
            document.querySelectorAll(selector).length !== 1) throw Error('Target changed')
        if (!CSS.supports(property, override)) throw Error('Unsupported declaration')
        const measure = () => {
          const rect = node.getBoundingClientRect()
          return { computed: getComputedStyle(node).getPropertyValue(property),
            actual: metric.startsWith('scroll') ? node[metric] : rect[metric] }
        }
        if (!node.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
            !node.offsetWidth || !node.offsetHeight) throw Error('Hidden target')
        const raw = node.getAttribute('style')
        const before = measure()
        const draft = document.createElement('div').style
        draft.cssText = raw ?? ''
        let control, during
        try {
          // Inserting or normalizing the attribute can itself trigger selectors.
          node.setAttribute('style', draft.cssText)
          control = measure()
          draft.setProperty(property, override, 'important')
          node.setAttribute('style', draft.cssText)
          during = measure()
        } finally {
          if (raw === null) node.removeAttribute('style')
          else node.setAttribute('style', raw)
        }
        return { source: node.getAttribute('data-at'), component: node.getAttribute('data-in'),
          before, control, during, restored: measure(), intact: raw === node.getAttribute('style') }
      }.toString()
    })
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || 'Probe failed')
    const sample = result.result.value
    const { before, control, during, restored } = sample
    if (!sample.intact || before.actual !== restored.actual || before.computed !== restored.computed)
      throw Error('Unstable restoration ' + JSON.stringify(sample))
    if (before.actual !== control.actual || before.computed !== control.computed)
      throw Error('Style attribute control changed baseline')
    const supported = before.actual !== expected && during.actual === expected &&
      before.computed !== during.computed
    return { selector, property, override, metric, expected, ...sample, candidates, supported }
  } finally {
    await session.detach()
  }
}
