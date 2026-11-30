import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {build} from '../scripts/build.mjs';
import {writeSources} from './helpers.mjs';

test('Europe guides use dated destinations and match visible structured data', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'youthopp-guides-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const out = path.join(dir, 'site');
  const base = {
    category: 'internships', kind: 'opportunity', eligible_countries: ['TR'],
    host_countries: ['GB'], deadline: '2099-01-01', status: 'unknown',
    summary: 'Fixture', url: 'https://example.org/apply',
  };
  const opportunities = [
    {...base, id: 'match', title: 'Future European internship'},
    {...base, id: 'past', title: 'Elapsed internship', deadline: '2001-01-01'},
    {...base, id: 'missing', title: 'Undated internship', deadline: null},
    {...base, id: 'foreign', title: 'Non-European internship', host_countries: ['US']},
    {...base, id: 'overview', title: 'Programme overview', kind: 'programme-overview'},
  ];
  const input = await writeSources(path.join(dir, 'datas'), {opportunities,
    sources: [{source: 'fixture', publisher_country: 'DE'}]});
  await build({input, out, config: {pageSize: 1}});
  const page = name => fs.readFile(path.join(out, name, 'index.html'), 'utf8');
  const guide = await page('internships-in-europe');
  assert.match(guide, /Future European internship/);
  assert.match(guide, /Destination: United Kingdom/);
  assert.match(guide, /href="https:\/\/example.org\/apply"/);
  assert.doesNotMatch(guide, /Elapsed internship|Undated internship|Non-European internship|Programme overview/);
  const graph = JSON.parse(guide.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  const collection = graph['@graph'].find(item => item['@type'] === 'CollectionPage');
  assert.deepEqual(collection.mainEntity.itemListElement.map(item => item.url),
      ['https://youthopps.org/opportunity/match/']);
  assert.match(await page('opportunity/past'), /class="expiry-label">Expired/);
  for (const id of ['match', 'missing']) {
    assert.match(await page(`opportunity/${id}`), /class="expiry-label" hidden><\/span>/);
  }
  assert.match(await page('opportunities/page/2'), /<title>All opportunities – Page 2/);
  assert.match(await fs.readFile(path.join(out, 'sitemap-pages.xml'), 'utf8'),
      /https:\/\/youthopps.org\/internships-in-europe\//);
});
