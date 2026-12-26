// Offline review bundle only. Keep the list and disabled rule outside dist.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {programmes} from './routes.mjs';

const hosts = ['youthopps.org', 'www.youthopps.org'];
const name = 'youthopps_grants_at';
const key = 'http.request.full_uri';

// Mirror only mappings that passed programmeRedirects in this exact build.
// A missing, conflicting or partially removed pair cannot create a shortcut.
export function bulkDraft(routes, redirects) {
  const built = new Set(routes);
  const lines = redirects.split(/\r?\n/).map(line => line.trim().split(/\s+/));
  const items = [];
  for (const [old, current] of programmes) {
    const source = '/opportunity/at-grants-at-' + old + '-0';
    const target = '/opportunity/at-grants-at-' + current + '-0/';
    const variants = [source, source + '/'];
    if (!built.has(target) || variants.some(from => built.has(from))) continue;
    const valid = variants.every(from => {
      const match = lines.filter(parts => parts[0] === from);
      return match.length === 1 && match[0].length === 3 &&
          match[0][1] === target && match[0][2] === '301';
    });
    if (!valid) continue;
    for (const host of hosts) {
      for (const from of variants) {
        items.push({redirect: {
          source_url: host + from,
          target_url: 'https://youthopps.org' + target,
          status_code: 301,
          include_subdomains: false,
          subpath_matching: false,
          preserve_path_suffix: false,
          preserve_query_string: true,
        }});
      }
    }
  }
  return {
    list: {name, kind: 'redirect'},
    items,
    rule: {
      description: 'YouthOpp reviewed grants.at overviews',
      enabled: false,
      action: 'redirect',
      expression: 'http.host in {"youthopps.org" "www.youthopps.org"} and ' +
          `http.request.method in {"GET" "HEAD"} and ${key} in $${name}`,
      action_parameters: {from_list: {name, key}},
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || 'dist';
  const report = JSON.parse(await fs.readFile(path.join(dir, 'build-report.json'), 'utf8'));
  const redirects = await fs.readFile(path.join(dir, '_redirects'), 'utf8');
  console.log(JSON.stringify(bulkDraft(report.routes, redirects), null, 2));
}
