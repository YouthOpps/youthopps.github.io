// Offline drafts only. No Cloudflare credentials, network or deployment.
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {programmes} from './routes.mjs';

const origin = 'https://youthopps.org';
const path = 'http.request.uri.path';
const query = 'http.request.uri.query';
const args = 'http.request.uri.args';
const number = args + '["page"][0]';
const collections = ['/opportunities/', '/opportunities/grants/',
  '/opportunities/grants/from/at/', '/countries/unknown/', '/sources/'];

function set(values) {
  return '{' + values.map(value => JSON.stringify(value)).join(' ') + '}';
}

function redirect(description, expression, target, preserve) {
  if (expression.length > 4096 || target.length > 4096) {
    throw new Error('Review Single Redirect expression length before release');
  }
  return {
    description, enabled: false, action: 'redirect', expression,
    action_parameters: {from_value: {
      target_url: {expression: target},
      status_code: 301,
      preserve_query_string: preserve,
    }},
  };
}

// Each literal number appears just once per expression. After each upper
// bound, only collections with a longer contiguous run can still match.
function numberedPages(scopes, built) {
  const bounds = scopes.map(base => {
    let last = 1;
    while (built.has(base + 'page/' + (last + 1) + '/')) last++;
    return {base, last};
  });
  const ends = [...new Set(bounds.map(item => item.last))].sort((a, b) => a - b);
  const groups = [];
  let next = 2;
  for (const end of ends) {
    if (end < next) continue;
    const bases = bounds.filter(item => item.last >= end).map(item => item.base);
    const pages = [];
    while (next <= end) pages.push(String(next++));
    groups.push(`(${path} in ${set(bases)} and ${number} in ${set(pages)})`);
  }
  return groups.join(' or ');
}

// A positive list of built pages prevents forwarding invalid input as a path.
// No redirect expression uses regex_replace or Transform-only remove_query_args.
export function zoneDraft(routes) {
  const built = new Set(routes);
  const scopes = collections.filter(base => built.has(base));
  const rules = [];
  const input = [
    'not ssl', 'http.host in {"www.youthopps.org" "youthopps.org"}',
    'http.request.method in {"GET" "HEAD"}',
    `len(${args}["page"]) eq 1`,
    `not any(${args}.names[*] contains "%")`,
  ].join(' and ');
  // Split by position so neither separators nor unrelated repeated parameters
  // are lost. Each target has at most one case-sensitive wildcard replacement.
  const positions = [
    ['only', `${query} eq concat("page=", ${number})`],
    ['first', `starts_with(${query}, concat("page=", ${number}, "&"))`,
      'page=*&*', '${2}'],
    ['last', `ends_with(${query}, concat("&page=", ${number}))`,
      '*&page=*', '${1}'],
    ['middle', `${query} strict wildcard "*&page=*&*"`,
      '*&page=*&*', '${1}&${3}'],
  ];
  for (const first of [true, false]) {
    const use = first ? `${path} in ${set(scopes)} and ${number} eq "1"` :
        numberedPages(scopes, built);
    if (!use || !scopes.length) continue;
    const suffix = first ? '' : `, "page/", ${number}, "/"`;
    for (const [position, match, pattern, replacement] of positions) {
      const rest = pattern ?
          `, "?", wildcard_replace(${query}, "${pattern}", "${replacement}", "s")` : '';
      rules.push(redirect(
          'YouthOpp HTTP ' + (first ? 'page one ' : 'numbered ') + position,
          `${input} and (${use}) and (${match})`,
          `concat("${origin}", ${path}${suffix}${rest})`, false));
    }
  }

  // Never split a combined www+page or www+legacy alias into two redirects.
  const listing = ['/opportunities', '/countries', '/sources'].map(prefix =>
    `starts_with(${path}, "${prefix}")`).join(' or ');
  const reserved = ['/docs', '/contributors', ...programmes.map(([old]) =>
    '/opportunity/at-grants-at-' + old + '-0')].map(prefix =>
    `starts_with(${path}, "${prefix}")`).join(' or ');
  const scoped = `http.host eq "www.youthopps.org" and not (${reserved}) and ` +
      `not ((${listing}) and (any(${args}.names[*] eq "page") or ` +
      `any(${args}.names[*] contains "%") or ${path} contains "/page/1/" or ` +
      `ends_with(${path}, "/page/1")))`;
  const html = `(starts_with(${path}, "/opportunity/") or (${listing}) or ` +
      `${path} in ${set(routes.filter(route => route !== '/' &&
        !route.startsWith('/opportunity/') && !route.startsWith('/docs/') &&
        !/^\/(opportunities|countries|sources)\//.test(route))
        .map(route => route.slice(0, -1)))})`;
  rules.push(redirect('YouthOpp www directory',
      `${scoped} and ${html} and not ends_with(${path}, "/") and not (${path} contains ".")`,
      `concat("${origin}", ${path}, "/")`, true));
  rules.push(redirect('YouthOpp www static and clean paths', scoped,
      `concat("${origin}", wildcard_replace(${path}, "*/index.html", "\${1}/", "s"))`,
      true));
  return rules;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] || 'dist/build-report.json';
  const report = JSON.parse(await fs.readFile(file, 'utf8'));
  console.log(JSON.stringify(zoneDraft(report.routes), null, 2));
}
