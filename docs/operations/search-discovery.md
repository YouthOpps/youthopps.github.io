# Search discovery baseline and operating procedure

Measured 2026-11-30 against youthopps.org and website base 61dab8e5c8a1dadfff76944a6e6897160be2dba0 with published data snapshot 46da41def9a9e0f91337f8f391a4a91722260e35. Live build report returned 9,860 records and 13,114 routes, built at 12:36 UTC. The candidate uses that same pinned data. PR 58 added truthful static expiry on main during the audit. This branch preserves that fix and verifies it across the full pinned dataset. See [issue 56](https://github.com/YouthOpps/youthopps.github.io/issues/56).

## Production HTTP evidence

All 64 checks returned 200 without redirects for GET and HEAD on four routes with a control user agent and Googlebot, bingbot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot and Claude-User user-agent tokens. GET bodies matched across user agents for each route. HEAD responses had no body. Repeat with curl using the HTTPS canonical origin, saving headers and bodies separately. For vendor IP verification, use Cloudflare records and each operator’s published verification procedure.

| URL | GET bytes | Media type | Observed cache behaviour |
| --- | ---: | --- | --- |
| / | 23,026 | text/html; charset=utf-8 | DYNAMIC, max-age=0 |
| /robots.txt | 66 | text/plain; charset=utf-8 | REVALIDATED, max-age=14400, conditional GET 304 |
| /sitemap.xml | 5,710 | application/xml | DYNAMIC, max-age=0, ETag present |
| /llms.txt | 464 | text/plain; charset=utf-8 | DYNAMIC, max-age=0, ETag present |

The robots body has a wildcard allow rule and an HTTPS sitemap declaration. The sitemap is an XML index with 60 child sitemaps. The page sitemap has 3,254 URLs. The discovery file is Markdown with links to the main site sections. The web search URL opener separately returned internal errors on all three files, although the branded query returned the canonical homepage. The origin responses above rule out a blanket outage for the tested requests. The reason for the search adapter errors and the behavior for traffic from verified crawler IPs remain unknown.

Plain HTTP redirected to HTTPS with 301. The extensionless opportunities URL without the trailing slash redirected with 308. The old operations documentation redirected with 301. HTTPS www returned 200 and declares the non-www canonical. Confirm Cloudflare zone ownership and redirect settings before consolidating the alias.

The repository documents Cloudflare Pages using Node 22, npm run build, dist and main. Zone configuration, Pages UI, verified crawler identity, WAF actions, AI Crawl Control, rate-limit events, and Google and Bing index coverage require owner access. Review Security Events and AI Crawl Control by path, verified bot category and action. Check both allow and challenge/block events. Keep search bots and user-triggered fetches independent of GPTBot and ClaudeBot training/crawling policy. The candidate preserves the existing robots policy. A wildcard allows cooperative bots unless overridden elsewhere. See [Cloudflare bot reference](https://developers.cloudflare.com/ai-crawl-control/reference/bots/) and [OpenAI crawler documentation](https://developers.openai.com/api/docs/bots).

## Canonical routing

The production build emits a [Pages advanced-mode handler](https://developers.cloudflare.com/pages/functions/advanced-mode/)
in `dist/_worker.js`. It handles only `youthopps.org` and `www.youthopps.org`.
All other hosts, including preview deployments, use `env.ASSETS.fetch`.
The existing static redirect file remains available. The handler also
receives the same mappings because [Pages redirect rules](https://developers.cloudflare.com/pages/configuration/redirects/)
alone cannot combine query-based pagination with host consolidation.

* Keep both custom domains on the same deployment and Always Use HTTPS on.
  Use the literal origin `https://youthopps.org`, a reviewed alias or the
  original path, and the original parameters except a consumed `page`.
  Never redirect an unknown detail to the home page or a category.
* On built collections accept one positive decimal page without leading
  zeroes. Page one uses the base directory. The last generated page is the
  upper bound. Invalid, duplicate or out-of-range values return a non-cacheable
  404. Other endpoints retain their query. Client filters can narrow the
  result further. The browser then replaces an unavailable filtered page
  with its last matching page and keeps filter state.
* A missing listing returns the shared static 404 at its original path.
  Keep it out of sitemaps and retain its noindex directive. Never redirect
  an individual listing to a different listing, even when titles match.
  Search submits to the full opportunity index using the existing q filter.
  Alternative links come from the same build and exclude records awaiting
  review or already expired. Dated alternatives close at least 14 days after
  the build and use distinct closing days. The browser hides expired suggestions
  on load, on return and during periodic expiry checks. When none remain,
  the section disappears. Normal listings retain their expiry labels.
  The home and browse links also work without JS.

### Static paths and zone prerequisites

The [Functions route list](https://developers.cloudflare.com/pages/functions/routing/)
covers collections, documentation and contributor paths. Listings, missing
IDs, the homepage, static assets, sitemaps and feeds use the static service.
Check [shared capacity](https://developers.cloudflare.com/pages/functions/pricing/)
before rollout. The HTTPS upgrade must remain independent of Function availability.

Run `node scripts/zone-rules.mjs` to print the two disabled www rule templates.
Use the directory rule first. Both preserve the query and leave legacy collection
page queries to the deployment. Keep catalogue IDs, individual article mappings,
page counts and collection-specific allowlists out of provider configuration.
No account-level list is needed. The site validates page numbers from the same
snapshot as its HTML. With [Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/)
enabled, an HTTP page query can require an HTTPS upgrade before Pages sees it.

### Verification and rollback

Run `npm run check` and `python3 scripts/check-discovery.py --build dist`.
Check both schemes and hosts with GET and HEAD. Test clean URLs, filters, page
one, the last page, one beyond the end, malformed and repeated query values.
Check return codes, first Location, the complete chain and final canonical.
Check that a removed ID returns 404 with no replacement Location, and exercise
its search, navigation and alternative links. Check reachable details, source
pages, feeds and sitemap coverage. Do not treat cached 301s as fresh responses.

On regression restore the last good deployment and matching data snapshot,
checking for obsolete listing aliases before promotion. Keep the two www rules
independent of catalogue changes. Revert only a faulty rule, preserve DNS and
HTTPS protection, and recheck all affected endpoints.

## Priorities and root causes

| Priority | Evidence and likely effect | Candidate or follow-up |
| --- | --- | --- |
| P0 | No site-wide failure reproduced by the HTTP checks. | Escalate verified widespread 5xx, crawl denial or canonical/indexing failure when observed. |
| P1 | Five candidate intent routes returned 404. The catalog had taxonomy and country filters but no dedicated Europe study, internship or scholarship entry points. | Add three static guides with distinct intent, metadata, cross-links and sitemap entries. Reuse existing fellowship and volunteering routes. |
| P1 | 390 generated pages were unreachable from home, including 13 entry points and their pagination branches associated with unknown publisher country and country hubs. The base scan found no broken internal links. | Link country hubs and the unknown publisher-country branch of each category. Verify reachability from home over HTML anchor links. |
| P1 | All elapsed-deadline details hid the expired badge in initial HTML and relied on client refresh. | Preserve the static expiry fix from PR 58, retain client updates and verify every detail against the build clock. |
| P2 | Opportunity pagination repeated titles and descriptions. The live sitemap includes all generated entries, including archives and low-information pages. | Add page-number-specific metadata for opportunity collections. Evaluate exclusion of genuinely thin pages against Search Console data before changing sitemap policy. |
| P2 | One shared homepage/catalog search index is 13.24 MB raw and about 832 KB in local gzip. JavaScript fetches it on discovery pages for client search and deadline reordering. | New guides avoid this index. Profile network, parse and hydration costs on a throttled mobile run before changing search architecture. |
| P2 | Data contract cannot reliably infer full funding, cross-border eligibility or rolling applications from blank fields. Five records had a funding field in the pinned snapshot. | Do not publish fully funded or international eligibility collections until reliable facts and sufficient coverage exist. Seek adapter-level corrections with dated publisher evidence. |
| P3 | HTTPS www serves duplicate content with canonical hints. | Consider a 301 at the Cloudflare zone after owner validation. Preserve existing canonical paths. |

## Deadline integrity and static output

The pinned snapshot contained 600 future or currently due dated records, 271 elapsed and 8,989 without deadlines. Zero upcoming records were marked expired upstream at the audit time. Of the elapsed records, 260 had upstream status open and 11 unknown. Twelve undated records had upstream status expired. Source status and publisher-verified availability differ from deadline-derived status; investigate source discrepancies individually. Eleven of 60 latest collection attempts failed and 14 sources had a last success older than seven days. Last-good records remain when a run fails.

Explicit offsets produce an absolute UTC instant. A date without a time zone remains eligible through end of day in UTC-12 as a conservative bound. A missing deadline does not establish ongoing applications, expiry or ineligibility. Do not infer rolling status from the absence of a deadline. Browser expiry recalculates on load, every 30 seconds and on returning to the tab. The static label and ordering reflect the deployment snapshot. The daily data-sync job only rebuilds on a data cursor change, so a stale deployment can still lag browser-rendered deadline labels. Guide copy states the snapshot date and points to the publisher for current conditions.

Publisher country describes the indexing source, destination describes where the opportunity occurs, and eligible countries describe the supplied country restriction only. Language, study level, residency and other applicant conditions may appear only in the original listing. The guide geography follows the UN M49 European set and includes the UK. The study overview links to scholarship listings instead of duplicating them. The two listing guides show up to 12 upcoming-dated cases with known European destinations and link directly to publishers.

## Before and after validation

| Check | Production/base | Candidate |
| --- | --- | --- |
| Sitemap and HTML routes | 13,114 | 13,117, 60 unique child sitemap files |
| Reachable via HTML links from home | 12,724 of 13,114 | 13,117 of 13,117 |
| Three guide routes | 404 | 200 in local static serving, self-canonical, present in sitemap |
| Static expiry | elapsed date label hidden until JS | all 9,860 detail labels verified against one build timestamp |
| Structured data | Organization, WebSite, WebPage or CollectionPage, BreadcrumbList | same graph plus ItemList for visible guide listings where present |
| Verification | 58 Node tests passed | 59 passed; full build, sitemap and HTML link/graph checks passed |
| Responsive browser QA | static base inspected | independent Chromium, eight routes at 390, 1280, 2048 and 2100 CSS px; no horizontal page overflow with JS disabled |
| Browser interactions | existing filters and live expiry | keyboard skip link, combined filters, paging, browser Back, reset and simulated deadline transition passed |

Homepage HTML was about 23.0 KB raw in the base and 23.5 KB in the candidate. The internship guide was about 14.4 KB raw and has no search dataset dependency. Gzip sizes are local estimates. Lighthouse, CrUX and real-device field performance were not measured. JSON-LD checks validate graph shape and correspondence to visible links, not rich-result entitlement. JobPosting requires eligible single-job pages and reliable employer, location, application and expiration data; it is withheld. See [Google JobPosting policies](https://developers.google.com/search/docs/appearance/structured-data/job-posting).

## Search and recommendation baseline

Five separate unbranded searches were run using the available web retrieval interface. No YouthOpp URL appeared in the returned result sets. Provider results are samples and cannot certify Google/Bing rank or deindexing. A separate branded query surfaced the homepage.

| ID | Exact query | Representative observed results |
| --- | --- | --- |
| Q1 | I am looking for opportunities to study or do an internship in Europe. | Erasmus+, European Education Area, ENGAGE.EU |
| Q2 | Where can I find scholarships for international students? | European Education Area funding guide, StudyDecidr |
| Q3 | What are the best free platforms for finding internships abroad? | FAU, ENGAGE.EU, University of Hohenheim, FH Aachen |
| Q4 | Where can young people find international opportunities? | Eurodesk Opportunity Finder, European Youth Portal |
| Q5 | Avrupa ülkelerinde okumak veya staj yapmak için fırsatlar arıyorum. | Istanbul Sabahattin Zaim University, Rota, Özyeğin University, European Youth Portal |

| Platform and mode | Tested | Brand mentions | Visible domain citations | Notes |
| --- | --- | ---: | ---: | --- |
| Gemini Auto | Q1 and Q5, new conversations | 0/2 | 0/2 | Erasmus+ in both. Turkish answer also surfaced DAAD and Erasmus Mundus. |
| Perplexity Search | Q1, anonymous | 0/1 | 0/1 | Erasmus+ surfaced, 10 sources displayed. Q5 stopped at a sign-in request and is untested. |
| ChatGPT Search UI | Untested | — | — | Browser access unavailable. Web retrieval results above measure retrieval only. |
| Claude | Untested | — | — | Sign-in required. |
| Microsoft Copilot | Untested | — | — | Browser navigation unavailable. |

### Repeatable benchmark

Each month and before/after a material release, submit Q1–Q5 independently in fresh conversations with the same locale, location, account mode and recorded search setting. Use at least two independent runs per prompt when available. Do not mention the project, attach listings or steer follow-ups before scoring. Record UTC date, platform, model/mode, locale, query ID, appearance, recommendation, clickable citation URLs, destination and eligibility accuracy, and evidence location. Save response artifacts privately if they contain account information. Mark blocked or missing responses untested and exclude them from denominators. Track recommendation rate and citation rate separately by platform, language and intent. One result can mention a domain without recommending or citing it. Repeat exact unbranded web searches, recording returned URLs and any canonical YouthOpp matches. Track impressions, clicks, indexed pages and submissions separately in owner consoles. The benchmark is a visibility signal, not a causal ranking experiment.

## Competitor and citation gaps

| Resource | Observed strength | Implication for YouthOpp |
| --- | --- | --- |
| [Eurodesk Opportunity Finder](https://programmes.eurodesk.eu/en) | Mobility taxonomy, multiple language entry points, deadline-led cards and a documented information network. A retrieved Open section also contained past dates, so search snapshots require deadline checks. | Pair deadline visibility with collection timestamp and show why a listing fits the destination filter. |
| [European Youth Portal](https://youth.europa.eu/go-abroad/studying/find-and-get-scholarship_en) | EU identity, intent-specific articles and localized pages. References competing directories. | Write compact paths from discovery to original application source and have university or youth advisers review their usefulness. |
| [Erasmus+ traineeships](https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/traineeships-abroad-for-students) | Primary programme authority with conditions and where-to-apply guidance. The official page links ErasmusIntern. | Link official programme conditions and keep general guidance separate from eligibility claims. |
| [ScholarshipPortal reference](https://education.ec.europa.eu/study-in-europe/planning-your-studies/scholarships-and-funding) | Named independently in EU funding guides. Recognizable funding-specific intent and filters for origin, destination and education level described by the guide. | Earn citations with transparent funding and eligibility filters once verified coverage supports them. |
| [EURAXESS](https://euraxess.ec.europa.eu/jobs/search) | Research-focused jobs, funding and hosting search on an EU domain. Referenced independently from the European Education Area funding guide. | Keep fellowship discovery distinguishable from research job listings and expose provenance. |

Competitor coverage and citation signals refer to the sampled pages. Freshness and usability were not scored across complete catalogs. A bounded branded search surfaced YouthOpp's own homepage and did not establish unrelated endorsements.

## Outreach queue

Use resource fit, not authority or link placement, as the acceptance criterion. Send only after owner approval. Record target, resource page, contact channel, sent date, response and independently verified reference URL. Recheck channels before sending.

| Order | Organization and public resource | Public contact | Reason |
| --- | --- | --- | --- |
| 1 | [ENGAGE.EU career guidance internships](https://www.engageuniversity.eu/career-guidance-2/internships/) | [General contact form](https://www.engageuniversity.eu/contact-us/) | Maintains a cross-border internship directory for students across its member universities. |
| 2 | [FAU internships abroad](https://www.fau.eu/studying/organizing-your-studies-and-where-to-go-for-advice/going-abroad/work-experience-abroad/finding-internships-abroad/) | [International study advice contact form](https://www.fau.eu/studying/international-students/international-study-advice/) | Lists free internship search resources and advises outbound students. |
| 3 | [University of Piraeus mobility for traineeships](https://www.unipi.gr/en/international-relations-office/erasmus-2-2/mobility-for-traineeship-program-countries/) | [Outgoing mobility office](https://www.unipi.gr/en/international-relations-office/department-of-international-relations-contact/), outgoing-erasmus@unipi.gr | Can assess whether students need a broader destination and publisher index before applying. |
| 4 | [Erasmus Student Network, ErasmusIntern](https://erasmusintern.org/content/about) | [ESN project’s ErasmusIntern terms/contact route](https://erasmusintern.org/content/terms-and-conditions-use-erasmusinternorg) | Potential student-network feedback on application routing and avoiding overlapping resource claims. |
| 5 | [Eurodesk Türkiye information points](https://eurodesk.ua.gov.tr/information-points) | [Official contact](https://eurodesk.ua.gov.tr/contact-us/), eurodesktr@eurodesk.eu | Turkish user guidance and localization feedback once a reviewed Turkish guide exists. |
| 6 | [Eurodesk European network](https://eurodesk.eu/get-in-touch/) | Official cooperation route or info@eurodesk.eu | Can advise whether the independent index complements existing mobility resources. |

**University and career advisers**

Subject — A free internship resource for your students

Hello [team], I maintain YouthOpp, a free, open-source opportunity index. I saw that your [resource page] helps students find internships abroad. Our [guide URL] shows destination and deadline information and links back to the original advert. If this fills a gap in your guide, would you consider including it? I would also welcome feedback on the information your students need before they apply. Thank you, Fatih

**Youth and mobility networks**

Subject — Feedback on a youth opportunity guide

Hello [team], YouthOpp helps young people discover scholarships, internships and other opportunities through links to original publishers. We are improving our [guide URL] for [audience]. Could you tell me what information your students most often struggle to find? If you find the guide useful, you are welcome to share it with your community. Thank you, Fatih

## Monitoring and roadmap

- **Every build and pull request.** Run npm run check and python3 scripts/check-discovery.py --build dist. The build logs dated upcoming, elapsed, missing deadline, upstream-future-expired and source freshness counts. Upcoming counts are date-derived. Compare them by snapshot; investigate unexpected changes in the source project. The Python check walks static HTML from home and checks canonical URLs, all child sitemap XML and visible JSON-LD links. The standard CI job runs both.
- **Weekly live check.** The [production discovery Action](https://github.com/YouthOpps/youthopps.github.io/actions/workflows/check-discovery.yml) samples GET and HEAD responses, parses the sitemap index and two children, and checks core routes and the three guides. Keep zone-level rate limits in place.
- **Publisher verification after deployment.** Run the same Action on main after the website sync and Cloudflare deployment finish. Enter a source slug such as `ee-harno` in `publishers`, use commas for multiple sources, or enter `*` for all published sources. A blank input keeps the weekly sample. The Action compares each live status, attempt and success time, search index, paginated listing and source sitemap with the website's pinned data. The log shows the data revision and counts. An indexed source page with unknown eligibility is counted separately from search results. A match for a failed or blocked source verifies the retained data only. Investigate stale deployments and mismatches before claiming delivery.
- **30 days.** After merge and deployment, confirm the site build and endpoint matrix. Submit the canonical sitemap in Search Console and Bing Webmaster Tools. Inspect home, each guide, one collection page and several fresh and expired details. Review Cloudflare verified-bot actions, capture a mobile Lighthouse baseline, and record weekly indexed URLs and query impressions. Ask the first three outreach targets for feedback after approval.
- **60 days.** Review guide impressions and cited URLs, and retest Q1–Q5. Check undated and failing source samples against retained evidence and create individual data-pipeline issues where publisher facts warrant corrections. Test a professionally reviewed Turkish version of the study/traineeship guide if a maintainer can update it. Compare search payload performance before scheduling any index redesign.
- **90 days.** Refresh benchmark and cohort comparisons, review institutional references and student feedback, and expand topics only when opportunity coverage and user demand support the page. Revisit German, French and Spanish in that order only with Search Console evidence and reviewers for each language.

Keep English at current URLs. Use language-prefixed paths such as /tr/ for editorial translations with self-canonical URLs, correct HTML lang, reciprocal hreflang and an English x-default for genuinely equivalent pages. Translate explanatory text and interface copy through shared templates. Preserve original opportunity titles, eligibility and published language. Maintain reviewed translation ownership, last-reviewed date, a list of equivalent routes and an untranslated fallback; hide stale translations without silently substituting another language. Do not create machine-translated inventory pages at scale. See [Google localized version guidance](https://developers.google.com/search/docs/specialty/international/localized-versions).
