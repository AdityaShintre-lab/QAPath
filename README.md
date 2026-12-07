# QAPath

### ▶️ Live: **[qapath.sjapathway.com](https://qapath.sjapathway.com)**

**A practical open testing toolkit: test case design, API contract checks, performance budgets and accessibility audits.**

QAPath is an open-source project by [SJA Pathway](https://sjapathway.com) for the **QA / Testing** track, built in the open by the community.

## The problem it solves

Most teams know they should test more, but the starting work is slow and repetitive: turning a user story into test cases, writing a schema for an API response, checking a regex against real log lines, sweeping a page for accessibility problems. QAPath packages that groundwork as small, readable, dependency-free tools you can use in the browser today and grow into a full toolkit (Playwright + Vitest presets, k6 benchmarks, axe-core sweeps) together.

## The tools (all live on the site, all client-side)

| Tool | What it does |
|---|---|
| **Test case generator** | Paste a user story with acceptance criteria (bullets or Given/When/Then). Get happy-path, negative, boundary, security and accessibility cases, plus a Playwright spec skeleton. |
| **API response validator** | Validate a JSON response against a JSON Schema (types, required, enums, ranges, lengths, patterns, formats, `additionalProperties`, `$ref`, `anyOf`/`oneOf`) with readable errors and JSON paths. Infer a starter schema from an example response. |
| **Regex tester** | Live highlighting, match table with named and numbered groups, presets, and friendly error messages for broken patterns. |
| **a11y snippet audit** | Thirteen rules mapped to WCAG 2.2 (alt text, labels, button and link names, heading order, `lang`, keyboard reachability and more), scored with fixes and line numbers. |

Every sample on the site is fictional.

## Run it locally

Needs Node 20 or newer. The library has no dependencies, so tests run straight from a clean clone.

```bash
git clone https://github.com/SJA-Pathway/QAPath.git
cd QAPath
npm test                 # library tests (node --test)

cd site
npm install
npm run dev              # builds and serves the site at http://localhost:8787
```

Use the library directly:

```js
import { storyToTests, validateSchema, testRegex, auditHtml } from "./qapath/index.js";

storyToTests(storyText).cases;               // [{ id, kind, title, steps, expected, priority }]
validateSchema(response, schema).errors;     // [{ path: "$.email", keyword: "format", message }]
auditHtml("<img src=a.png>").issues[0].rule; // "img-alt"
```

## Project layout

| Path | What it is |
|---|---|
| `qapath/stories.js` | User story parser and test case generator, Playwright skeleton output |
| `qapath/schema.js` | JSON Schema subset validator and schema inference |
| `qapath/regex.js` | Safe regex runner with highlight segments and presets |
| `qapath/a11y.js` | Tolerant HTML parser plus WCAG-mapped audit rules |
| `test/` | `node --test` suites for each module |
| `tasks.json` | The task board: 100 open tasks, the source of truth for what to work on |
| `issues.json` | The same tasks formatted as GitHub issues |
| `site/` | The live site (static assets on Cloudflare Workers) |

## How the site and task board work

`site/scripts/build.mjs` copies `site/public/`, the `qapath/` library and `tasks.json` into `site/dist/`. The demo imports the library from `dist/js/lib/`, so the live tools run exactly the code the tests cover. The task board renders `tasks.json`: filter by track, feature, level, status or keyword, open a task's acceptance criteria, and click **Claim on GitHub** to open a pre-filled issue. When your PR ships a task, set its `"status"` to `"done"` in the same PR.

```bash
cd site
npm run deploy   # maintainers only: deploys the "qapath" worker to qapath.sjapathway.com
```

There are no hosted CI workflows in this repo. Run `npm test` (and the site build) locally before opening a PR.

## Design

QAPath shares the SJA Pathway open-source look with [AIPath](https://aipath.sjapathway.com) and [Cairn / WebPath](https://webpath.sjapathway.com): warm paper neutrals, the SJA Pathway gold as the single accent, Fraunces headings, Instrument Sans body text and JetBrains Mono for code. The hero is a test run: a grid of test cases passing in a wave, with one failure that turns red and then gets fixed.

- Light and dark mode: follows your system setting, with a toggle in the navbar and no flash on load. Dark mode has its own palette.
- Motion: scroll reveals, card lifts, staggered results, a count-up challenge counter and skeleton loading, all respecting `prefers-reduced-motion`.
- Phone first: checked at 390px with no horizontal scroll and tap targets of at least 44px. Visible focus states throughout.

## Who can contribute

Contributing is **completely free and open to everyone**. This track is aimed at people with **2–3 years of QA / test automation experience**. If you have strong projects, **1 year works too**.

1. Pick an open task on the [task board](https://qapath.sjapathway.com/#tasks). Good first issues are a gentle start.
2. Click **Claim on GitHub** so nobody duplicates your work.
3. Fork, branch as `feat/<task-id>-short-name`, commit, and open a PR with tests.
4. Mark the task `"status": "done"` in [`tasks.json`](tasks.json) in the same PR.
5. Say hello on [Discord](https://discord.gg/N2hvaYvQDS).

Guidelines: one logical change per PR, explain *why* as well as *what*, match the existing style, add tests, and be kind in reviews.

## Monthly challenge

Make **50 meaningful commits this month** and you'll get a **certificate of appreciation**, plus a feature on SJA Pathway's LinkedIn and website. Meaningful means real work: features, fixes, tests and docs.

> This is separate from the **internship certificate and reference letter** that come with the paid [internship plans](https://sjapathway.com/#pricing).

## Community

| | |
|---|---|
| Discord (100+ members) | [discord.gg/N2hvaYvQDS](https://discord.gg/N2hvaYvQDS) |
| WhatsApp channel (1,000+ followers) | [SJA Pathway on WhatsApp](https://whatsapp.com/channel/0029Vb6wksoL7UVaeAyIRA1N) |
| GitHub | [github.com/SJA-Pathway/QAPath](https://github.com/SJA-Pathway/QAPath) |
| Website | [sjapathway.com](https://sjapathway.com) |
| Contact | info@sjapathway.com |

## Deployment

The live site at [qapath.sjapathway.com](https://qapath.sjapathway.com) is served by one shared Cloudflare Worker that hosts every SJA Pathway Path site. Its source is in [`SJA-Pathway/AIPath` → `hub/`](https://github.com/SJA-Pathway/AIPath/tree/main/hub). `npm run deploy` in `site/` builds `site/dist` locally; maintainers then deploy from the hub (`cd hub && node build.mjs && npx wrangler deploy`), which picks up this repo's `site/` build.

## Licence

MIT. See [LICENSE](LICENSE).
