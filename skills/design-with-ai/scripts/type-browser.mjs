// Call after the application has settled. Use one unique, visible text leaf.
export async function renderedFonts(page, selector) {
  const leaf = page.locator(selector);
  await leaf.waitFor({ state: 'visible', timeout: 5000 });
  const style = await leaf.evaluate(async el => {
    if (el.children.length || !el.textContent.trim()) throw Error('Expected text leaf');
    el.getBoundingClientRect();
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(resolve));
    const css = getComputedStyle(el);
    return { text: el.textContent, family: css.fontFamily, weight: css.fontWeight,
      features: css.fontFeatureSettings, width: el.getBoundingClientRect().width };
  });
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const { root } = await session.send('DOM.getDocument');
    const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
    if (!fonts.some(f => f.glyphCount > 0)) throw Error('No rendered glyph evidence');
    return { ...style, fonts };
  } finally {
    await session.detach();
  }
}
