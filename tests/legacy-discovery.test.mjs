import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {build} from '../scripts/build.mjs';
import {loadData} from '../scripts/data.mjs';
import {programmeRedirects} from '../scripts/routes.mjs';
import {writeSources} from './helpers.mjs';

const origin = 'https://youthopps.org';
const root = '/opportunities/grants/';
const deadlines = ['2205-05-18', '2913-03-10', '3015-07-15', '3018-03-30',
  '3019-06-30'];
const record = (id, deadline) => ({
  id, source: 'opportunitydesk', title: 'Call ' + id, category: 'grants',
  summary: deadline ? 'Deadline ' + deadline : 'Rolling',
  url: 'https://example.org/' + id, kind: 'opportunity', deadline,
  status: deadline ? 'open' : 'unknown', host_countries: ['FR'],
  eligible_countries: ['IT'],
});

async function fixture(t, opportunities, pageSize = 30) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'youthopp-discovery-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const input = await writeSources(path.join(dir, 'datas'), {opportunities});
  const out = path.join(dir, 'site');
  await build({input, out, config: {url: origin, pageSize}});
  const read = file => fs.readFile(path.join(out, file), 'utf8');
  return {input, read};
}

test('reimport preserves suspicious records outside all recommendations', async t => {
  const records = deadlines.map((date, i) => record('review-' + i, date));
  const controls = [
    {...record('rolling', null), title: 'Ongoing since 2016'},
    record('ordinary', '2030-01-01'), record('boundary', '2100-12-31'),
    {...record('different-source', '2205-05-18'), source: 'other'},
  ];
  const {input, read} = await fixture(t, [...records, ...controls]);
  const first = await loadData(input);
  const second = await loadData(input);
  assert.deepEqual(first.opportunities, second.opportunities);
  const reviews = first.opportunities.filter(r => r.deadlineReview);
  assert.equal(reviews.length, 5);
  for (const review of reviews) {
    assert.equal(review.status, 'unknown');
    assert.equal(review.deadline, null);
    assert.ok(deadlines.includes(review.reportedDeadline));
    const html = await read('opportunity/' + review.id + '/index.html');
    assert.ok(html.includes('Deadline awaiting verification'));
    assert.ok(html.includes('href="' + review.url + '"'));
    assert.ok(!html.includes(review.reportedDeadline));
    assert.doesNotMatch(html, /data-deadline=|View original opportunity/);
  }
  const publisher = await read('sources/publisher/opportunitydesk/index.html');
  assert.match(publisher, /Deadlines awaiting verification/);
  for (const r of records) assert.ok(publisher.includes('/opportunity/' + r.id + '/'));
  for (const route of ['', 'opportunities/', 'opportunities/grants/',
    'countries/fr/', 'sources/publisher/opportunitydesk/']) {
    const html = await read(route + 'index.html');
    const body = html.match(/<tbody[^>]*>[\s\S]*?<\/tbody>/)[0];
    assert.doesNotMatch(body, /\/opportunity\/review-\d/);
    const index = await read(html.match(/data-(?:preview-)?index="([^"]+)"/)[1]);
    assert.doesNotMatch(index, /review-/);
    if (!route) {
      for (const item of controls) assert.ok(index.includes(item.id));
    }
  }
  assert.doesNotMatch(await read('feeds/all.xml'), /review-/);
  assert.doesNotMatch(await read('feeds/sources/opportunitydesk.xml'), /review-/);
  const corrected = {...records[0], deadline: '2025-05-18', summary: 'Updated'};
  await writeSources(input, {opportunities: [corrected]});
  const update = (await loadData(input)).opportunities.find(r => r.id === corrected.id);
  assert.equal(update.deadline, corrected.deadline);
  assert.equal(update.deadlineReview, false);
});

const programme = {
  ...record('at-grants-at-45436-0', null), source: 'at-grants-at',
  title: 'College of Europe - Funding of the Federal Chancellery',
  kind: 'programme-overview', url: 'https://grants.at/en/?=NDU0MzZfMF8w',
};

