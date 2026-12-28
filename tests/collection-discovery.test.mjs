import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {build} from '../scripts/build.mjs';
import {writeSources} from './helpers.mjs';

const common = {
  source: 'source', host_countries: ['FR'], eligible_countries: ['TR'],
  url: 'https://example.org/programme', status: 'unknown', summary: '',
  category: 'scholarships', kind: 'opportunity',
};

async function site(t, opportunities, pageSize = 30) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'youthopp-discovery-'));
  t.after(() => fs.rm(temp, {recursive: true, force: true}));
  const input = await writeSources(path.join(temp, 'datas'), {
    sources: [
      {source: 'source', name: 'Student desk', publisher_country: 'DE'},
      {source: 'empty', name: 'Empty publisher', publisher_country: 'BE'},
    ],
    opportunities,
  });
  const out = path.join(temp, 'out');
  const {routes} = await build({input, out, config: {pageSize}});
  const read = file => fs.readFile(path.join(out, file), 'utf8');
  return {routes, read, page: route => read(route + 'index.html')};
}

test('country links and worker bounds use actual category matches', async t => {
  const {routes, read, page} = await site(t, [
    {...common, id: 'fr', title: 'Study in France', host_countries: ['FR', 'FR']},
    {...common, id: 'cy', title: 'Cyprus publisher', publisher_country: 'CY',
      category: 'jobs', host_countries: ['PL']},
  ]);
  const scholarships = await page('/opportunities/scholarships/');
  const countries = await page('/opportunities/countries/');
  const worker = await read('_worker.js');
  const map = await read('sitemap-pages.xml');
  for (const route of ['/opportunities/scholarships/from/cy/',
    '/opportunities/scholarships/from/unknown/', '/opportunities/from/be/',
    '/opportunities/scholarships/unknown/', '/countries/unknown/',
    '/opportunities/scholarships/tr/']) {
    assert.ok(!routes.includes(route), route);
    for (const output of [scholarships, countries, worker, map, await page('/')]) {
      assert.ok(!output.includes(route), route);
    }
  }
  assert.match(scholarships, /href="\/opportunities\/scholarships\/from\/de\/"/);
  assert.match(scholarships, /href="\/opportunities\/scholarships\/fr\/"/);
  assert.ok((await page('/opportunities/scholarships/fr/')).includes('>1 result</strong>'));
  const destination = await page('/countries/fr/');
  assert.match(destination, /<title>Youth opportunities in France · YouthOpp/);
  assert.match(destination, /content="Youth opportunities in France\. Browse 1 listing\. Review/);
  assert.match(scholarships, /<title>Scholarships and study funding · YouthOpp/);
  const publishers = await page('/opportunities/scholarships/from/de/');
  assert.match(publishers, /<title>Scholarships from publishers in Germany/);
  assert.match(publishers, /The country refers to the publisher/);
  assert.doesNotMatch(publishers, /<title>Scholarships in Germany/);
  assert.match(await page('/opportunities/jobs/from/cy/'), /Cyprus publisher/);
  assert.match(countries, /href="\/opportunities\/from\/cy\/"/);
  assert.ok(routes.includes('/sources/countries/be/'));
  assert.ok(routes.includes('/sources/publisher/empty/'));
  assert.match(map, /\/opportunities\/scholarships\/fr\/<\/loc>/);
});

test('a stale asset cannot serve an absent country or a removed page', async t => {
  const {read} = await site(t, [{...common, id: 'fr', title: 'Study in France'}]);
  const code = await read('_worker.js');
  const {default: worker} = await import('data:text/javascript,' + encodeURIComponent(code));
  const env = {ASSETS: {fetch: () => new Response('cached page')}};
  const origin = 'https://youthopps.org';
  const request = (path, method = 'GET') =>
      worker.fetch(new Request(origin + path, {method}), env);
  const error = await read('404.html');
  for (const path of ['/opportunities/training/from/cy/',
    '/opportunities/volunteering/from/fr', '/opportunities/internships/from/gr/?page=1',
    '/opportunities/from/unknown/', '/opportunities/scholarships/it/index.html',
    '/countries/it/', '/countries/fr/page/2/', '/opportunities/scholarships/fr/page/2/']) {
    for (const method of ['GET', 'HEAD']) {
      const response = request(path, method);
      assert.equal(response.status, 404, path);
      assert.equal(response.headers.get('Location'), null);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
      assert.equal(await response.text(), method === 'HEAD' ? '' : error);
    }
  }
  for (const path of ['/opportunities/countries/', '/countries/fr/',
    '/opportunities/from/de/', '/opportunities/scholarships/fr/',
    '/opportunities/scholarships/from/de/', '/sources/countries/be/']) {
    assert.equal(await request(path).text(), 'cached page', path);
  }
  assert.equal(request('/countries/fr/page/1/').headers.get('Location'), origin + '/countries/fr/');
});

test('navigation remains crawlable while meaningful landing and detail pages stay submitted', async t => {
  const {read, page} = await site(t, [
    {...common, id: 'first', title: 'First placement', host_countries: []},
    {...common, id: 'second', title: 'Second placement', host_countries: []},
  ], 1);
  const map = await read('sitemap-pages.xml');
  const details = await read('sitemap-source-source.xml');
  const category = await page('/opportunities/scholarships/');
  const pageTwo = await page('/opportunities/scholarships/page/2/');
  // The client replaces results on navigation, leaving the introduction in place.
  for (const html of [category, pageTwo]) {
    assert.match(html, /Check the study level and intake first/);
    assert.match(html, /class="category-tabs context-links" aria-label="European opportunity guides"/);
    assert.ok(html.includes('href="/scholarships-in-europe/"'));
  }
  assert.match(category, /<a (?=[^>]*rel="next")(?=[^>]*href="\/opportunities\/scholarships\/page\/2\/")[^>]*>/);
  assert.match(category, /href="\/opportunities\/scholarships\/unknown\/"/);
  for (const route of ['/opportunities/scholarships/unknown/', '/countries/unknown/',
    '/opportunities/scholarships/page/2/', '/opportunities/page/2/']) {
    const html = await page(route);
    assert.ok(html.includes(`rel="canonical" href="https://youthopps.org${route}"`));
    assert.doesNotMatch(html, /noindex/);
    assert.ok(!map.includes(`${route}</loc>`));
  }
  assert.ok(map.includes('/sources/publisher/source/page/2/</loc>'));
  assert.ok(map.includes('/opportunities/scholarships/</loc>'));
  assert.ok(map.includes('/scholarships-in-europe/</loc>'));
  for (const id of ['first', 'second']) {
    assert.ok(details.includes(`/opportunity/${id}/</loc>`));
  }
});

test('relevant Europe links use destination, keep original titles and never guess a mixed language', async t => {
  const {page} = await site(t, [
    {...common, id: 'europe', title: 'Õppeprogramm & stipendium', language: 'et/en',
      summary: 'Same publisher notice', categories: ['scholarships', 'internships']},
    {...common, id: 'overseas', title: 'Overseas study', host_countries: ['US'],
      summary: 'Same publisher notice', language: 'en'},
    {...common, id: 'one', title: 'Local study', summary: 'A distinct, useful summary.'},
  ]);
  const european = await page('/opportunity/europe/');
  const overseas = await page('/opportunity/overseas/');
  assert.match(european, /class="category-tabs context-links" aria-label="Related opportunities"/);
  assert.match(european, /lang="und">Õppeprogramm &amp; stipendium/);
  assert.match(european, /href="\/study-in-europe\/"/);
  assert.match(european, /href="\/internships-in-europe\/"/);
  assert.match(european, /href="\/scholarships-in-europe\/"/);
  assert.doesNotMatch(overseas, /href="\/scholarships-in-europe\/"/);
  assert.match(await page('/opportunities/scholarships/'), /href="\/study-in-europe\/"/);
  assert.match(await page('/opportunities/internships/'), /href="\/internships-in-europe\/"/);
  assert.doesNotMatch(await page('/opportunities/jobs/'), /href="\/study-in-europe\/"/);
  assert.match(await page('/study-in-europe/'), /admissions deadline/);
  const description = html => html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.notEqual(description(european), description(overseas));
  assert.match(description(european), /Destination: France/);
  assert.equal(description(await page('/opportunity/one/')), 'A distinct, useful summary.');
  assert.match(european, /Same publisher notice/);
});
