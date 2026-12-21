import { mkdirSync, writeFileSync } from 'node:fs';

export default class AccessibilityReporter {
  results = {};

  onTestCaseResult(testCase) {
    const report = testCase.meta().reports?.find(entry => entry.type === 'a11y');
    if (!report) return;
    this.results[testCase.name] = {
      status: report.status,
      engine: report.result.testEngine,
      violations: report.result.violations?.map(rule => rule.id),
    };
  }

  onTestRunEnd() {
    mkdirSync('captures/vitest', { recursive: true });
    writeFileSync('captures/vitest/a11y.json', JSON.stringify(this.results, null, 2));
  }
}
