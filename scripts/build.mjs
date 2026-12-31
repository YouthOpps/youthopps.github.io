import {
  categoryGuidance, categoryTitles, collectionDescription, groupLocations, textLanguage,
} from './collection-discovery.mjs';
import {europeGuides, hasEuropeanDestination} from './europe-guides.mjs';
import {compactJsonOutput} from './json-output.mjs';
import {markdown} from './docs.mjs';
export {markdown} from './docs.mjs';
import {writeFeeds, feedPath} from './feeds.mjs';
import {writeSitemaps} from './sitemaps.mjs';
import {writeRouting} from './routes.mjs';
import {loadData, compareDeadlines, deadlineTime} from './data.mjs';
import {isExpired, pageNumbers, resultCount} from '../assets/discovery.js';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const safeUrl=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'#';}catch{return '#';}};
export const slug=value=>String(value??'').toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
export function paginate(records,size){return Array.from({length:Math.max(1,Math.ceil(records.length/size))},(_,i)=>records.slice(i*size,(i+1)*size));}
export function sourceCollectionState(source){
 if (source.status === 'fail' && source.partial === true) {
  const blocked = source.state === 'blocked';
  const label = blocked ? 'Blocked · Partial' :
    source.state === 'failed' ? 'Failed · Partial' : 'Partial';
  const reason = blocked ? 'The publisher explicitly restricted access.' :
    source.state === 'failed' ? 'The latest collection failed.' : 'The latest collection ended early.';
  const note = reason + ' The run processed verified updates. ' +
    'The snapshot may retain earlier unexpired records.';
  return {status: blocked ? 'blocked' : 'fail', label, tone: 'issue', note};
 }
 if(source.status==='success')return {status:'success',label:'Success',tone:'active',note:'The latest data collection succeeded. Application availability is separate.'};
 const history = 'The snapshot may retain earlier unexpired records.';
 if(source.status==='fail'&&source.state==='blocked')return {status:'blocked',label:'Blocked',tone:'issue',note:`The publisher explicitly restricted access. ${history}`};
 if(source.status==='fail')return {status:'fail',label:source.state==='failed'?'Failed':'Fail',tone:'issue',note:`The latest collection failed. ${history}`};
 return {status:'unknown',label:'Unknown',tone:'neutral',note:'Collection status is not provided.'};
}
export function collectionTime(value){
 if(!value||!Number.isFinite(Date.parse(value)))return null;
 return new Date(value).toISOString().slice(0,16).replace('T',' ')+' UTC';
}
/** Formats deadlines at the consumer's existing precision. */
export function deadlineLabel(value) {
  const time = deadlineTime(value);
  if (!Number.isFinite(time)) {
    return 'Not provided';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value} (time not provided)`;
  }
  const instant = new Date(time).toISOString();
  const clock = instant.slice(11, -1).replace(/\.000$/, '');
  return `${instant.slice(0, 10)} ${clock} UTC`;
}
async function physicalPath(value){
 const resolved=path.resolve(value);
 try{return await fs.realpath(resolved);}catch(error){
  if(error.code!=='ENOENT')throw error;
  const parent=path.dirname(resolved);
  if(parent===resolved)throw error;
  return path.join(await physicalPath(parent),path.basename(resolved));
 }
}
async function checkOutput(out,input){
 const normalize=value=>process.platform==='win32'?value.toLowerCase():value;
 const output=normalize(await physicalPath(out));
 const isWithin=(candidate,parent)=>candidate===parent||candidate.startsWith(parent+path.sep);
 const sourceRoots=[input,path.join(root,'data-source'),path.join(root,'../data-source')];
 if(path.basename(path.resolve(input))==='datas'){const parent=path.dirname(path.resolve(input));try{await fs.access(path.join(parent,'.git'));sourceRoots.push(parent);}catch{}}
 const project=normalize(await physicalPath(root));
 if(isWithin(project,output))throw new Error('Unsafe build output directory');
 for(const source of sourceRoots){
  const protectedPath=normalize(await physicalPath(source));
  if(isWithin(output,protectedPath)||isWithin(protectedPath,output))throw new Error('Build output must not overlap a data-source checkout');
 }
}
export async function build(options={}){
const discoveryScript = await fs.readFile(path.join(root, 'assets/discovery.js'));
const discoveryName = `discovery.${createHash('sha256').update(discoveryScript).digest('hex').slice(0,16)}.js`;
const indexScript = (await fs.readFile(path.join(root, 'assets/index.js'), 'utf8'))
    .replace("'./discovery.js'", `'./${discoveryName}'`);
const stylesheet=await fs.readFile(path.join(root,'assets/style.css'));
const stylesheetName=`style.${createHash('sha256').update(stylesheet).digest('hex').slice(0,16)}.css`;
const indexScriptName=`index.${createHash('sha256').update(indexScript).digest('hex').slice(0,16)}.js`;
const config={...JSON.parse(await fs.readFile(path.join(root,'site.config.json'),'utf8')),...(process.env.SITE_URL?{url:process.env.SITE_URL}:{}),...options.config};
config.url=config.url.replace(/\/$/,'');const basePath=new URL(config.url).pathname.replace(/\/$/,'');
const catalog=await loadData(options.input||process.env.DATA_PATH||path.join(root,'data-source/datas'));
if(!Number.isInteger(config.pageSize)||config.pageSize<1)throw new Error('Invalid page size');
const now = Date.parse(catalog.generated_at);
const records = catalog.opportunities.map(record => ({
  ...record,
  language: textLanguage(record.language),
})).sort((a, b) => compareDeadlines(a, b, now));
const browseRecords = records.filter(r => r.kind !== 'unknown' && !r.deadlineReview);
const limits = {};
const sources=catalog.sources;const sourceAlphabetic=(a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'})||a.id.localeCompare(b.id);const directory=[...sources].sort(sourceAlphabetic);
const out=options.out||path.join(root,'dist');
await checkOutput(out,options.input||process.env.DATA_PATH||path.join(root,'data-source/datas'));
await fs.rm(out,{recursive:true,force:true});await fs.mkdir(path.join(out,'assets'),{recursive:true});
const routes=[];const e=escapeHtml;const fallbackCategories=['scholarships','internships','volunteering','training','jobs','competitions','grants','fellowships','other'];
const taxonomy=Array.isArray(catalog.taxonomy?.categories)?catalog.taxonomy.categories.filter(c=>fallbackCategories.includes(c.id)&&typeof c.label==='string'):[];
const categories=[...new Set([...taxonomy.map(c=>c.id),...fallbackCategories])];
const recordCategories=r=>Array.isArray(r.categories)&&r.categories.length?r.categories.filter(c=>categories.includes(c)):[r.category];
const label=s=>taxonomy.find(c=>c.id===s)?.label||s.charAt(0).toUpperCase()+s.slice(1);const date=s=>s?e(String(s).slice(0,10)):'Not provided';
const countryName=code=>{try{return new Intl.DisplayNames(['en'],{type:'region'}).of(code)||code;}catch{return code;}};
const publisherCountry=s=>/^[A-Z]{2}$/.test(s?.publisher_country||s?.country||'')?(s.publisher_country||s.country):null;
const publisherCountries=[...new Set([...directory.map(publisherCountry),...records.map(r=>r.publisher_country)].filter(c=>/^[A-Z]{2}$/.test(c||'')))].sort((a,b)=>countryName(a).localeCompare(countryName(b)));
await writeFeeds({out, records: browseRecords, sources, countries: publisherCountries, config});
const directoryCountryLinks=publisherCountries.map(c=>`<a href="/sources/countries/${slug(c)}/">${e(countryName(c))}</a>`).join('');
const recordSource = record => sources.find(source => source.id === record.source);
const recordPublisherCountry = record => /^[A-Z]{2}$/.test(record.publisher_country || '') ?
    record.publisher_country : publisherCountry(recordSource(record));
const allLocations = groupLocations(browseRecords, recordPublisherCountry);
const categoryGroups = new Map(categories.map(category => {
  const items = browseRecords.filter(record => recordCategories(record).includes(category));
  return [category, {items, ...groupLocations(items, recordPublisherCountry)}];
}));
const countryCounts = new Map(publisherCountries
    .filter(code => allLocations.publishers.has(code))
    .map(code => [code, allLocations.publishers.get(code).length]));
const countryLogs = Array.from(countryCounts.values(), count => Math.log1p(count));
const minCountryLog=countryLogs.length?Math.min(...countryLogs):0,maxCountryLog=countryLogs.length?Math.max(...countryLogs):0;
const countryFontSize=count=>Math.round(13+9*(maxCountryLog>minCountryLog?(Math.log1p(count)-minCountryLog)/(maxCountryLog-minCountryLog):0));
const publisherCountryLinks = Array.from(countryCounts, ([country, count]) => {
  const name = e(countryName(country));
  const quantity = count === 1 ? '1 opportunity' : `${count} opportunities`;
  return `<a href="/opportunities/from/${slug(country)}/" style="font-size:${countryFontSize(count)}px" title="${name}: ${quantity}" aria-label="${name}, ${quantity}">${name}</a>`;
}).join('');
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const navigation=config.navigation;
const supportCredit = config.supporter ?
    `<p class="small">Supported by <a href="${e(safeUrl(config.supporter.url))}">${e(config.supporter.name)}</a></p>` :
    '';
const socialAlt=`${config.title} — ${config.tagline}`;
const header=(route)=>`<header class="site-header"><div class="wrap header-inner"><a class="brand" href="/"><img src="${e(config.logoPath)}" width="34" height="34" alt=""><span>${e(config.title)}</span></a><span class="brand-caption">${e(config.brandCaption)}</span><nav aria-label="Main navigation">${navigation.map(([url,text])=>`<a href="${e(url)}" ${route.startsWith(url)&&!navigation.some(([other])=>other.length>url.length&&route.startsWith(other))?'aria-current="page"':''}>${e(text)}</a>`).join('')}</nav><a class="github-link" href="${e(config.organizationUrl)}">Contribute</a></div></header>`;
async function page(route,title,description,body,structured={}){
const missing = route === '/404/';
const canonical=config.url+route;
const indexTag = missing ? '<meta name="robots" content="noindex">' :
    `<link rel="canonical" href="${e(canonical)}">`;
const organizationId=config.url+'/#organization';const websiteId=config.url+'/#website';
const crumbs=[{name:'Home',route:'/'}];
if(route!=='/'){
 if(route.startsWith('/sources/')&&route!=='/sources/')crumbs.push({name:'Sources',route:'/sources/'});
 else if(route.startsWith('/docs/')&&route!=='/docs/')crumbs.push({name:'Docs',route:'/docs/'});
 else if(route.startsWith('/opportunity/')||route.startsWith('/countries/')||(route.startsWith('/opportunities/')&&route!=='/opportunities/'))crumbs.push({name:'Opportunities',route:'/opportunities/'});
 const category=categories.find(c=>route.startsWith(`/opportunities/${c}/`));
 if(category&&route!==`/opportunities/${category}/`)crumbs.push({name:label(category),route:`/opportunities/${category}/`});
 const pageNumber=route.match(/^(.*\/)page\/(\d+)\/$/);
 if(pageNumber&&!crumbs.some(c=>c.route===pageNumber[1]))crumbs.push({name:title.replace(/ – Page \d+$/, ''),route:pageNumber[1]});
 crumbs.push({name:pageNumber?`Page ${pageNumber[2]}`:title,route});
}
const breadcrumb={'@type':'BreadcrumbList','@id':canonical+'#breadcrumbs',itemListElement:crumbs.map((c,index)=>({'@type':'ListItem',position:index+1,name:c.name,item:config.url+c.route}))};
const graph={'@context':'https://schema.org','@graph':[
 {'@type':'Organization','@id':organizationId,name:config.title,url:config.url+'/',description:config.organizationDescription,logo:config.url+config.logoPath,sameAs:[config.organizationUrl]},
 {'@type':'WebSite','@id':websiteId,name:config.title,url:config.url+'/',publisher:{'@id':organizationId},inLanguage:'en'},
 {'@type':route.includes('/opportunities/')||route.startsWith('/countries/')||route.startsWith('/sources/')||structured.mainEntity?'CollectionPage':'WebPage','@id':canonical+'#webpage',name:title,url:canonical,description,isPartOf:{'@id':websiteId},publisher:{'@id':organizationId},...(route!=='/'?{breadcrumb:{'@id':breadcrumb['@id']}}:{}),...structured},
 ...(route!=='/'?[breadcrumb]:[])
]};
let html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)} · ${e(config.title)}</title><meta name="description" content="${e(description)}">${indexTag}<link rel="alternate" type="application/rss+xml" title="${e(config.title)} — All opportunities" href="${e(config.url + feedPath())}"><meta property="og:type" content="website"><meta property="og:site_name" content="${e(config.title)}"><meta property="og:title" content="${e(title)} · ${e(config.title)}"><meta property="og:description" content="${e(description)}">${missing ? '' : `<meta property="og:url" content="${e(canonical)}">`}<meta property="og:image" content="${e(config.url+config.socialImagePath)}"><meta property="og:image:alt" content="${e(socialAlt)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(title)} · ${e(config.title)}"><meta name="twitter:description" content="${e(description)}"><meta name="twitter:image" content="${e(config.url+config.socialImagePath)}"><meta name="twitter:image:alt" content="${e(socialAlt)}"><link rel="icon" href="${e(config.logoPath)}" type="${config.logoPath.endsWith('.svg')?'image/svg+xml':'image/png'}"><link rel="stylesheet" href="/assets/${stylesheetName}">${config.googleVerification?`<meta name="google-site-verification" content="${e(config.googleVerification)}">`:''}${config.bingVerification?`<meta name="msvalidate.01" content="${e(config.bingVerification)}">`:''}${missing ? '' : `<script type="application/ld+json">${json(graph)}</script>`}</head><body><a class="skip" href="#main">Skip to content</a>${header(route)}<main id="main">${body}</main><footer><div class="wrap footer-grid"><div><a class="brand" href="/"><img src="${e(config.logoPath)}" width="30" height="30" alt=""><span>${e(config.title)}</span></a><p>${e(config.tagline)}</p><p class="small">${e(config.mission)}</p>${supportCredit}</div><div>${config.footerLinks.map(([url,text])=>`<a href="${e(url)}">${e(text)}</a>`).join('')}<a href="${e(config.organizationUrl)}">GitHub ↗</a></div></div><div class="wrap small footer-note">Independent index of factual links. No publisher endorsement; verify details with the publisher. <a href="/docs/trust/#source-removal">Request source removal</a>.</div></footer>${/^G-[A-Z0-9]+$/.test(config.googleAnalyticsId||'')?`<script src="/assets/analytics.js" data-id="${e(config.googleAnalyticsId)}" data-base="${e(basePath)}" data-site-name="${e(config.title)}" data-categories="${e(categories.join(' '))}" data-countries="${e([...new Set([...records.flatMap(r=>r.host_countries.map(c=>c.toLowerCase())),...publisherCountries.map(c=>c.toLowerCase())]),'unknown'].join(' '))}" defer></script>`:''}<script type="module" src="/assets/${indexScriptName}"></script></body></html>`;
html=html.replace(/(href|src|action)="\/(?!\/)/g,`$1="${e(basePath)}/`);
if (missing) {
  await fs.writeFile(path.join(out, '404.html'), html);
  return;
}
const dest=path.join(out,route,'index.html');await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,html);routes.push(route);
}
const sourceName=r=>recordSource(r)?.name||r.source||'Original source';
const sourceInstitution = record => {
  const displayName = recordSource(record)?.display_name;
  if (typeof displayName === 'string' && displayName.trim()) {
    return displayName.trim();
  }
  const attribution = recordSource(record)?.attribution;
  if (typeof attribution !== 'string' || !attribution.trim()) {
    return '';
  }
  const credit = attribution.trim().replace(/^Source:\s*/i, '');
  for (const name of [sourceName(record), `www.${sourceName(record)}`]) {
    if (credit.startsWith(`${name} / `)) {
      return credit.slice(name.length + 3).trim();
    }
    if (credit === name) {
      return '';
    }
  }
  return credit;
};
const sourceCell = record => {
  const institution = sourceInstitution(record) || 'Institution not provided';
  const website = safeUrl(recordSource(record)?.website_url);
  const websiteLine = website === '#' ?
    '<span class="row-source-website">Website not provided</span>' :
    `<a class="row-source-website" href="${e(website)}" rel="noopener noreferrer">${e(new URL(website).hostname.replace(/^www\./i, ''))}</a>`;
  return `<a class="row-source" href="/sources/publisher/${slug(record.source)}/">${e(institution)}</a>` +
    ` <span class="row-source-site">(${websiteLine})</span>`;
};
const sourceAttribution=s=>typeof s?.attribution==='string'&&s.attribution.trim()?`<p class="small source-attribution">Source attribution: ${e(s.attribution)}</p>`:'';
const kindDefinitions={
 'unknown':{label:'Indexed source page',note:'Source information only. Youth eligibility and current applications have not been verified.',action:'Visit the original source ↗'},
 'programme-overview':{label:'Programme overview',note:'Programme information. Confirm current application calls and dates with the publisher.',action:'View programme information ↗'},
 'institutional-grant':{label:'Institutional grant',note:'Funding for institutions or organisations. Confirm eligible applicants and current calls with the publisher.',action:'View institutional grant details ↗'}
};
const recordKinds=r=>{
 const kinds=['opportunity','programme-overview','institutional-grant','unknown'].includes(r.kind)?[r.kind]:(Array.isArray(r.tags)?r.tags:[]);
 return kinds.filter(kind=>Object.hasOwn(kindDefinitions,kind)).map(kind=>kindDefinitions[kind]);
};
const kindNotice=r=>recordKinds(r).map(kind=>`<p class="small"><span class="tag">${e(kind.label)}</span> ${e(kind.note)}</p>`).join('');
const detailAction = record => record.deadlineReview ?
    'Read the source announcement ↗' : recordKinds(record)[0]?.action ||
    'View original opportunity ↗';
// Preserve distinctive publisher summaries. Shared boilerplate and missing
// summaries need listing-specific facts, without inferring an open call.
const summaryCounts = new Map();
for (const record of records) {
  const summary = record.summary.trim();
  if (summary) summaryCounts.set(summary, (summaryCounts.get(summary) || 0) + 1);
}
function detailDescription(record) {
  const summary = record.summary.trim();
  if (record.deadlineReview || summaryCounts.get(summary) === 1) return summary;
  const notice = recordKinds(record)[0]?.note;
  if (!summary && notice) return notice;
  const facts = [record.title, sourceName(record)];
  if (record.host_countries.length) {
    facts.push(`Destination: ${record.host_countries.map(countryName).join(', ')}`);
  }
  if (record.deadline) facts.push(`Deadline: ${record.deadline.slice(0, 10)}`);
  if (notice) facts.push(notice);
  return facts.join(' · ');
}
const deadline = record => {
  if (record.deadlineReview) return '<span>Unverified</span>';
  const expired = isExpired(deadlineTime(record.deadline), now);
  const date = record.deadline ?
      `<time datetime="${e(record.deadline)}">${e(deadlineLabel(record.deadline))}</time>` :
      '<span>Not provided</span>';
  const label = expired ? 'Expired' : '';
  return `${date}<span class="expiry-label"${expired ? '' : ' hidden'}>${label}</span>`;
};
const expiry=r=>Number.isFinite(deadlineTime(r.deadline))?` data-deadline="${deadlineTime(r.deadline)}"`:'';
const expiredClass = record =>
    isExpired(deadlineTime(record.deadline), now) ? ' expired' : '';
const categoryTone=category=>['scholarships','internships','volunteering','training','jobs','competitions','grants','fellowships'].includes(category)?category:'other';
const row=r=>`<tr class="opportunity${expiredClass(r)}"${expiry(r)}><td><div class="opportunity-heading"><span class="opportunity-type type-${categoryTone(r.category)}">${e(label(r.category))}</span><div class="opportunity-content"><a class="row-title" lang="${e(r.language||'und')}" href="/opportunity/${slug(r.id)}/">${e(r.title)}</a><div class="opportunity-source">${sourceCell(r)}</div>${recordKinds(r).filter(kind=>kind.label!=='Opportunity').map(kind=>`<span class="row-category">${e(kind.label)}<span class="sr-only"> ${e(kind.note)}</span></span>`).join('')}</div></div></td><td data-label="Destination">${r.host_countries.length?e(r.host_countries.map(countryName).join(', ')):'Not provided'}</td><td data-label="Deadline">${deadline(r)}</td></tr>`;
const rows=items=>`<div class="index-table"><table><caption class="sr-only">Opportunities with sources, destinations and deadlines</caption><thead><tr><th scope="col">Opportunity</th><th scope="col">Destination</th><th scope="col">Deadline</th></tr></thead><tbody class="collection-results">${items.map(row).join('')}</tbody></table></div>`;
const option=(value,text)=>`<option value="${e(value)}">${e(text)}</option>`;
function controls(items,isSources=false){
 const countries=[...new Set(items.map(r=>isSources?publisherCountry(r):recordPublisherCountry(r)).filter(Boolean))].sort();
 const select=(name,title,values)=>`<label>${title}<select name="${name}">${option('','All')}${values}</select></label>`;
 const countryOptions=countries.map(c=>option(c,countryName(c))).join('')+option('unknown','Not provided');
 return `<form class="index-search" role="search"><label class="search-field">Search ${isSources?'sources':'opportunities'}<input name="q" type="search" placeholder="Search this collection…" autocomplete="off"></label>${select('country','Publisher country',countryOptions)}${isSources?select('status','Collection status',option('success','Success')+option('fail','Failed')+option('blocked','Blocked')):select('destination','Destination',[...new Set(items.flatMap(r=>r.host_countries))].sort().map(c=>option(c,countryName(c))).join('')+option('unknown','Not provided'))}<button class="button" type="submit">Search</button>${isSources?'':`<details class="more-filters"><summary>More filters</summary><div>${select('category','Category',categories.map(c=>option(c,label(c))).join(''))}${select('source','Source',sources.filter(s=>items.some(r=>r.source===s.id)).map(s=>option(s.id,s.name)).join(''))}${select('eligible','Applicant country',[...new Set(items.flatMap(r=>r.eligible_countries))].sort().map(c=>option(c,countryName(c))).join('')+option('unknown','Not provided'))}</div></details>`}<button type="reset" class="reset-filters">Clear filters</button></form><p class="search-note">Search covers this entire collection. Country of the publisher, destination and applicant eligibility are separate.</p><noscript><p class="notice">Enable JavaScript to search and filter. All listings and numbered pages remain available below.</p></noscript>`;
}
// Publish only discovery fields, using the same routes and expiry policy as the site.
const mcpRecords = browseRecords.map(record => ({
  path: `/opportunity/${slug(record.id)}/`,
  title: record.title,
  publisher: sourceName(record),
  original: safeUrl(record.url),
  categories: recordCategories(record),
  destinations: record.host_countries,
  deadline: record.deadline || null,
  expires: Number.isFinite(deadlineTime(record.deadline)) ? deadlineTime(record.deadline) : null,
}));
await fs.writeFile(path.join(out, 'mcp-v1.json'), JSON.stringify({
  generated: catalog.generated_at,
  records: mcpRecords,
}));

const indexedRecord = record => {
  const time = deadlineTime(record.deadline);
  return {
    id: record.id,
    deadline: Number.isFinite(time) ? time : null,
    html: row(record),
    search: [record.title, record.summary, sourceName(record),
      recordSource(record)?.attribution, record.source,
      record.category, ...record.host_countries.map(countryName)].join(' '),
    category: recordCategories(record),
    source: record.source,
    country: recordPublisherCountry(record) || 'unknown',
    destination: record.host_countries.length ? record.host_countries : ['unknown'],
    eligible: record.eligible_countries.length ? record.eligible_countries : ['unknown'],
  };
};
async function indexFile(items){
 const content=JSON.stringify(items.map(item=>({...item,html:item.html.replace(/(href|src|action)="\/(?!\/)/g,`$1="${e(basePath)}/`)})));
 const name=`collection.${createHash('sha256').update(content).digest('hex').slice(0,16)}.json`;
 await fs.writeFile(path.join(out,'assets',name),content);
 return `${basePath}/assets/${name}`;
}
const collectionAttrs=(base,index,current=0)=>`class="collection" data-base="${e(basePath+base)}" data-index="${e(index)}" data-page="${current+1}" data-page-size="${config.pageSize}"`;
function pagination(total, current, base) {
  function link(index, label = index + 1, rel = '') {
    const href = index === 0 ? base : `${base}page/${index + 1}/`;
    const active = index === current ? ' aria-current="page"' : '';
    const relation = rel ? ` rel="${rel}"` : '';
    return `<a${active}${relation} href="${href}">${label}</a>`;
  }
  const parts = [];
  if (current > 0) parts.push(link(current - 1, '← Previous', 'prev'));
  for (const number of pageNumbers(total, current + 1)) {
    parts.push(number === null ?
        '<span class="pagination-ellipsis" aria-hidden="true">…</span>' :
        link(number - 1));
  }
  if (current + 1 < total) parts.push(link(current + 1, 'Next →', 'next'));
  return parts.join('');
}
const resultsStatus = (length, current, total) => `<div class="result-bar">
  <strong class="result-count">${resultCount(length)}</strong>
  <span class="page-count">Page ${current + 1} of ${total}</span></div>
  <p class="filter-status small" role="status" aria-live="polite"></p>
  <p class="no-results" ${length ? 'hidden' : ''}>No matching results. Try another search or clear the filters.</p>`;
const recentSources=[...sources].sort((a,b)=>{
 const timestamp=s=>Date.parse(s.last_attempt_at||s.last_checked_at||s.last_success_at||'')||0;
 return timestamp(b)-timestamp(a)||a.name.localeCompare(b.name,'en',{sensitivity:'base'});
}).slice(0,10);
const latest=browseRecords.slice(0,12);
function guideNavigationFor(guides) {
  if (!guides.length) return '';
  const links = guides.map(guide =>
      `<a href="${guide.route}">${e(guide.title)}</a>`).join('');
  return `<nav class="category-tabs context-links" aria-label="European opportunity guides">${links}</nav>`;
}
const guideNavigation = guideNavigationFor(europeGuides);
function countryLabel(code, unknown) {
  return code === 'unknown' ? unknown : e(countryName(code));
}
function sortedCodes(groups) {
  return [...groups.keys()].sort((a, b) => {
    if (a === b) return 0;
    if (a === 'unknown') return 1;
    if (b === 'unknown') return -1;
    return countryName(a).localeCompare(countryName(b), 'en');
  });
}
function filterLinks(groups, prefix, unknown) {
  return sortedCodes(groups).map(code =>
      `<a href="${prefix}${slug(code)}/">${countryLabel(code, unknown)}</a>`).join('');
}
function categoryIntroduction(category, items) {
  const guides = europeGuides.filter(guide => guide.category === category);
  const publisherCount = new Set(items.map(item => item.source)).size;
  const dated = items.filter(item => Number.isFinite(deadlineTime(item.deadline))).length;
  return `<p>${e(categoryGuidance[category])}</p>
    <p class="small">${items.length} ${items.length === 1 ? 'listing' : 'listings'} from ${publisherCount} ${publisherCount === 1 ? 'source' : 'sources'}.
      ${dated} with a published deadline. Check each original listing for current availability.</p>
    ${guideNavigationFor(guides)}`;
}
const previewIndex = await indexFile(browseRecords.map(indexedRecord));
await page('/','Find your next opportunity',config.description,`<section class="wrap home-intro"><h1>Find your next opportunity.</h1><p>Scholarships, internships and programmes. Independent sources, one shared index.</p><form class="home-search" action="/opportunities/" method="get" role="search"><label class="sr-only" for="home-query">Search all opportunities</label><input id="home-query" name="q" type="search" placeholder="Search all opportunities…"><button class="button">Search</button></form><nav class="category-tabs" aria-label="Opportunity categories"><a href="/opportunities/">All</a>${categories.filter(c=>c!=='other').map(c=>`<a href="/opportunities/${c}/">${label(c)}</a>`).join('')}</nav>${guideNavigation}</section><section class="wrap home-directory"><div class="directory-main"><div class="section-heading"><h2>Opportunity index</h2><span class="small">Deadline order · ${browseRecords.length} listings</span></div>${rows(latest).replace('class="collection-results"', `class="collection-results" data-preview-index="${e(previewIndex)}"`)}${latest.length?'':'<p>No published opportunities yet.</p>'}<a class="index-more" href="/opportunities/">Explore all opportunities →</a></div><aside class="directory-aside"><h2><a href="/opportunities/countries/">Opportunities by country</a></h2><nav class="publisher-countries" aria-label="Publisher countries">${publisherCountryLinks}</nav><h2>Source directory</h2><p>Original publishers and collection updates. <a href="/sources/countries/">Browse publishers by country</a>.</p><div class="publisher-list">${recentSources.map(s=>{const state=sourceCollectionState(s);const stamp=s.last_attempt_at||s.last_checked_at||(s.status==='success'?s.last_success_at:null);const formatted=collectionTime(stamp);return `<div><div class="publisher-list-heading"><a href="/sources/publisher/${slug(s.id)}/">${e(s.name)}</a><span class="source-status ${e(state.tone)}">${e(state.label)}</span></div><p>${e(publisherCountry(s)?countryName(publisherCountry(s)):"International / unspecified")} · ${formatted?`<time datetime="${e(stamp)}">${e(formatted)}</time>`:"Fetch time unavailable"}</p></div>`;}).join('')}</div><a href="/sources/">Explore all sources →</a><div class="community-panel"><p class="eyebrow">COMMUNITY</p><h2>Built together.</h2><p>Discover a source. Improve the index. Share your skills.</p><a class="button outline" href="/docs/contributing/">Get involved</a></div></aside></section>`);
async function listing(base,title,items,intro=''){
 const feedCountry = base.match(/^\/opportunities\/from\/([^/]+)\/$/)?.[1]?.toUpperCase() || '';
 const feedSource = sources.find(source => base === `/sources/publisher/${slug(source.id)}/`)?.id || '';
 const hasFeed = base === '/opportunities/' || Boolean(feedCountry || feedSource);
 const country = feedCountry === 'UNKNOWN' ? 'unknown' : feedCountry;
 const feed = hasFeed ? `<p class="small rss-subscription" data-feed-country="${e(country)}" data-feed-source="${e(feedSource)}"><a class="rss-link" href="${e(feedPath(country, feedSource))}">Subscribe via RSS</a><span class="rss-note"> · Publisher country and source only; clear other filters to subscribe.</span></p>` : '';
  const selected = categories.find(category => base.startsWith(`/opportunities/${category}/`));
  const scope = selected ? categoryGroups.get(selected) : allLocations;
  const publisherBase = selected ? `/opportunities/${selected}/from/` : '/opportunities/from/';
  const countryBase = selected ? `/opportunities/${selected}/` : '/countries/';
  const publisherLinks = filterLinks(scope.publishers, publisherBase, 'Publisher country not provided');
  const destinations = selected || base === '/opportunities/' ? scope.destinations :
      groupLocations(items, recordPublisherCountry).destinations;
  const destinationLinks = filterLinks(destinations, countryBase, 'Location not provided');
  const links = categories.map(category =>
      `<a href="/opportunities/${category}/">${e(label(category))}</a>`).join('');
  const sideFilter = (caption, options) => options ?
      `<details class="filter-section"><summary>${caption}</summary>
        <div class="filter-links">${options}</div></details>` : '';
  const filters = `<aside class="filters" aria-label="Browse opportunities">
    <details class="filter-section" open><summary>Categories</summary>
      <div class="filter-links"><a href="/opportunities/">All opportunities</a>${links}</div>
    </details>
    ${sideFilter('Publisher country', publisherLinks)}
    ${sideFilter('Destination', destinationLinks)}
  </aside>`;
  const chunks = paginate(items, config.pageSize);
  const index = await indexFile(items.map(indexedRecord));
  limits[base] = chunks.length;
  const search = controls(items);
  const heading = selected && base === `/opportunities/${selected}/`;
  const searchTitle = heading ? categoryTitles[selected] : title;
  const publisherNote = base.includes('/from/') ?
      '<p class="notice">Publisher country describes the source. Destinations and applicant eligibility may differ.</p>' : '';
  for (const [i, chunk] of chunks.entries()) {
    const route = i === 0 ? base : `${base}page/${i + 1}/`;
    const pageTitle = i === 0 ? searchTitle : `${searchTitle} – Page ${i + 1}`;
    let description = collectionDescription(pageTitle, items.length, Boolean(publisherNote));
    if (heading && i === 0) description = `${title}. ${categoryGuidance[selected]}`;
    if (feedSource) {
      description = `${pageTitle}. Check the source profile, collection history and links to the original publisher.`;
    }
    await page(route, pageTitle, description, `<section class="wrap section">
      <p class="eyebrow">EXPLORE THE INDEX</p><h1 class="page-title">${e(title)}</h1>
      ${intro}${publisherNote}
      <div class="catalog-layout">${filters}
        <div ${collectionAttrs(base, index, i)}>${search}${feed}
          ${resultsStatus(items.length, i, chunks.length)}${rows(chunk)}
          <nav class="pagination" aria-label="Catalog pages">${pagination(chunks.length, i, base)}</nav>
        </div>
      </div>
    </section>`);
  }
}

// Use the same nonempty groups for static links, listing pages and worker bounds.
async function locationListings(groups, category) {
  const title = category ? label(category) : '';
  const prefix = category ? `/opportunities/${category}/` : '/opportunities/';
  const hostBase = category ? prefix : '/countries/';
  for (const [code, items] of groups.destinations) {
    const name = code === 'unknown' ? 'Location not provided' : countryName(code);
    const subject = title || 'Youth opportunities';
    const heading = code === 'unknown' ? `${subject} — location not provided` : `${subject} in ${name}`;
    await listing(`${hostBase}${slug(code)}/`, heading, items);
  }
  for (const [code, items] of groups.publishers) {
    const subject = title || 'Opportunities';
    const heading = code === 'unknown' ? `${subject} — publisher country not provided` :
        `${subject} from publishers in ${countryName(code)}`;
    await listing(`${prefix}from/${slug(code)}/`, heading, items);
  }
}
await listing('/opportunities/', 'All opportunities', browseRecords, guideNavigation);
await locationListings(allLocations);
for (const [category, group] of categoryGroups) {
  await listing(`/opportunities/${category}/`, label(category), group.items,
      categoryIntroduction(category, group.items));
  await locationListings(group, category);
}

for (const guide of europeGuides) {
  const isStudyGuide = guide.route === '/study-in-europe/';
  const matches = isStudyGuide ? [] : browseRecords.filter(record => {
    const deadline = deadlineTime(record.deadline);
    return recordCategories(record).includes(guide.category) &&
      hasEuropeanDestination(record) && Number.isFinite(deadline) &&
      deadline >= now && recordKinds(record).length === 0;
  }).slice(0, 12);
  const updated = e(catalog.generated_at);
  const heading = isStudyGuide ? 'Find study funding' :
    'Listings with upcoming deadlines at the last build';
  const results = matches.length ? `<ol>${matches.map(record => {
    const eligibility = record.eligible_countries.map(countryName).join(', ');
    return `<li${expiry(record)}><p><a lang="${e(record.language || 'und')}"
      href="/opportunity/${slug(record.id)}/">${e(record.title)}</a> ·
      <a href="${e(safeUrl(record.url))}">Original listing</a></p>
      <p>Destination: ${e(record.host_countries.map(countryName).join(', '))}<br>
      Eligible countries: ${e(eligibility || 'Not provided. Check the publisher.')}<br>
      Deadline: ${deadline(record)}</p></li>`;
  }).join('')}</ol>` : isStudyGuide ?
    '<p>Browse <a href="/scholarships-in-europe/">European scholarships with upcoming deadlines</a> or find out how <a href="https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/studying-abroad">Erasmus+ study exchanges</a> work.</p>' :
    '<p>No matching dated listings were found at the last build.</p>';
  const mainEntity = matches.length ? {
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: matches.map((record, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${config.url}/opportunity/${slug(record.id)}/`,
      })),
    },
  } : {};
  await page(guide.route, guide.title, guide.description,
      `<section class="wrap section"><article class="prose">
      <h1>${e(guide.title)}</h1><p>${e(guide.intro)}</p>
      <p><a href="${e(guide.link)}">${e(guide.linkLabel)}</a></p>
      <h2>${e(guide.checkTitle)}</h2>
      <ol>${guide.checks.map(text => `<li>${e(text)}</li>`).join('')}</ol>
      <h2>${heading}</h2>
      <p>Index snapshot: <time datetime="${updated}">${date(catalog.generated_at)}</time>.
      Confirm current deadlines and application rules on each publisher’s website.</p>
      ${results}<p><a href="/opportunities/${guide.category}/">Browse all ${guide.category}</a>,
      including records without a published deadline.</p>
      </article>${guideNavigation}</section>`, mainEntity);
}

function countryCards(groups, prefix, unknown) {
  return sortedCodes(groups).map(code =>
      `<a class="source-card doc-card" href="${prefix}${slug(code)}/">
         <h2>${countryLabel(code, unknown)}</h2>
         <span>${groups.get(code).length === 1 ? '1 collected listing' : `${groups.get(code).length} collected listings`} →</span></a>`).join('');
}
await page('/opportunities/countries/', 'Opportunities by country',
    'Browse listings by destination or by the country of their publisher.',
    `<section class="wrap section"><h1 class="page-title">Opportunities by country</h1>
      <p class="lede">Browse by destination or publisher country.</p>
      <h2>Opportunity destinations</h2>
      <div class="source-grid">${countryCards(allLocations.destinations, '/countries/', 'Destination not provided')}</div>
      <h2>Publisher countries</h2>
      <div class="source-grid">${countryCards(allLocations.publishers, '/opportunities/from/', 'International / unspecified')}</div>
      <p><a href="/collection/">View collection coverage and source errors →</a></p>
    </section>`);
await page('/collection/','Collection coverage','Measured source collection and extracted records.',`<section class="wrap section"><h1 class="page-title">Collection coverage</h1><p class="lede">${sources.filter(s=>s.status==='success').length} of ${catalog.sources.length} published sources report a successful latest collection. ${sources.filter(s=>sourceCollectionState(s).status==='fail').length} failed; ${sources.filter(s=>sourceCollectionState(s).status==='blocked').length} blocked. ${sources.filter(s=>s.status==='fail' && s.partial===true).length} sources processed verified updates during an incomplete run. A reachable publisher page does not mean opportunity listings were extracted.</p><p>Website built: ${date(catalog.generated_at)} · <a href="/sources/">Source directory</a></p><div class="table-scroll"><table><thead><tr><th>Source</th><th>Collection</th><th>Opportunity / programme records</th><th>Unclassified records</th><th>Latest error</th></tr></thead><tbody>${sources.map(source=>{const items=records.filter(r=>r.source===(source.source||source.id));const state=sourceCollectionState(source);return `<tr><td><a href="/sources/publisher/${slug(source.id)}/">${e(source.name)}</a></td><td><span class="source-status ${state.tone}">${e(state.label)}</span></td><td>${items.filter(r=>r.kind&&r.kind!=='unknown').length}</td><td>${items.filter(r=>!r.kind||r.kind==='unknown').length}</td><td>${e(source.error||'')}</td></tr>`;}).join('')}</tbody></table></div></section>`);

function relatedListings(record) {
  const links = [`<a href="/sources/publisher/${slug(record.source)}/">More from ${e(sourceName(record))}</a>`];
  if (record.kind !== 'unknown' && !record.deadlineReview) {
    const types = new Set(recordCategories(record));
    for (const category of types) {
      if (categoryGroups.has(category)) {
        links.push(`<a href="/opportunities/${category}/">${e(label(category))}</a>`);
      }
    }
    if (hasEuropeanDestination(record)) {
      for (const guide of europeGuides.filter(item => types.has(item.category))) {
        links.push(`<a href="${guide.route}">${e(guide.title)}</a>`);
      }
    }
  }
  return `<nav class="category-tabs context-links" aria-label="Related opportunities">${links.join('')}</nav>`;
}
for (const record of records) {
  const summary = record.summary.trim();
  const fallback = `Check the original listing from ${sourceName(record)} for the application process and required documents.`;
  const summaryLanguage = summary ? record.summary_language || record.language : 'en';
  const introduction = !summary && recordKinds(record).length ? '' :
      `<p class="lede" lang="${e(summaryLanguage)}">${e(summary || fallback)}</p>`;
  await page(`/opportunity/${slug(record.id)}/`, record.title, detailDescription(record),
      `<section class="wrap section narrow${expiredClass(record)}"${expiry(record)}>
      <a class="text-link" href="/opportunities/">← Back to opportunities</a>
      <p class="eyebrow">${e(label(record.category || 'other'))}</p>
      <h1 class="page-title" lang="${e(record.language)}">${e(record.title)}</h1>
      ${introduction}${kindNotice(record)}
      <dl class="detail-grid">
        <dt>Destination</dt><dd>${record.host_countries.length ? e(record.host_countries.map(countryName).join(', ')) : 'Not provided'}</dd>
        <dt>Who may apply</dt><dd>${record.eligible_countries.length ? e(record.eligible_countries.map(countryName).join(', ')) : 'Not provided — check the source'}</dd>
        <dt>Deadline</dt><dd>${deadline(record)}</dd>
        <dt>Published</dt><dd>${date(record.published_at)}</dd>
        <dt>Last checked</dt><dd>${date(record.last_checked_at)}</dd>
        <dt>Publisher</dt><dd>${e(sourceName(record))}</dd>
      </dl>
      ${sourceAttribution(recordSource(record))}
      <a class="button" href="${e(safeUrl(record.url))}">${e(detailAction(record))}</a>
      <p class="notice">This is a discovery record. A recent collection does not guarantee that applications remain open. Confirm all information with the publisher.</p>
      ${relatedListings(record)}
    </section>`);
}
const metadataValue=value=>{
 if(value==null||value==='')return 'Not provided';
 if(typeof value==='object')return `<pre>${e(JSON.stringify(value,null,2))}</pre>`;
 if(typeof value==='string'&&/^https?:\/\//.test(value)&&safeUrl(value)!=='#')return `<a href="${e(safeUrl(value))}">${e(value)}</a>`;
 return e(value);
};
const sourceCard=s=>{
 const state=sourceCollectionState(s);const last=collectionTime(s.last_success_at);const website=safeUrl(s.website_url);
 const extra=Object.entries(s).filter(([key])=>!['id','source','name','description','website_url','publisher_country'].includes(key));
 return `<article class="source-card publisher-card"><div class="source-card-top"><span class="small">${e(publisherCountry(s)?countryName(publisherCountry(s)):'International / unspecified')}</span><span class="source-status ${state.tone}">${e(state.label)}</span></div><h2>${e(s.name)}</h2><p class="source-description">${e(s.description||'Description not provided by the source.')}</p>${sourceAttribution(s)}<div class="source-collection"><p><span>Last fully successful collection</span><strong>${last?`<time datetime="${e(s.last_success_at)}">${e(last)}</time>`:'No full success time recorded'}</strong></p><p class="small collection-note">${e(state.note)}</p></div><div class="source-actions"><a href="/sources/publisher/${slug(s.id)}/">Browse opportunities →</a>${website!=='#'?`<a class="source-website" href="${e(website)}" rel="noopener noreferrer">Official website ↗</a>`:'<span>Official website not provided</span>'}</div><details class="source-metadata"><summary>Source details and collection history</summary><dl><dt>Source identifier</dt><dd>${e(s.id)}</dd>${extra.map(([key,value])=>`<dt>${e(key.replaceAll('_',' '))}</dt><dd>${metadataValue(value)}</dd>`).join('')}</dl></details></article>`;
};
async function sourceListing(base,title,items){
 items=[...items].sort(sourceAlphabetic);
 const index = await indexFile(items.map(source => {
  const state = sourceCollectionState(source);
  const metadata = JSON.stringify(source, (key, value) => key === 'partial' ? undefined : value);
  return {
   html: sourceCard(source),
   search: state.label + ' ' + metadata,
   country: publisherCountry(source) || 'unknown',
   status: state.status,
  };
 }));
 const chunks=paginate(items,config.pageSize);
 limits[base] = chunks.length;
 for(let i=0;i<chunks.length;i++)await page(i===0?base:`${base}page/${i+1}/`,i === 0 ? title : `${title} – Page ${i + 1}`,'Explore original publishers by their country.',`<section class="wrap section"><p class="eyebrow">FOLLOW THE ORIGINAL</p><h1 class="page-title">${e(title)}</h1><p class="lede">Original publishers, their public information and collection results. A successful collection does not mean applications are open.</p><nav class="publisher-countries" aria-label="Publisher countries"><a href="/sources/">All sources</a>${directoryCountryLinks}<a href="/sources/countries/international/">International / unspecified</a></nav><div ${collectionAttrs(base,index,i)}>${controls(items,true)}${resultsStatus(items.length,i,chunks.length)}<div class="source-grid collection-results">${chunks[i].map(sourceCard).join('')}</div><nav class="pagination" aria-label="Source pages">${pagination(chunks.length,i,base)}</nav></div><p>Publishers can <a href="/docs/trust/#source-removal">request removal or correction</a>.</p></section>`);
}
await sourceListing('/sources/','A world of sources.',directory);
await page('/sources/countries/','Sources by country','Find opportunity publishers by country.',`<section class="wrap section"><h1 class="page-title">Sources by country</h1><p class="lede">Country describes the publisher, not the destination or eligibility of every opportunity.</p><div class="source-grid">${publisherCountries.map(c=>`<a class="source-card doc-card" href="/sources/countries/${slug(c)}/"><h2>${e(countryName(c))}</h2><span>${directory.filter(s=>publisherCountry(s)===c).length} sources →</span></a>`).join('')}<a class="source-card doc-card" href="/sources/countries/international/"><h2>International / unspecified</h2><span>${directory.filter(s=>!publisherCountry(s)).length} sources →</span></a></div></section>`);
for(const country of publisherCountries)await sourceListing(`/sources/countries/${slug(country)}/`,`${countryName(country)} — sources`,directory.filter(s=>publisherCountry(s)===country));
await sourceListing('/sources/countries/international/','International / unspecified sources',directory.filter(s=>!publisherCountry(s)));
function indexedSourcePages(pages) {
  if (!pages.length) return '';
  const links = pages.map(record =>
    `<li><a href="/opportunity/${slug(record.id)}/" lang="${e(record.language || 'und')}">${e(record.title)}</a></li>`);
  return '<section class="prose" aria-labelledby="indexed-pages">' +
      '<h2 id="indexed-pages">Indexed source pages</h2>' +
      `<p>${e(kindDefinitions.unknown.note)}</p><ul>${links.join('')}</ul></section>`;
}

function reviewSection(items) {
  if (!items.length) return '';
  const links = items.map(record =>
    `<li><a href="/opportunity/${slug(record.id)}/" lang="${e(record.language || 'und')}">${e(record.title)}</a></li>`);
  return '<section class="prose" aria-labelledby="deadline-review">' +
      '<h2 id="deadline-review">Deadlines awaiting verification</h2>' +
      '<p>These announcements have unverified dates. Check with the original ' +
      'organiser before relying on them.</p><ul>' + links.join('') + '</ul></section>';
}
const indexedPages = records.filter(r => r.kind === 'unknown' && !r.deadlineReview);
const reviews = records.filter(record => record.deadlineReview);
for (const source of sources) {
  const pages = indexedPages.filter(record => record.source === source.id);
  const pending = reviews.filter(record => record.source === source.id);
  await listing(`/sources/publisher/${slug(source.id)}/`,
      `${source.name} — opportunities`,
      browseRecords.filter(record => record.source === source.id),
      sourceCard(source) + indexedSourcePages(pages) + reviewSection(pending));
}
await page('/contact/','Contact','How to contact and collaborate with YouthOpp.',`<section class="wrap section narrow"><p class="eyebrow">CONTACT & SUPPORT</p><h1 class="page-title">Start in public when you can.</h1><p class="lede">GitHub is our primary communication channel so questions, decisions and improvements stay visible and reusable.</p><div class="prose"><h2>youthopps.org</h2><p>For the site, search, design and documentation: <a href="https://github.com/YouthOpps/youthopps.github.io/discussions">Discussions — questions and ideas</a> · <a href="https://github.com/YouthOpps/youthopps.github.io/issues/new">Report a site bug</a>.</p><h2>data-pipeline</h2><p><a href="https://github.com/YouthOpps/youthopps.github.io/discussions/categories/ideas">Suggest a source or ask about data collection</a> · <a href="https://github.com/YouthOpps/data-pipeline/issues/new">Report an adapter or collection bug, propose an improvement or correct data</a>.</p><p>If you publish your own opportunities, <a href="/docs/contributing/#integrate-your-own-website">contribute a source integration</a> using your public API, feed or website.</p><h2>Email</h2><p>When GitHub is not suitable, especially for private or sensitive communication, email <a href="mailto:contact@youthopps.org">contact@youthopps.org</a>.</p><p>Do not publish personal, confidential or sensitive information in Discussions or Issues.</p></div></section>`);
await page('/bot/', 'YouthOppsBot',
    'Learn how YouthOppsBot reads public opportunity listings, respects robots.txt and limits requests. Find out how to request a correction or removal.',
    `<section class="wrap section narrow">
      <p class="eyebrow">FOR PUBLISHERS</p>
      <h1 class="page-title">YouthOppsBot</h1>
      <p class="lede">A transparent crawler for public opportunities.</p>
      <div class="prose">
        <p>YouthOpp is an independent project run by an individual.
          It is not a registered nonprofit organization.</p>
        <h2>What we index</h2>
        <p>We collect factual information about scholarships, programmes,
          internships and other early-career opportunities from public pages
          and structured data. We credit and link to original publishers. Publishers
          remain the authority for eligibility, deadlines and applications;
          we do not reproduce full articles.</p>
        <h2>Identify our requests</h2>
        <p>Our crawler uses this HTTP User-Agent:</p>
        <pre><code>YouthOppsBot/1.0 (+https://youthopps.org/bot/)</code></pre>
        <h2>How we collect</h2>
        <p>Each collection run checks HTTP access and robots.txt before
          reading the source. A missing robots.txt or no applicable denial
          allows collection. We respect explicit access restrictions and do
          not bypass authentication or human verification.</p>
        <p>We prefer free public APIs, RSS or Atom feeds, XML and sitemaps.
          When necessary, we read the public data used by the website or its
          HTML. We follow relevant listing pages to collect older calls that
          remain current.</p>
        <p>A complete run replaces the source’s listings. If an error,
          access restriction or the five-hour collection limit interrupts a
          run, we can publish verified updates and keep earlier eligible
          listings we did not revisit. The five hours are shared across
          collection workers. We remove confirmed expiries after every run.
          A first incomplete run needs eligible listings for publication.</p>
        <p>Usable publisher rate-limit headers take priority over the default
          request budget. Without such instructions, our default policy allows
          at most five requests in a rolling minute, at least 12.2 seconds
          after each response completes and at least 30 seconds between
          inventory page requests after completion. This includes redirects
          and retries in the publisher request budget.</p>
        <p>We honor Retry-After and applicable rate restrictions. We stop
          when access is explicitly refused. Technical failures are reported
          separately from blocked access. Collection status and the last successful
          update are available on our <a href="/sources/">source pages</a>.
          See the <a href="/docs/architecture/">collection process</a>.</p>
        <h2>Questions, corrections and removal</h2>
        <p>Email <a href="mailto:contact@youthopps.org">contact@youthopps.org</a>
          for crawler questions, private concerns, or requests to correct or
          remove a link or source. Include the affected URLs; a reason is
          optional. Please do not post sensitive information publicly.</p>
        <p>A maintainer reviews requests; submitting a request does not
          automatically remove content. Current listings and historical Git
          copies are separate. See our
          <a href="/docs/trust/#source-removal">source-removal policy</a>
          and <a href="/contact/">contact options</a>.</p>
      </div>
    </section>`);
const overview=await fs.readFile(path.join(root,'docs/start-here.md'),'utf8');
const missionSections = overview.split(/(?=^## )/m).filter((section) =>
  /^## Our (mission|vision|approach)\r?\n/.test(section));
const missionContent = '# Our mission\n\n' +
  'More opportunity. Less searching.\n\n' + missionSections.join('\n');
await page('/about/', 'About YouthOpp',
    'See how YouthOpp collects scholarships, internships and other opportunities, checks source updates and helps students find the original announcements.',
    `<section class="wrap section"><article class="prose">${markdown(missionContent)}
      <h2>How the index works</h2>
      <p>YouthOpp is a free opportunity index for students, recent graduates and
        young people. It covers scholarships, internships, fellowships, volunteering,
        training and jobs from publishers in Europe and beyond.</p>
      <p>Source adapters collect factual details into a versioned catalog. The
        website validates the published records and shows collection dates, failures
        and blocked access in the <a href="/sources/">source directory</a>.
        The site labels listings as expired once their deadlines pass.
        Each source’s collection job keeps previously published listings for six
        calendar months after the application deadline. It removes them on the
        first successful full refresh after that period. Missing deadlines
        and eligibility remain unknown. Follow the original listing for current
        application conditions.</p>
      <p>See the <a href="/docs/architecture/">collection and publication process</a>,
        <a href="/contact/">report inaccurate information</a> or
        <a href="/docs/contributing/">contribute to the open-source project</a>.</p>
    </article></section>`);
const docsDir=path.join(root,'docs');
const docOrder=['start-here','architecture','contributing','ai-rules','trust'];
const docFiles=(await fs.readdir(docsDir)).filter(f=>f.endsWith('.md')).sort((a,b)=>docOrder.indexOf(a.replace('.md',''))-docOrder.indexOf(b.replace('.md','')));
const docItems=await Promise.all(docFiles.map(async filename=>{
 const text=await fs.readFile(path.join(docsDir,filename),'utf8');
 return {text,title:text.match(/^# (.+)$/m)?.[1]||filename,route:`/docs/${slug(filename.replace('.md',''))}/`,summary:text.split(/\r?\n\r?\n/)[1]||''};
}));
for(const doc of docItems){
 const navigation=`<nav class="docs-nav" aria-label="Documentation">${docItems.map(item=>`<a href="${item.route}" ${item.route===doc.route?'aria-current="page"':''}>${e(item.title)}</a>`).join('')}</nav>`;
 await page(doc.route,doc.title,doc.summary,`<section class="wrap section docs-page"><a href="/docs/" class="text-link">← All guides</a>${navigation}<article class="prose">${markdown(doc.text)}</article></section>`);
}
await page('/docs/','Project documentation','Learn about YouthOpp’s purpose, architecture, contributions, operating practices and source policy.',`<section class="wrap section"><p class="eyebrow">UNDERSTAND THE PROJECT</p><h1 class="page-title">A few guides. The whole picture.</h1><p class="lede">Start with the purpose. Follow the data. Find your place to contribute.</p><div class="docs-grid">${docItems.map((d,i)=>`<a class="source-card doc-card" href="${d.route}"><span class="doc-number">0${i+1}</span><h2>${e(d.title)}</h2><p>${e(d.summary)}</p><span>${d.route.includes('ai-rules')?'View authoritative GitHub references':'Read the guide'} →</span></a>`).join('')}</div></section>`);
// Serve one static error document at the missing URL. Reuse the catalogue
// search contract and real detail links without guessing a replacement.
const alternatives = [];
const closingDates = new Set();
const horizon = now + 14 * 86_400_000;
for (const record of browseRecords) {
  const deadline = deadlineTime(record.deadline);
  if (deadline < horizon || ['closed', 'expired'].includes(record.status)) continue;
  const day = Number.isFinite(deadline) ? Math.floor(deadline / 86_400_000) : null;
  if (day !== null && closingDates.has(day)) continue;
  closingDates.add(day);
  alternatives.push(record);
  if (alternatives.length === 3) break;
}
const notice = 'This listing may have been removed, or the link may be incorrect.';
await page('/404/', 'Page not found', notice, `
  <section class="wrap home-intro">
    <p class="eyebrow">404</p>
    <h1>Page not found</h1>
    <p>${notice} Search for another opportunity below.</p>
    <form class="home-search" action="/opportunities/" method="get" role="search">
      <label class="sr-only" for="missing-query">Search all opportunities</label>
      <input id="missing-query" name="q" type="search" placeholder="Search all opportunities…">
      <button class="button" type="submit">Search</button>
    </form>
    <nav class="category-tabs" aria-label="Continue browsing">
      <a href="/opportunities/">Browse all opportunities</a>
      <a href="/">Back to home</a>
    </nav>
  </section>
  ${alternatives.length ? `<section class="wrap section" data-missing-alternatives>
    <h2>Other opportunities</h2>${rows(alternatives)}
  </section>` : ''}`);
await fs.copyFile(path.join(root,'_headers'),path.join(out,'_headers'));
const replacedDocs={
 'mission-and-product':'start-here','ai-governance':'ai-rules',
 'accessibility':'trust','privacy':'trust','source-removal':'trust','security':'trust','design-and-rights':'trust',
 'adapter-contract':'architecture','cloudflare-pages':'architecture','data-model':'architecture','data-quality':'architecture','operations':'architecture','pipeline-adapters':'architecture','pipeline-operations':'architecture','site-settings':'architecture',
 'source-research':'architecture','quality-review':'architecture','access-review-2026-10-05':'architecture','country-renewal-2026-10-05':'architecture','oead-access-review-2026-10-05':'architecture','spain-access-review-2026-10-05':'architecture',
 'contributor-scoring':''
};
const redirects=[`${basePath}/contributors ${basePath}/ 301`,`${basePath}/contributors/* ${basePath}/ 301`,...Object.entries(replacedDocs).flatMap(([old,target])=>[`${basePath}/docs/${old} ${basePath}/docs/${target?target+'/':''} 301`,`${basePath}/docs/${old}/ ${basePath}/docs/${target?target+'/':''} 301`])];
await writeRouting(out, config, limits, redirects, routes);
await fs.cp(path.join(root,'assets'),path.join(out,'assets'),{recursive:true});await fs.writeFile(path.join(out,'assets',discoveryName),discoveryScript);await fs.writeFile(path.join(out,'assets',indexScriptName),indexScript);await fs.writeFile(path.join(out,'assets',stylesheetName),stylesheet);await fs.writeFile(path.join(out,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${config.url}/sitemap.xml\n`);await writeSitemaps({out,siteUrl:config.url,routes,records});await fs.writeFile(path.join(out,'llms.txt'),`# ${config.title}\n\n${config.description}\n\n${config.title} is a discovery index. Original publishers are the authority. Titles preserve source language. Missing eligibility is unknown.\n\n- [Mission](${config.url}/about/)\n- [Opportunities](${config.url}/opportunities/)\n- [Sources](${config.url}/sources/)\n- [Collection coverage](${config.url}/collection/)\n- [Source policy and corrections](${config.url}/docs/trust/)\n- [Contact](${config.url}/contact/)\n- [Contribute](${config.url}/docs/contributing/)\n\n## European opportunity guides\n\n${europeGuides.map(guide=>`- [${guide.title}](${config.url}${guide.route})`).join('\n')}\n`);await fs.writeFile(path.join(out,'build-report.json'),JSON.stringify({generated_at:catalog.generated_at,records:records.map(r=>({id:r.id,source:r.source,publisher_country:recordPublisherCountry(r),host_countries:r.host_countries,kind:r.kind||'unknown',...(r.deadlineReview ? {deadlineReview: true, reportedDeadline: r.reportedDeadline} : {})})),routes})+'\n');await fs.writeFile(path.join(out,'.nojekyll'),'');await compactJsonOutput(out);return{routes,records:records.length,out};
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(await build());

