# How it works

Three projects move information from publishers to a static website. A separate AI workspace guides development.

```flow
caption: From a publisher to a reader
Publisher | Original opportunity information
data-pipeline | Collect and validate one source
data-source | Store that source's JSON snapshot
youthopps.org | Build pages and search indexes
Cloudflare Pages | Serve the website to readers
```

## What lives where

| Repository | Responsibility | Main files |
| --- | --- | --- |
| [data-pipeline](https://github.com/YouthOpps/data-pipeline) | Retrieve, validate and publish each source | `adapters/<source>/adapter.py`, `test_adapter.py`, one Action per adapter |
| [data-source](https://github.com/YouthOpps/data-source) | Store published data; no collection code or Actions | `datas/<source>/data.json` and `metadata.json` |
| [youthopps.org](https://github.com/YouthOpps/youthopps.github.io) | Present data, source information and these guides | `scripts/`, `assets/`, `docs/`, `site.config.json` |
| [ai-workspace](https://github.com/YouthOpps/ai-workspace) | Coordinate development; not a fourth runtime service | `AGENTS.md`, `docs/WORKFLOW.md`, `skills/`, repository submodules |

## One source, two files

`data.json` holds the last successfully validated records. `metadata.json` identifies the source and reports status, explanation, attempt/success times, errors and available publisher information.

| Collection outcome | Published result |
| --- | --- |
| Success | Replace that source's records and record `success` with a new success time |
| Failure after a success | Keep last-good records and success time; record `fail` and a sanitized explanation |
| First attempt fails | Do not create an empty published source |

Only authorized pipeline publication writes data-source; exceptional manual recovery belongs to administrators. Website development never edits published data.

If publication or durable error reporting fails, the run fails explicitly; it must not claim a successful update. Previously published data remains available.

## Automation

Each source Action runs only its own adapter with `--publish`. All source workflows have one daily schedule at different fixed UTC times selected randomly within a staggered timetable. Main-merge and manual triggers remain available; disabled access holds remain disabled. Live adapter tests do not publish and are not run by Actions.

```flow
caption: Refreshing youthopps.org is separate from source collection
Daily at 03:26 UTC | youthopps.org checks data-source main
Changed revision | Commit the new data submodule pointer
Cloudflare Git build | Validate data and generate dist/
Readers | Receive the successful deployment
```

If the data revision is unchanged, no refresh commit is made. Scheduled jobs can run late. The site checks once per day; data published after that check waits for the next sync unless a maintainer triggers an additional refresh. Fixed staggered cron times reduce simultaneous scheduled starts, while the source publication queue serializes delayed source jobs. The cron assignments stay fixed rather than being randomized again each day. A commit or passing local build is not proof of a live deployment. The workspace's own daily pin refresh is development housekeeping, not website publication.

## What youthopps.org builds

Every build reads one selected `datas/` snapshot, validates it, and creates static pages and collection search indexes in `dist/`. Missing or malformed required input fails. No upstream aggregate catalog or application server is needed.

Search and combined filters cover the whole selected collection before pagination. Publisher country, destination and applicant eligibility are separate. Public source names use the pipeline-provided `display_name`, containing only the concise institution name. Older metadata retains the official website domain without www as its fallback, or a provided name when no website is available. External website links retain their domain labels; full attribution remains separate. Opportunity source cells stack institution and website on separate lines. The institution links to the internal publisher detail page; the website links to the original official site; publisher country remains available through the country filters. A leading website name is omitted from the institution label to avoid duplication. Missing institution or website information is explicitly identified. Full disclosures remain on detail pages. Unexpired dated records sort by nearest deadline first, followed by unknown deadlines, then expired records in deadline order. Equal deadlines use record IDs for stable ties. Build output and browser search use the same ordering before pagination; the homepage preview also refreshes from the full collection. Expiry and ordering refresh on load, every 30 seconds and when returning to the tab. Expired records remain visible and are grey in generated HTML, including without JavaScript; browser refreshes keep that styling current. Timestamp deadlines display the full UTC date and closing time, including nonzero milliseconds, after converting the supplied offset; this is the same instant used for expiry. Date-only deadlines preserve the original calendar-date label and explicitly say that the closing time is not provided. When no timezone-bearing closing instant is supplied, expiry conservatively waits through the end of that date in UTC-12 (Anywhere on Earth); this is an uncertainty bound, not a claim about the publisher timezone or whether applications remain open. Explicit timezone-bearing timestamps retain their exact closing instant. A displayed academic year or project period is not an application deadline. Static browsing works without JavaScript; search and live expiry need it.

Expiry labels contain text only for deadlines that have passed. Generated details, listings and search-result HTML use the build clock, so text readers do not mistake hidden labels for expired opportunities. Browser refreshes update both label text and visibility from the current clock, including when returning to a tab. Unknown deadlines keep an empty label. Ordinary detail links say “View original opportunity” rather than inviting an application: neither a future nor a missing deadline establishes that applications are open. Programme and institutional information retain their specific original-source actions. Catalogue counts include retained expired records and do not claim a count of open applications.

Source cards keep publisher identity and attribution above a separated collection summary. The action row places the internal opportunity link on the left and the official website on the right, sharing a baseline and wrapping when space is limited. Collection history remains available in a keyboard-accessible disclosure. These cards use the shared site palette, typography and borders.

The publisher page links to records with an explicit `kind` of `unknown`
under “Indexed source pages”. These links work without JavaScript and keep the
detail pages reachable from the source directory. The records stay in the
sitemap and outside opportunity results, search counts and RSS feeds. Records
without a `kind` field keep their existing listing behavior.

## RSS subscriptions

Every normal build also generates RSS 2.0 files at `/feeds/all.xml`,
`/feeds/countries/<COUNTRY>/all.xml`, `/feeds/sources/<SOURCE>.xml` and
`/feeds/countries/<COUNTRY>/sources/<SOURCE>.xml`. Country is the publisher's
ISO country code, matching the Publisher country filter; it is separate from
opportunity destinations and applicant eligibility. `unknown` includes records
without a publisher country. Known combinations with no matches have valid empty
feeds. Arbitrary nonexistent file paths receive the existing static 404 page.

The main opportunity listing, publisher-country listings and individual source
listings expose a small RSS link near their filters. Country/source selections
update that link. Other active filters hide the link with an explanation, so a
subscription never silently promises search, category or eligibility filtering.

Feeds include the same classified opportunity records as discovery, including
expired records retained by the index. Each item has its stable canonical
opportunity URL as GUID, publisher attribution, publisher-country category and a
short plain-text summary. A supplied publication/update timestamp becomes
`pubDate`; a date-only value keeps its calendar date in `dc:date` without
inventing a time or timezone. Invalid calendar dates and timestamps without an
explicit timezone are skipped, falling back to a valid publication date when
available. Ordering and emitted dates use the same accepted value.
Missing dates stay absent rather than being
replaced by a collection or build time. Items with unknown dates have stable ID order after dated items.
Rebuilding replaces the files rather than appending duplicates, and the existing
data-sync/build automation refreshes them without a backend. Feed files are
served directly and work on static Pages hosting.

## Crawler transparency

The build generates `/bot/` in the shared page shell, includes it in the page
sitemap and links to it discreetly from the footer. It identifies
`YouthOppsBot/1.0 (+https://youthopps.org/bot/)` and explains collection and
publisher contact policies. Publish and verify this page before deploying that
identity in source adapters. The existing contact address and human-reviewed
source-removal policy remain authoritative.

## Search discovery and monitoring

The site builds static European study, internship and scholarship guides.
Destination drives the regional selection. The dated listings reflect the
deployment snapshot and link to original publishers for eligibility and current
applications. Each guide has a canonical URL and is linked from the catalogue,
sitemap and llms.txt.

The website check workflow validates static discovery alongside the build.
The weekly production check samples endpoint status, media types, sitemap
structure and canonical discovery pages. See the
[search discovery baseline and operating procedure](https://github.com/YouthOpps/youthopps.github.io/blob/main/docs/operations/search-discovery.md)
for commands, verification limits and the repeatable search and AI benchmark.

## Delivery

Cloudflare Pages uses Node.js 22, `npm run build`, output `dist`, and the website's `main` branch. `npm run check` runs tests, build and output verification; the website check Action runs it on PRs and main.

The selected data-source revision must contain `datas/`. The local migrated data can be checked with `DATA_PATH`, but it must be published and pinned before production rollout. Live Cloudflare deployment has not been verified here.

## Text languages

Opportunity titles and listing links retain the source record’s `language`. An optional `summary_language` language tag controls the detail description independently, so an English factual summary can accompany an original Croatian title. Older records fall back to `language`, then `und`; intentionally localized summaries retain their declared language. Present summary tags must be nonempty language tags such as `en`, `bg` or `en-GB`.

### Previewing a LinkedIn index update

The read-only preview consumes a deployed global search collection, a cumulative baseline
of previously indexed source/record pairs, and a JSON object mapping source IDs to their
public names. The first run uses an explicit seed and produces no announcement.

```sh
node scripts/linkedin-preview.mjs collection.json --seed source-names.json > initial.json
jq '.baseline' initial.json > baseline.json
node scripts/linkedin-preview.mjs collection.json baseline.json source-names.json en
```

Use `tr` for Turkish. The output contains a proposed cumulative baseline. A preview
neither saves a publication cursor nor sends a message. Production delivery still
requires verified deployment identity, serialized daily execution, a durable checkpoint,
ambiguous-post reconciliation and an authorized LinkedIn destination. Only a confirmed
successful publication may consume the proposed changes. Keep the seed from the first
verified deployment to avoid reannouncing previously indexed records.
