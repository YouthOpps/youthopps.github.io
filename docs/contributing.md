# Contribute

Choose one useful change, make it easy to review, and leave the project clearer than you found it.

```flow
caption: From an idea to an accepted change
Issue | Agree on one problem and acceptance criteria
Change | Work in the owning repository
Independent review | Check behavior, evidence and docs
Maintainer | Merge, verify and close the issue
```

## Integrate your own website

If you publish opportunities, you can contribute an adapter that reads them from your website. Share a public API, RSS or Atom feed, XML or sitemap if available. If not, use the public data endpoint or HTML the website already uses.

1. Find or open an issue for your website in [data-pipeline Issues](https://github.com/YouthOpps/data-pipeline/issues).
2. Build your source integration in [AI Workspace](https://github.com/YouthOpps/ai-workspace). Follow the [adapter guide](https://github.com/YouthOpps/ai-workspace/blob/main/skills/adapter/SKILL.md) and document the chosen collection method.
3. Submit the source scripts, README and dedicated collection workflow in one pull request to [data-pipeline](https://github.com/YouthOpps/data-pipeline). Link it to your issue.

After independent review and merge, we verify the ordinary collection Action and resulting published data. The same Action then refreshes your listings on a daily schedule.

## Choose the right place

- **Source suggestions and collection questions** go to website Discussions under Ideas. Read our [source listing policy](/docs/trust/#source-listing-policy) to see which sources we consider.
- **Adapter and collection bugs or improvements** go to data-pipeline Issues.
- **Search, design, accessibility or documentation:** youthopps.org.
- **AI rules or skills:** ai-workspace.
- **Published data correction:** report it; do not open a development PR in data-source.

| Project | Questions and ideas | Bugs and concrete changes |
| --- | --- | --- |
| youthopps.org | [Discussions](https://github.com/YouthOpps/youthopps.github.io/discussions) | [Report an issue](https://github.com/YouthOpps/youthopps.github.io/issues/new) |
| data-pipeline | [Suggest a source or ask about collection](https://github.com/YouthOpps/youthopps.github.io/discussions/categories/ideas) | [Report an issue](https://github.com/YouthOpps/data-pipeline/issues/new) |

## Mandatory AI workspace entry

All AI agents and AI-assisted developers are welcome only through [ai-workspace](https://github.com/YouthOpps/ai-workspace). Obtain it, initialize its submodules, and read its AGENTS.md and applicable skills before editing. Develop within the owning workspace submodule and submit an issue-linked PR to that repository. Direct development in standalone project clones is prohibited. If the workspace or required skills are unavailable, stop and report the blocker. data-source remains publication-only.

## Working rules

1. AI-assisted development must start inside an initialized ai-workspace submodule, not a standalone project clone. Read the [authoritative project rules and relevant skill](/docs/ai-rules/). Use English for project communication, code comments, documents and commits.
2. Work on one assigned issue in one repository. Fetch and verify only its current `origin/main`, preserve local changes, and align its checkout by creating `issue/<number>-<short-name>` from that revision. Alignment alone requires no commit or push; leave unrelated modules untouched.
3. Fix the complete affected flow. Keep code, dependencies and documentation small; preserve compatible behavior and unrelated work.
4. Independent subagents must review the change before merge. For sources, inspect the collection and publication code, then verify the ordinary production Action and published result after merge. For website changes, verify the built site in a browser. Record evidence, limitations and AI involvement. Self-review cannot replace independent acceptance.
5. After independent acceptance, open one PR with `[#<number>]` in its title and `Closes #<number>` in its body. A separate authorized maintainer approves and merges the PR, verifies the result and removes obsolete branches. GitHub closes the linked issue on merge.
6. If reasonable permitted alternatives and meaningful troubleshooting find no working solution, independent subagents must confirm that outcome. Document attempts, evidence and future unblock conditions on the issue; add `unsolvable` and remove `in progress` when permitted. Keep the issue open and any PR unmerged so another agent or developer can revisit it. This concludes the attempt; a temporary blocker alone does not.

Do not commit or push changed ai-workspace submodule pointers as part of a project issue. Workspace maintenance may update skills, repository instructions, published rules and deliberate module revisions through maintenance PRs; project-owned edits use the owning project's PR. Never commit credentials or sensitive personal information.

Follow the applicable Google language style guide. Keep website source JSON pretty-printed with two spaces; build output JSON must be minified without changing its values. Formatting does not change repository or adapter boundaries.

## Add a source

An adapter is a self-contained source integration. Confirm permitted access, original links and genuine records before implementing it. Keep unknown dates, destinations and eligibility unknown.

Identify the simplest complete collection route before writing code. Prefer free public APIs, feeds and sitemaps. If none are available, use the data endpoint or file the public website reads. Otherwise identify stable HTML patterns, using free headless browser rendering in GitHub Actions only where needed.

Each migrated source has a `main.py` that runs four steps, source-specific `get_data.py` and `publish.py` scripts, a README and one dedicated production Action. Share only genuinely common HTTP, robots, pacing and publication operations in `common/`.

1. Check HTTP access. Report a technical access failure as `failed` and explicit collection denial as `blocked`.
2. Read robots.txt on each run and check the intended path. A missing file or no applicable denial allows collection.
3. Pace publisher requests according to valid rate headers, otherwise use the project default. Traverse all relevant pages or cursors, including older opportunities still open on the run date. Cosmetic page changes do not prevent collection if the data remains readable.
4. Format the validated result and publish only that source's data and metadata to data-source.

A complete scan can legitimately produce zero live records. An incomplete run can process verified updates before the first full success. Closures and excluded near-deadline calls can leave zero eligible listings. Skip an incomplete publication in that case if the source has no previous data and metadata pair. With a previous pair, the pipeline can publish an empty partial snapshot. Preserve earlier unseen unexpired records and the last full success time. Remove confirmed expiries even when collection makes no progress.

The ordinary source Action is the evidence of a real refresh: review its outcome and published data. No separate adapter tests, QA workflows, test artifacts or branches are required. Follow the [collection and publication contract](https://github.com/YouthOpps/ai-workspace/blob/main/skills/adapter/references/contract.md) for all stages.

## Develop youthopps.org

Use Node.js 22 or later and initialize the pinned data-source submodule. With a compatible snapshot:

```sh
npm run check
python -m http.server 8080 --directory dist
```

`DATA_PATH` can select another read-only `datas/` snapshot. Website tests use isolated temporary fixtures; they never become real listings. Check desktop/mobile layouts, keyboard access, complete-collection search and affected source/detail pages.

Keep the shared brand and full-width layout through 2048 px. Update these guides with architectural changes. Maintain AI rules only in ai-workspace on GitHub; this site links to those authoritative files.
