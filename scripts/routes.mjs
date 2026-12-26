import fs from 'node:fs/promises';
import path from 'node:path';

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
  const notFound = await fs.readFile(path.join(out, '404.html'), 'utf8');
  const settings = JSON.stringify({limits, aliases, directories, notFound});
  // Detail pages and unknown IDs use the same static asset lookup.
  const include = ['/opportunities*', '/countries*', '/sources*', '/docs*', '/contributors*'];
  const routing = {version: 1, include, exclude: []};
  await fs.writeFile(path.join(out, '_routes.json'), JSON.stringify(routing) + '\n');
  await fs.writeFile(path.join(out, '_worker.js'),
      `const site = ${settings};\n${worker}`);
}
