import fs from 'node:fs/promises';
import path from 'node:path';

// Reviewed, undated programme overviews. Do not infer aliases from titles.
// The grants.at replacements first appeared in data-source dc93af1e and ff804d80.
export const programmes = [
  ['43429', '45436', 'College of Europe - Funding of the Federal Chancellery',
    'https://grants.at/en/?=NDU0MzZfMF8w'],
  ['44591', '45514', 'Catharine Stimpson Prize for Outstanding Feminist Scholarship',
    'https://grants.at/en/?=NDU1MTRfMF8w'],
];

export function programmeRedirects(records, basePath) {
  const aliases = {};
  for (const [old, current, title, url] of programmes) {
    const from = `at-grants-at-${old}-0`;
    const to = `at-grants-at-${current}-0`;
    const target = records.find(record => record.id === to);
    if (!target || target.source !== 'at-grants-at' ||
        target.kind !== 'programme-overview' || target.title !== title ||
        target.url !== url || target.deadline || target.status !== 'unknown' ||
        records.some(record => record.id.toLowerCase() === from)) {
      continue;
    }
    const route = `${basePath}/opportunity/${from}`;
    aliases[route] = aliases[route + '/'] = `${basePath}/opportunity/${to}/`;
  }
  return aliases;
}

export async function writeRouting(out, config, limits, redirects, routes) {
  await fs.writeFile(path.join(out, '_redirects'), redirects.join('\n') + '\n');
  // Keep other deployments, including local subpath builds, purely static.
  if (config.url !== 'https://youthopps.org') return;
  const aliases = {};
  for (const rule of redirects) {
    const [from, to] = rule.split(' ');
    aliases[from] = to;
  }
  const worker = await fs.readFile(new URL('./pages-worker.js', import.meta.url), 'utf8');
  const directories = routes.filter(route => !route.startsWith('/opportunity/') &&
      !limits[route] && !/\/page\/\d+\/$/.test(route));
  const settings = JSON.stringify({limits, aliases, directories});
  // The two www host rules handle static files and ordinary detail links.
  // Only legacy detail prefixes and listings need the deployment's live bounds.
  const include = [
    '/opportunities*', '/countries*', '/sources*', '/docs*', '/contributors*',
    ...programmes.map(([old]) => `/opportunity/at-grants-at-${old}-0*`),
  ];
  const routing = {version: 1, include, exclude: []};
  await fs.writeFile(path.join(out, '_routes.json'), JSON.stringify(routing) + '\n');
  await fs.writeFile(path.join(out, '_worker.js'),
      `const site = ${settings};\n${worker}`);
}
