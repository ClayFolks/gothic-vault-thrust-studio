// Made by Farbod Yekta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from '../web/engine.js';
const require = createRequire(import.meta.url);
const License = require('../web/license-core.js');

test('default arches are stable with thrust line inside the ring', () => {
  for (const type of ['gothic', 'roman', 'catenary']) {
    const r = E.analyze({ ...E.DEFAULT_ARCH, type });
    assert.ok(r.stable, type);
    assert.ok(r.maxEccentricityRatio <= 1 + 1e-6, type);
    assert.ok(r.geometricFS > 1, type);
  }
});
test('thin pointed arch forms a collapse mechanism', () => {
  const r = E.analyze({ ...E.DEFAULT_ARCH, thickness: 0.15 });
  assert.equal(r.stable, false);
  assert.ok(r.hinges.length >= 3);
});
test('catenary keeps thrust closer to centre than a circular arch', () => {
  const c = E.analyze({ ...E.DEFAULT_ARCH, type: 'catenary' });
  const r = E.analyze({ ...E.DEFAULT_ARCH, type: 'roman' });
  assert.ok(c.maxEccentricityRatio < r.maxEccentricityRatio);
});
test('license keys', () => {
  assert.ok(License.validate(License.buildKey('GVT', 'ABCDEFGH'), 'gothic-vault-thrust-studio').ok);
  assert.equal(License.validate(License.buildKey('HCS', 'ABCDEFGH'), 'gothic-vault-thrust-studio').ok, false);
});
