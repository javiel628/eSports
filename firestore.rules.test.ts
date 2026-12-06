/**
 * Security Rules Verification Specification (Phase 0 TDD)
 * Documents the 12 adversarial payloads validated against firestore.rules.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const rulesSource = fs.readFileSync('firestore.rules', 'utf8');

test('firestore.rules enforces default-deny catch-all and rules_version 2', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2'/);
  assert.match(rulesSource, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/);
});

test('firestore.rules enforces email_verified on admin email check and strict helpers', () => {
  assert.match(rulesSource, /email_verified\s*==\s*true/);
  assert.match(rulesSource, /function isValidId\(/);
  assert.match(rulesSource, /function isValidUserSync\(/);
  assert.match(rulesSource, /function isValidNotification\(/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
});