test('a stale, changed or restored programme must not redirect', () => {
  assert.deepEqual(programmeRedirects([], ''), {});
  for (const change of [{source: 'other'}, {title: 'New round'}, {url: 'https://example.org/'},
    {deadline: '2030-10-10'}, {kind: 'opportunity'}, {status: 'open'}]) {
    assert.deepEqual(programmeRedirects([{...programme, ...change}], ''), {});
  }
  const old = {...programme, id: 'at-grants-at-43429-0'};
  assert.deepEqual(programmeRedirects([old, programme], ''), {});
});

test('the generated Pages handler consolidates host and valid pages once', async t => {
  const calls = Array.from({length: 10}, (_, i) => record('listing-' + i, null));
  const {read} = await fixture(t, [...calls, programme], 1);
  const code = await read('_worker.js');
  const {default: worker} = await import('data:text/javascript,' + encodeURIComponent(code));
  const env = {ASSETS: {fetch: () => new Response('asset')}};
  const get = (url, method = 'GET') => worker.fetch(new Request(url, {method}), env);
  for (const host of [origin, 'https://www.youthopps.org', 'http://www.youthopps.org']) {
    for (const [from, to] of [
      [root + '?page=1', root],
      [root + '?page=2', root + 'page/2/'],
      [root + '?page=10', root + 'page/10/'],
      [root.slice(0, -1) + '?page=11', root + 'page/11/'],
      [root + 'fr/?q=x&page=3&eligible=IT&tag=a&tag=b',
        root + 'fr/page/3/?q=x&eligible=IT&tag=a&tag=b'],
      ['/sources/publisher/opportunitydesk/?page=2', '/sources/publisher/opportunitydesk/page/2/'],
      ['/opportunity/at-grants-at-43429-0/?from=a', '/opportunity/at-grants-at-45436-0/?from=a'],
      ['/docs/privacy/', '/docs/trust/'],
      ['/opportunity/at-grants-at-43429-0/index.html',
        '/opportunity/at-grants-at-45436-0/'],
    ]) {
      const response = get(host + from);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get('location'), origin + to);
      assert.equal(get(origin + to).status, 200);
    }
    for (const value of ['', '0', '-1', '+2', '1.2', '1e1', 'NaN', '2&page=3',
      '02', '12', '99999999999999999']) {
      const response = get(host + root + '?page=' + value, 'HEAD');
      assert.equal(response.status, 404);
      assert.equal(response.headers.get('location'), null);
      assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
    }
  }
  assert.equal(get('https://www.youthopps.org//external.invalid/?x=1')
      .headers.get('location'), origin + '//external.invalid/?x=1');
  assert.equal(get('https://preview.pages.dev/?page=2').status, 200);
  for (const route of ['/about', '/opportunities/countries', '/sources/countries',
    '/study-in-europe', '/opportunities/grants/page/10']) {
    const response = get('https://www.youthopps.org' + route + '?lang=de');
    assert.equal(response.headers.get('location'), origin + route + '/?lang=de');
  }
  assert.equal(get('https://www.youthopps.org/assets/style.css?v=1')
      .headers.get('location'), origin + '/assets/style.css?v=1');
  assert.equal(get(origin + '/contact/?page=2').status, 200);
  const second = await read(root + 'page/2/index.html');
  assert.ok(second.includes('rel="canonical" href="' + origin + root + 'page/2/"'));
  assert.ok(second.includes('rel="prev" href="' + root + '"'));
  assert.ok(second.includes('rel="next" href="' + root + 'page/3/"'));
  assert.doesNotMatch(await read('sitemap-pages.xml'), /www\.youthopps|[?&]page=|\/page\/1\//);
  assert.doesNotMatch(await read('sitemap-source-at-grants-at.xml'), /43429/);
});
