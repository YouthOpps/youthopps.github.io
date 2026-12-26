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
* Two undated grants.at overviews changed identifiers in data-source
  [dc93af1e](https://github.com/YouthOpps/data-source/commit/dc93af1e4783f2c4942a7566fa976202f6c3239a)
  and [ff804d80](https://github.com/YouthOpps/data-source/commit/ff804d8069df8856fe989a4451f4f17c19fa5d68).
  They describe the same programmes and make no application claim. Each
  build rechecks the approved ID, source URL, title, type, status, absence
  of a deadline and absence of the old ID. Retire a rule if its target
  changes. Never infer a new rule from a matching title alone.

### Static paths and zone prerequisites

The generated [Functions route list](https://developers.cloudflare.com/pages/functions/routing/)
includes the prefixes `/opportunities`, `/countries`, `/sources`, `/docs`,
`/contributors` and the two old programme IDs. Ordinary details, the home
page, assets, feeds, sitemaps and build reports stay static. The two www
rules below must be in place for host consolidation on these static paths.
Do not roll out this build alone. Confirm [shared Workers and Functions
capacity](https://developers.cloudflare.com/pages/functions/pricing/).
Prefer fail open for this public index to keep static pages available if
capacity runs out. At that point some redirects will not run. HTTPS
enforcement must remain independent of Function availability.

Run `node scripts/zone-rules.mjs dist/build-report.json` locally. Keep the
output outside dist. It contains ten **disabled** Single Redirect drafts,
in priority order. Do not replace an existing ruleset. The last two handle
www directories and static paths. Exclusions leave the dynamic cases to
Pages. The first eight are optional HTTP shortcuts for GET and HEAD with
one literal page parameter, in any position, on these slash-terminated
bases only.

* `/opportunities/`
* `/opportunities/grants/`
* `/opportunities/grants/from/at/`
* `/countries/unknown/`
* `/sources/`

The shortcuts use explicit built page numbers and a fixed HTTPS origin.
Each group of page numbers lists only the collections that reach its
upper bound. A gap ends the range. Regenerate on every build and check
the 4,096-character expression limit before any change.
Preserve query is off for them because their target already contains the
remaining parameters. Both www rules preserve the original query. The
[dynamic redirect settings](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/)
and [function restrictions](https://developers.cloudflare.com/ruleset-engine/rules-language/functions/)
apply. Keep these drafts disabled until the zone editor accepts each
expression, the release matches the draft and the owner has checked
capacity, existing rules and execution order. Regenerate on every data
sync. If a target is about to disappear, withdraw its shortcut before
switching releases. If this cannot be coordinated, leave shortcuts off.

Run `node scripts/bulk-rules.mjs dist` for the separate account-level
[Bulk Redirect](https://developers.cloudflare.com/rules/url-forwarding/bulk-redirects/how-it-works/)
draft. This review file contains a list definition, its items and one
disabled rule. Keep it outside dist. The two reviewed grants.at aliases
must still appear in the same build's redirect file, with both slash
forms and a real target. Each alias has four exact sources covering both
hostnames. Scheme-free sources match HTTP and HTTPS. Only GET and HEAD
are selected. Keep query preservation on, subdomains and subpaths off.
Withdraw mappings before any alias or destination changes.

Check existing list names, conflicting entries and remaining account
capacity for one new list, one rule and up to eight entries. Never
overwrite an existing list. The [Free limits and execution order](https://developers.cloudflare.com/rules/url-forwarding/)
apply separately to ten zone rules and the shared account quota. Single
Redirects run before Bulk Redirects. Keep both alias exclusions in the
www rules and check for intervening URL rewrites. A successful Single
Redirect alone cannot establish the timing of the Bulk phase.

[Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/)
can add a hop. Redirect product ordering alone does not establish order
relative to that setting. Test first in the provider's [Rules simulator](https://developers.cloudflare.com/rules/simulator/),
then require actual GET and HEAD evidence after an authorised change.
Do not weaken HTTPS protection to meet a hop target. An earlier upgrade,
an unlisted HTTP page query or a missing Bulk rule can still take two hops.
Do not certify a universal one-hop HTTP migration in those conditions.

### Verification and rollback

Run `npm run check` and `python3 scripts/check-discovery.py --build dist`.
After an authorised rollout, check the first response without following
redirects, then check the full chain and compare the final canonical with
the clean path. Repeat with GET and HEAD and with both schemes and hosts.

```sh
curl -sSI 'http://www.youthopps.org/opportunities/grants/?page=10&country=AT'
curl -sSL -o /dev/null -w '%{num_redirects} %{http_code} %{url_effective}\n' 'https://www.youthopps.org/opportunities/?page=311'
```

Expect one 301 with the filters intact and a final 200 for a generated
page. Recheck the latest page count before probing 311. A direct HTTPS
canonical must have zero redirects. Confirm page one, page two, the last
page, one beyond it, duplicate and malformed values, missing details,
reviewed replacements, RSS content types and the custom 404. If results
diverge, disable the new Bulk rule and the eight new HTTP shortcuts.
Remove only the dedicated list after checking references. Restore the last good
Pages deployment, its matching data pin and its previous zone rules.
Remove only the new www rules after restoring the old deployment.
Keep HTTPS enforcement and DNS untouched. Recheck HTTPS for unrelated
paths, 404s, feeds, canonical pages and publisher coverage. Previously
cached permanent redirects may outlive rollback.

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
