import fs from 'node:fs/promises';
import path from 'node:path';
import {deadlineTime, loadData} from './data.mjs';
import {verifyRouting} from './verify-routing.mjs';
const out=process.argv[2]||'dist';
const catalog=await loadData(process.env.DATA_PATH||'data-source/datas');
const report=JSON.parse(await fs.readFile(path.join(out,'build-report.json'),'utf8'));
const records=catalog.opportunities;
const builtAt = Date.parse(report.generated_at);
const deadlines = {upcoming: 0, elapsed: 0, unknown: 0, review: 0, upstreamFutureExpired: 0};
const renderedIds = new Set(report.records.map(record => record.id));
if(report.records.length!==records.length||renderedIds.size!==records.length)throw Error('Build lost or duplicated catalog records');
for(const record of records){
 if(!renderedIds.has(record.id))throw Error('Missing rendered record');
 const html=await fs.readFile(path.join(out,'opportunity',record.id.toLowerCase(),'index.html'),'utf8');
 const deadline = deadlineTime(record.deadline);
 const expired = deadline < builtAt;
 if (html.includes('<span class="expiry-label">Expired</span>') !== expired) {
   throw Error(`Incorrect static expiry label: ${record.id}`);
 }
 if (record.deadlineReview) {
   if (!html.includes('Deadline awaiting verification') ||
       html.includes(record.reportedDeadline) || html.includes('data-deadline=')) {
     throw Error(`Unverified deadline presented as fact: ${record.id}`);
   }
   deadlines.review++;
 } else if (!Number.isFinite(deadline)) deadlines.unknown++;
 else if (expired) deadlines.elapsed++;
 else {
   deadlines.upcoming++;
   if (record.status === 'expired') deadlines.upstreamFutureExpired++;
 }
 if(!html.includes('row-title')&&!html.includes('page-title'))throw Error('Empty opportunity detail');
}
for(const route of report.routes)await fs.access(path.join(out,route,'index.html'));
if (!process.env.SITE_URL || process.env.SITE_URL === 'https://youthopps.org') {
  await verifyRouting(out, report.routes);
}
const sourceCountries = new Map(catalog.sources.map(source => [source.id, source.publisher_country]));
const listedCountries = new Set();
for (const record of records) {
  if (record.kind === 'unknown' || record.deadlineReview) continue;
  const country = /^[A-Z]{2}$/.test(record.publisher_country) ?
      record.publisher_country : sourceCountries.get(record.source);
  if (country) listedCountries.add(country);
}
for (const country of listedCountries) {
 const route=`/opportunities/from/${country.toLowerCase()}/`;
 if(!report.routes.includes(route))throw Error('Missing publisher country record collection');
 const html=await fs.readFile(path.join(out,route,'index.html'),'utf8');
 if (!/<tr class="opportunity(?: expired)?"/.test(html)) throw Error('Country page contains no record rows');
}
console.log(JSON.stringify({records:records.length,routes:report.routes.length,countryCollections:'verified',generated_at:report.generated_at,
 deadlines,sourceFreshness: {
   sources: catalog.sources.length,
   failed: catalog.sources.filter(source =>
     source.status === 'fail' && source.state !== 'blocked').length,
   blocked: catalog.sources.filter(source =>
     source.status === 'fail' && source.state === 'blocked').length,
   partial: catalog.sources.filter(source =>
     source.status === 'fail' && source.partial === true).length,
   missingSuccessTimestamp: catalog.sources.filter(source => !source.last_success_at).length,
   successOlderThanWeek: catalog.sources.filter(source =>
     Date.parse(source.last_success_at) < builtAt - 7 * 86400000).length,
 }}));
