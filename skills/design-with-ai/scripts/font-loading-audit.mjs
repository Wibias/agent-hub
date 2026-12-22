import {readFile} from 'node:fs/promises';

// Supply the project's trusted web-vitals attribution IIFE before navigation.
export async function watchFontLoading(page, bundle) {
  const source = await readFile(bundle, 'utf8');
  await page.addInitScript({content: source + '\n;(' + install.toString() + ')()'});
}

function install() {
  if (window !== top || window.__fontAudit) return;
  const report = window.__fontAudit = {
    supported: PerformanceObserver.supportedEntryTypes.includes('layout-shift'),
    cls: null, target: null, shifts: [], fonts: []
  };
  for (const event of ['loading', 'loadingdone', 'loadingerror']) {
    document.fonts.addEventListener(event, e => report.fonts.push({
      event, ms: performance.now(), families: e.fontfaces.map(face => face.family)
    }));
  }
  if (!report.supported) return;
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) report.shifts.push({
      ms: e.startTime, score: e.value, recentInput: e.hadRecentInput,
      nodes: (e.sources ?? []).map(s => s.node?.id || s.node?.nodeName || null)
    });
  }).observe({type:'layout-shift', buffered:true});
  webVitals.onCLS(m => {
    report.cls = m.value;
    report.target = m.attribution?.largestShiftTarget ?? null;
  }, {reportAllChanges:true});
}

export function sampleFontLoading(page, selector) {
  return page.evaluate(selector => {
    const node = document.querySelector(selector);
    if (!node || !window.__fontAudit) throw Error('Missing audit or target: ' + selector);
    return {...window.__fontAudit, ms: performance.now(), status: document.fonts.status,
      bounds: node.getBoundingClientRect().toJSON(), family: getComputedStyle(node).fontFamily};
  }, selector);
}
