import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {zoneDraft} from './zone-rules.mjs';

const origin = 'https://youthopps.org';
const hosts = [origin, 'https://www.youthopps.org',
  'http://www.youthopps.org', 'http://youthopps.org'];

/** Exercise the emitted Pages module against the actual generated route set. */
export async function verifyRouting(out, routes) {
  const built = new Set(routes);
  const routing = JSON.parse(await fs.readFile(path.join(out, '_routes.json'), 'utf8'));
  assert.equal(routing.version, 1);
  assert.deepEqual(routing.exclude, []);
  assert.ok(routing.include.every(pattern => pattern.endsWith('*')));
  const invokes = route => routing.include.some(pattern =>
    route.startsWith(pattern.slice(0, -1)));
  for (const route of [...routes.filter(path => path.startsWith('/opportunity/')),
    '/', '/assets/style.css', '/feeds/all.xml', '/sitemap.xml', '/robots.txt']) {
    assert.ok(!invokes(route), 'Unexpected Function invocation: ' + route);
  }
  const draft = zoneDraft();
  assert.equal(draft.length, 2);
  assert.ok(draft.every(rule => !rule.enabled));
  const redirects = await fs.readFile(path.join(out, '_redirects'), 'utf8');
  assert.doesNotMatch(redirects, /\/opportunity\//);
  const missing = await fs.readFile(path.join(out, '404.html'), 'utf8');
  assert.ok(!built.has('/404/'));
  assert.match(missing, /name="robots" content="noindex"/);
  assert.match(missing, /action="\/opportunities\/" method="get"/);
  assert.doesNotMatch(missing, /rel="canonical"|http-equiv="refresh"/i);
  for (const [, href] of missing.matchAll(/href="(\/opportunity\/[^"]+)"/g)) {
    assert.ok(built.has(href), 'Missing alternative: ' + href);
  }
  const code = await fs.readFile(path.join(out, '_worker.js'), 'utf8');
  const {default: worker} = await import('data:text/javascript,' + encodeURIComponent(code));
  const env = {ASSETS: {fetch(request) {
    return new Response(null, {status: built.has(new URL(request.url).pathname) ? 200 : 404});
  }}};
  const get = url => worker.fetch(new Request(url), env);
  let pages = 0;
  let collections = 0;

  for (const route of routes) {
    if (route.startsWith('/opportunity/')) continue;
    const html = await fs.readFile(path.join(out, route, 'index.html'), 'utf8');
    const base = html.match(/class="collection" data-base="([^"]+)"/)?.[1];
    if (!base) continue;
    assert.ok(invokes(route), 'Unrouted collection: ' + route);
    const number = Number(route.match(/\/page\/(\d+)\/$/)?.[1] || 1);
    const page = n => n === 1 ? base : base + 'page/' + n + '/';
    assert.equal(route, page(number));
    assert.ok(html.includes('rel="canonical" href="' + origin + route + '"'), route);
    const nav = html.match(/<nav class="pagination"[^>]*>(.*?)<\/nav>/s)[1];
    assert.doesNotMatch(nav, /[?&]page=/);
    for (const [rel, n] of [['prev', number - 1], ['next', number + 1]]) {
      const expected = n > 0 && built.has(page(n)) ? page(n) : undefined;
      const actual = nav.match(new RegExp('rel="' + rel + '" href="([^"]+)"'))?.[1];
      assert.equal(actual, expected, route + ' ' + rel);
    }
    for (const host of hosts) {
      const response = await get(host + base + '?page=' + number + '&utm_source=check');
      assert.equal(response.status, 301, route);
      const target = response.headers.get('location');
      assert.equal(target, origin + route + '?utm_source=check');
      assert.equal((await get(target)).status, 200, target);
    }
    if (!built.has(page(number + 1))) {
      const invalid = await get(origin + base + '?page=' + (number + 1));
      assert.equal(invalid.status, 404, base);
      assert.equal(await invalid.text(), missing);
      collections++;
    }
    pages++;
  }
  assert.ok(pages && collections);
  console.log(JSON.stringify({pages, collections, checkedHosts: hosts.length,
    staticHtml: routes.filter(route => !invokes(route)).length,
    functionHtml: routes.filter(invokes).length, draftRules: draft.length,
    maxExpression: Math.max(...draft.map(rule => rule.expression.length))}));
}
