import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectAuthoringResources, selectDesignDecisions } from '../scripts/decision-selection.mjs';

const catalog = JSON.parse(readFileSync(new URL('../patterns/spatial-resources.json', import.meta.url), 'utf8'));
const cases = [
  ['responsive', 'web-responsive', 'diagonal guides rails svg grid responsive alignment content edges', 'align-diagonal-guides'],
  ['hierarchy-reveal', 'interactive-3d', 'optical scan laser emitter projection reveal shared clock mask beam', 'project-scan-ui'],
  ['motion', 'interactive-3d', 'rain streak droplet impact rivulet curved rim water contact', 'rain-on-controls'],
  ['controls', 'interactive-3d', 'glass refraction lens bevel optical shader wet chromatic scene texture', 'refract-rain-glass'],
  ['spatial-camera', 'interactive-3d', 'snow ice flakes wind bokeh shutter depth buffer particle', 'render-depth-snow'],
];

for (const [topic, platform, constraints, name] of cases) {
  test('optional technique lookup: ' + name, () => {
    const request = { topic, platform, constraints, state: 'any', surface: 'editorial-experimental', limit: 2 };
    const [lead] = selectAuthoringResources(catalog, request);
    assert.equal(lead?.id, 'mengto-' + name);
    assert.equal(lead.resource, 'https://github.com/MengTo/skills/blob/2f8cb46167bec49ee3c4a6ca37972fc065b6b47e/agent-skills/web-design/' + name + '/SKILL.md');
    const evidence = selectDesignDecisions([], [], request);
    assert.deepEqual(evidence.decisions, []);
    assert.equal(evidence.requiresTargetedResearch, true);
    assert.equal(evidence.coverageGaps.length, 2);
    assert.ok(!Object.hasOwn(lead, 'visualVerified'));
    assert.ok(!Object.hasOwn(lead, 'evidenceClass'));
  });
}

test('specific existing local studies keep precedence for their existing job', () => {
  for (const [topic, constraints, id] of [
    ['spatial-camera', 'Blender baked workstation perspective', 'working-view'],
    ['spatial-camera', 'foreshortening line tilt readability clipped camera framing', 'readable-working-insert'],
    ['asset-identity', 'asset geometry modeling profile lathe sweep furniture hardware', 'profile-built-prop'],
    ['asset-identity', 'Blender hinge pivot clearance collision opening jamb mesh', 'scene-assembly-fit'],
    ['motion', 'fishing water ripple near far depth', 'environmental-feedback'],
    ['controls', 'selection material feedback focus', 'controls-with-a-physical-job'],
  ]) {
    const surface = id === 'environmental-feedback' ? 'realtime-multiplayer' : 'operator-control';
    assert.equal(selectAuthoringResources(catalog, {topic, platform: 'web-responsive', surface, constraints, limit: 2})[0]?.id, id);
  }
  assert.equal(new Set(catalog.map(r => r.id)).size, catalog.length);
});

const newCases = [
  ['spatial-camera', 'floorplan blueprint archival world coordinates footprint plan-to-scene', '3d-floorplan-intro', '3d'],
  ['spatial-camera', 'scroll tour chapters waypoints free orbit focal length Catmull-Rom', 'scroll-3d-scene-tour', '3d'],
  ['controls', 'liquid glass signed distance bevel normal rim popover segment DOM bounds WebGL lens', 'black-liquid-glass', 'ui'],
  ['asset-identity', 'canopy sightlines sun shaft shadow map scattering transmittance god rays mist', 'light-shallow-focus-groves', '3d'],
  ['asset-identity', 'wax seal impression mask closed geometry rolled lip translucency thickness incised', 'sculpt-wax-seals', '3d'],
];
for (const [topic, constraints, name, category] of newCases) {
  test('optional 3D technique lookup: ' + name, () => {
    const request = { topic, platform: 'interactive-3d', constraints, state: 'any', surface: 'editorial-experimental', limit: 2 };
    for (const q of [request, { ...request, topic: undefined }]) {
      const [lead] = selectAuthoringResources(catalog, q);
      assert.equal(lead?.id, 'mengto-' + name);
      assert.equal(lead.resource, 'https://github.com/MengTo/skills/blob/05c9baf082f31086c43b7d1d4824bba89c2974b4/agent-skills/' + category + '/' + name + '/SKILL.md');
      assert.ok(!Object.hasOwn(lead, 'evidenceClass'));
    }
    assert.equal(selectDesignDecisions([], [], request).requiresTargetedResearch, true);
  });
}

test('source identities are unique and none of the new leads becomes reviewed decision evidence', () => {
  assert.equal(new Set(catalog.map(r => r.id)).size, catalog.length);
  const external = catalog.filter(r => r.id.startsWith('mengto-'));
  assert.equal(external.length, 10);
  for (const record of external) {
    assert.ok(record.resource.includes('/blob/'));
    assert.ok(!Object.hasOwn(record, 'decisionEntries'));
    assert.ok(!Object.hasOwn(record, 'evidenceClass'));
  }
});
