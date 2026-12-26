import assert from 'node:assert/strict';
import test from 'node:test';
import {zoneDraft} from '../scripts/zone-rules.mjs';
import {bulkDraft} from '../scripts/bulk-rules.mjs';

const root = '/opportunities/';
const grants = root + 'grants/';
const routes = ['/', '/about/', '/docs/', root, root + 'page/2/',
  root + 'page/3/', grants, grants + 'page/2/'];

test('zone output is disabled, bounded and scoped to the YouthOpp hosts', () => {
  const draft = zoneDraft(routes);
  assert.equal(draft.length, 10);
  for (const rule of draft) {
    const value = rule.action_parameters.from_value;
    assert.equal(rule.enabled, false);
    assert.equal(rule.action, 'redirect');
    assert.equal(value.status_code, 301);
    assert.ok(rule.expression.includes('http.host'));
    assert.ok(rule.expression.length <= 4096);
    assert.ok(value.target_url.expression.startsWith('concat("https://youthopps.org",'));
    assert.doesNotMatch(value.target_url.expression, /regex_replace|remove_query_args/);
    if (rule.description.startsWith('YouthOpp HTTP')) {
      assert.match(rule.expression, /^not ssl and /);
      assert.ok(rule.expression.includes('len(http.request.uri.args["page"]) eq 1'));
      assert.equal(value.preserve_query_string, false);
      if (rule.description.includes('numbered')) {
        const group = bases => 'http.request.uri.path in {' + bases +
            '} and http.request.uri.args["page"][0] in ';
        assert.ok(rule.expression.includes(group(`"${root}" "${grants}"`) + '{"2"}'));
        assert.ok(rule.expression.includes(group(`"${root}"`) + '{"3"}'));
      }
    } else {
      assert.ok(rule.expression.startsWith('http.host eq "www.youthopps.org"'));
      assert.ok(rule.expression.includes('"/docs"'));
      assert.ok(rule.expression.includes('"/page/1"'));
      assert.ok(rule.expression.includes('"/opportunity/at-grants-at-43429-0"'));
      assert.ok(rule.expression.includes('"/opportunity/at-grants-at-44591-0"'));
      assert.equal(value.preserve_query_string, true);
    }
  }
  assert.ok(draft.at(-1).action_parameters.from_value.target_url.expression
      .includes('"*/index.html", "${1}/"'));
});

test('missing pages cannot be inserted into a zone draft', () => {
  const shrunk = zoneDraft(routes.filter(route => route !== grants + 'page/2/'));
  const rule = shrunk.find(rule => rule.description.endsWith('numbered first'));
  assert.ok(!rule.expression.includes(grants));
  assert.ok(!zoneDraft([root, '/about/']).some(r => r.description.includes('numbered')));
});

test('grouped bounds follow ties, gaps, reordering and growth on all five bases', () => {
  const bases = [root, grants, grants + 'from/at/', '/countries/unknown/', '/sources/'];
  for (const limits of [[363, 78, 38, 296, 3], [3, 5, 1, 5, 2], [1, 12, 9, 8, 12]]) {
    const built = bases.flatMap((base, i) => [base,
      ...Array.from({length: limits[i] - 1}, (_, n) => base + 'page/' + (n + 2) + '/'),
      base + 'page/' + (limits[i] + 2) + '/']);
    const draft = zoneDraft(built.reverse());
    const numbered = draft.filter(rule => rule.description.includes('numbered'));
    assert.equal(numbered.length, 4);
    for (const {expression} of numbered) {
      const seen = new Set();
      const groups = /http\.request\.uri\.path in \{([^}]+)\} and http\.request\.uri\.args\["page"\]\[0\] in \{([^}]+)\}/g;
      for (const [, paths, pages] of expression.matchAll(groups)) {
        for (const token of pages.split(' ')) {
          const n = Number(JSON.parse(token));
          assert.ok(!seen.has(n));
          seen.add(n);
          assert.equal(paths, bases.filter((_, i) => limits[i] >= n)
              .map(base => JSON.stringify(base)).join(' '));
        }
      }
      assert.deepEqual([...seen], Array.from({length: Math.max(...limits) - 1}, (_, i) => i + 2));
      assert.ok(expression.length <= 4096);
    }
  }
  const huge = Array.from({length: 1000}, (_, i) => root + 'page/' + (i + 2) + '/');
  assert.throws(() => zoneDraft([root, ...huge]), /expression length/);
});

const first = '/opportunity/at-grants-at-43429-0';
const second = '/opportunity/at-grants-at-44591-0';
const college = '/opportunity/at-grants-at-45436-0/';
const prize = '/opportunity/at-grants-at-45514-0/';
const pair = (from, to) => `${from} ${to} 301\n${from}/ ${to} 301\n`;

test('disabled Bulk draft uses only exact host and path pairs with the query intact', () => {
  const mappings = pair(first, college) + pair(second, prize) + '/other / 301\n';
  const {list, rule, items} = bulkDraft([college, prize, '/'], mappings);
  assert.equal(list.kind, 'redirect');
  assert.equal(rule.enabled, false);
  assert.equal(rule.action, 'redirect');
  assert.equal(rule.expression, 'http.host in {"youthopps.org" "www.youthopps.org"} and ' +
      'http.request.method in {"GET" "HEAD"} and http.request.full_uri in $' + list.name);
  assert.deepEqual(rule.action_parameters.from_list, {key: 'http.request.full_uri', name: list.name});
  assert.equal(items.length, 8);
  for (const [from, to] of [[first, college], [second, prize]]) {
    for (const host of ['youthopps.org', 'www.youthopps.org']) {
      for (const slash of ['', '/']) {
        const source = host + from + slash;
        const item = items.find(row => row.redirect.source_url === source);
        assert.deepEqual(item.redirect, {
          source_url: source, target_url: 'https://youthopps.org' + to, status_code: 301,
          include_subdomains: false, subpath_matching: false,
          preserve_path_suffix: false, preserve_query_string: true,
        });
      }
    }
  }
});

test('a stale, restored, incomplete or contradictory alias cannot enter Bulk Redirects', () => {
  const valid = pair(first, college);
  for (const mappings of ['', valid.split('\n')[0], valid + valid, valid.replace('301', '302'),
    pair(first, prize), pair(first, 'https://example.org/'), pair(first + '-extra', college)]) {
    assert.deepEqual(bulkDraft([college, prize], mappings).items, []);
  }
  for (const built of [[], [first, college], [first + '/', college]]) {
    assert.deepEqual(bulkDraft(built, valid).items, []);
  }
  assert.equal(bulkDraft([college], valid + pair(second, prize)).items.length, 4);
});
