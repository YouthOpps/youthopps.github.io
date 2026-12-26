import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {isExpired} from '../assets/discovery.js';
import {build} from '../scripts/build.mjs';
import {loadData} from '../scripts/data.mjs';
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

test('missing listings share a searchable 404 without a replacement or index entry', async t => {
  const {read} = await fixture(t, [record('current', null),
    record('review', '3015-07-15'), record('past', '2020-01-01')]);
  const html = await read('404.html');
  assert.match(html, /listing may have been removed/);
  assert.match(html, /action="\/opportunities\/" method="get" role="search"/);
  assert.match(html, /name="q" type="search"/);
  assert.ok(html.includes('href="/">Back to home'));
  assert.ok(html.includes('href="/opportunity/current/"'));
  assert.doesNotMatch(html, /\/opportunity\/(review|past)\/|rel="canonical"|http-equiv="refresh"/i);
  assert.doesNotMatch(await read('_redirects'), /\/opportunity\//);
  assert.doesNotMatch(await read('_routes.json'), /\/opportunity\//);
  assert.doesNotMatch(await read('sitemap-pages.xml'), /\/404/);
  assert.ok(!JSON.parse(await read('build-report.json')).routes.includes('/404/'));
});

test('missing pages retain navigation when every record is under review', async t => {
  const {read} = await fixture(t, [record('review', '3015-07-15')]);
  const html = await read('404.html');
  assert.match(html, /Browse all opportunities/);
  assert.doesNotMatch(html, /Other opportunities|\/opportunity\/review/);
});

test('404 alternatives have a two-week margin and staggered dates without JavaScript', async t => {
  const time = Date.now();
  const later = days => new Date(time + days * 86_400_000).toISOString();
  const {read} = await fixture(t, [
    record('soon', later(2)), record('first', later(15)), record('same', later(15)),
    record('second', later(19)), record('third', later(22)), record('fourth', later(26)),
  ]);
  const html = await read('404.html');
  assert.match(html, /data-missing-alternatives/);
  const ids = [...html.matchAll(/class="row-title"[^>]+href="\/opportunity\/([^/]+)\//g)];
  assert.deepEqual(ids.map(match => match[1]), ['first', 'second', 'third']);
  assert.match(await read('opportunities/index.html'), /\/opportunity\/soon\//);
});

test('only 404 suggestions hide on load, interval, visibility change and page restore', async () => {
  const code = await fs.readFile(new URL('../assets/index.js', import.meta.url), 'utf8');
  let now = 100;
  const listeners = {};
  const listen = (event, fn) => { listeners[event] = fn; };
  const item = deadline => ({
    dataset: {deadline}, hidden: false, querySelectorAll: () => [],
    classList: {toggle() {}},
  });
  const suggestions = [item(99), item(101), item(102), item(103)];
  const normal = item(98);
  const section = {querySelectorAll: key => key === 'tr.opportunity' ? suggestions : []};
  const context = {
    Date: {now: () => now}, isExpired,
    setInterval(fn, ms) { assert.equal(ms, 30000); listeners.tick = fn; },
    window: {addEventListener: listen, matchMedia: () => ({matches: false, addEventListener() {}})},
    document: {
      addEventListener: listen,
      querySelectorAll(selector) {
        if (selector === '[data-missing-alternatives]') return [section];
        if (selector === '[data-deadline]') return [...suggestions, normal];
        return [];
      },
    },
  };
  vm.runInNewContext(code.replace(/^import .*?;\n/, ''), context);
  assert.deepEqual(suggestions.map(row => row.hidden), [true, false, false, false]);
  for (const event of ['tick', 'visibilitychange', 'pageshow']) {
    now = now === 100 ? 102 : now + 1;
    listeners[event]();
    assert.equal(suggestions.filter(row => row.hidden).length, now - 100);
    assert.equal(section.hidden, now === 104);
    assert.equal(normal.hidden, false);
  }
});

test('the generated Pages handler consolidates host and valid pages once', async t => {
  const calls = Array.from({length: 10}, (_, i) => record('listing-' + i, null));
  const {read} = await fixture(t, [...calls, record('listing-10', null)], 1);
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
      ['/docs/privacy/', '/docs/trust/'],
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
  const error = get(origin + root + '?page=12');
  assert.equal(error.status, 404);
  assert.equal(error.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await error.text(), await read('404.html'));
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
});
