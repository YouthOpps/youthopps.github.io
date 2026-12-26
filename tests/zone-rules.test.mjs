import assert from 'node:assert/strict';
import test from 'node:test';
import {zoneDraft} from '../scripts/zone-rules.mjs';

test('www rules preserve the query and contain no IDs, page bounds or catalogue paths', () => {
  const rules = zoneDraft();
  assert.equal(rules.length, 2);
  for (const rule of rules) {
    const value = rule.action_parameters.from_value;
    assert.equal(rule.enabled, false);
    assert.equal(rule.action, 'redirect');
    assert.equal(value.status_code, 301);
    assert.equal(value.preserve_query_string, true);
    assert.ok(rule.expression.startsWith('http.host eq "www.youthopps.org"'));
    assert.ok(rule.expression.includes('args.names[*] eq "page"'));
    assert.ok(rule.expression.includes('args.names[*] contains "%"'));
    assert.ok(rule.expression.includes('"/page/1"'));
    assert.doesNotMatch(JSON.stringify(rule), /grants|opportunity\/|unknown|args\[|page=[0-9]/);
    assert.ok(value.target_url.expression.startsWith('concat("https://youthopps.org",'));
  }
  assert.ok(rules[0].expression.includes('not ends_with(http.request.uri.path, "/")'));
  assert.ok(rules[1].action_parameters.from_value.target_url.expression.includes('*/index.html'));
});
