// Offline drafts only. No Cloudflare credentials, network or deployment.
import {fileURLToPath} from 'node:url';
const origin = 'https://youthopps.org';
const path = 'http.request.uri.path';
const args = 'http.request.uri.args';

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

// The zone owns only www canonicalization. Every page parameter on
// a collection reaches the deployment that generated its HTML.
export function zoneDraft() {
  const rules = [];
  const listing = ['/opportunities', '/countries', '/sources'].map(prefix =>
    `starts_with(${path}, "${prefix}")`).join(' or ');
  const reserved = ['/docs', '/contributors'].map(prefix =>
    `starts_with(${path}, "${prefix}")`).join(' or ');
  const scoped = `http.host eq "www.youthopps.org" and not (${reserved}) and ` +
      `not ((${listing}) and (any(${args}.names[*] eq "page") or ` +
      `any(${args}.names[*] contains "%") or ${path} contains "/page/1/" or ` +
      `ends_with(${path}, "/page/1")))`;
  rules.push(redirect('YouthOpp www directory',
      `${scoped} and not ends_with(${path}, "/") and not (${path} contains ".")`,
      `concat("${origin}", ${path}, "/")`, true));
  rules.push(redirect('YouthOpp www static and clean paths', scoped,
      `concat("${origin}", wildcard_replace(${path}, "*/index.html", "\${1}/", "s"))`,
      true));
  return rules;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(zoneDraft(), null, 2));
}
