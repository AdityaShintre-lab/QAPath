// Test case generator: turns a user story with acceptance criteria into
// structured test cases (happy path, negative, boundary, accessibility)
// plus a Playwright spec skeleton. Rule-based and deterministic, so the
// output is easy to review and to extend.

/**
 * @typedef {Object} TestCase
 * @property {string} id         Stable id, e.g. "TC-01".
 * @property {"happy"|"negative"|"boundary"|"a11y"|"security"} kind
 * @property {string} title
 * @property {string[]} steps
 * @property {string} expected
 * @property {"high"|"medium"|"low"} priority
 */

const STORY_RE = /as an?\s+(.+?),?\s+i (?:want|need|would like)(?: to)?\s+(.+?)(?:,?\s+so that\s+(.+?))?[.\n]/i;

/** Input kinds we know how to attack, keyed by the words that reveal them. */
const INPUTS = [
  { kind: "email", words: /\be-?mail\b/i, bad: ["an address without an @ sign", "an address with spaces", "an empty value"] },
  { kind: "password", words: /\bpassword\b/i, bad: ["a password that is too short", "a password with only letters", "an empty value"] },
  { kind: "amount", words: /\b(amount|price|total|payment|quantity|qty)\b/i, bad: ["a negative number", "zero", "letters instead of digits"] },
  { kind: "date", words: /\b(date|deadline|due|schedule|booking)\b/i, bad: ["a date in the past", "an impossible date such as 31 February", "an empty value"] },
  { kind: "file", words: /\b(upload|attachment|file|image|avatar)\b/i, bad: ["a file over the size limit", "an unsupported file type", "an empty file"] },
  { kind: "search", words: /\b(search|filter|query)\b/i, bad: ["a query with no results", "a query made only of spaces", "a query with special characters like <script>"] },
  { kind: "name", words: /\b(name|title|username)\b/i, bad: ["an empty value", "a value over the maximum length", "a value with emoji and accents"] },
];

const NUM_RULES = [
  { re: /at least (\d+)/i, edge: (n) => [[n - 1, false], [n, true]] },
  { re: /(?:up to|at most|no more than|maximum of|max(?:imum)?) (\d+)/i, edge: (n) => [[n, true], [n + 1, false]] },
  { re: /(?:between|from) (\d+) (?:and|to) (\d+)/i, edge: (a, b) => [[a - 1, false], [a, true], [b, true], [b + 1, false]] },
  { re: /(?:within|under|less than) (\d+)\s*(ms|milliseconds|seconds|s)\b/i, perf: true },
];

const clean = (s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Split story text into the story line and its acceptance criteria.
 * Accepts bullets, numbered lists and Given/When/Then blocks.
 * @param {string} text
 */
export function parseStory(text) {
  const src = String(text || "");
  const m = STORY_RE.exec(src + "\n");
  const story = m ? { role: m[1].trim(), goal: m[2].trim(), benefit: (m[3] || "").trim() } : null;
  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const criteria = [];
  let gwt = null;
  for (const raw of lines) {
    const line = clean(raw);
    if (STORY_RE.test(raw + "\n") || /^(acceptance criteria|ac|criteria)\s*:?$/i.test(line)) continue;
    const g = /^(given|when|then|and|but)\b\s*(.*)$/i.exec(line);
    if (g) {
      const word = g[1].toLowerCase();
      if (word === "given" || !gwt) { gwt = { given: [], when: [], then: [] }; criteria.push({ text: line, gwt }); }
      const slot = word === "and" || word === "but" ? gwt.last || "given" : word;
      gwt[slot].push(g[2]); gwt.last = slot;
      criteria[criteria.length - 1].text = [...gwt.given.map((x) => "Given " + x), ...gwt.when.map((x) => "When " + x), ...gwt.then.map((x) => "Then " + x)].join(", ");
      continue;
    }
    gwt = null;
    if (/^[-*•]|\d+[.)]/.test(raw) || criteria.length || !story) criteria.push({ text: line });
  }
  return { story, criteria: criteria.map((c) => ({ text: c.text, given: c.gwt?.given || [], when: c.gwt?.when || [], then: c.gwt?.then || [] })) };
}

/**
 * Generate test cases from a user story.
 * @param {string} text
 * @returns {{ story: object|null, criteria: object[], cases: TestCase[], spec: string, warnings: string[] }}
 */
export function storyToTests(text) {
  const { story, criteria } = parseStory(text);
  const warnings = [];
  if (!story) warnings.push('No "As a …, I want …, so that …" line found. Cases are built from the criteria alone.');
  if (!criteria.length) warnings.push("No acceptance criteria found. Add bullet points or Given/When/Then lines for better cases.");
  if (story && !story.benefit) warnings.push('The story has no "so that" clause, so the value of the feature is unclear to testers.');

  const cases = [];
  const add = (kind, title, steps, expected, priority = "medium") =>
    cases.push({ id: `TC-${String(cases.length + 1).padStart(2, "0")}`, kind, title, steps, expected, priority });
  const actor = story ? story.role : "user";

  criteria.forEach((c) => {
    if (c.then.length) {
      add("happy", cap(c.then[0]), [...c.given.map((g) => "Given " + g), ...c.when.map((w) => "When " + w)], c.then.map(cap).join("; "), "high");
    } else {
      add("happy", cap(c.text), [`Sign in as a ${actor}`, `Perform the action described: ${c.text}`], `The behaviour matches: "${c.text}"`, "high");
    }
  });

  const all = text || "";
  for (const inp of INPUTS) {
    if (!inp.words.test(all)) continue;
    inp.bad.forEach((b) =>
      add("negative", `Reject ${b} for ${inp.kind}`, [`Open the form as a ${actor}`, `Enter ${b} in the ${inp.kind} field`, "Submit"], `A clear, specific error is shown next to the ${inp.kind} field and nothing is saved`, inp.kind === "password" || inp.kind === "amount" ? "high" : "medium"),
    );
  }

  for (const c of criteria) {
    for (const rule of NUM_RULES) {
      const m = rule.re.exec(c.text);
      if (!m) continue;
      if (rule.perf) {
        add("boundary", `Performance budget: ${m[0]}`, ["Run the flow 20 times on a throttled connection", "Record the p95 response time"], `p95 stays ${m[0].toLowerCase()}`, "medium");
        continue;
      }
      const nums = m.slice(1).map(Number);
      rule.edge(...nums).forEach(([n, ok]) =>
        add("boundary", `${ok ? "Accept" : "Reject"} value ${n} (${m[0]})`, [`Enter a value of ${n} where the rule says "${m[0]}"`, "Submit"], ok ? "The value is accepted" : "The value is rejected with an error that states the limit", "medium"),
      );
    }
  }

  if (/\b(log(?:ged)? ?in|sign(?:ed)? ?in|account|admin|role|permission)\b/i.test(all)) {
    add("security", "Block the action for a signed-out visitor", ["Sign out", "Open the page or call the endpoint directly"], "The visitor is redirected to sign in, or the API returns 401", "high");
    add("security", "Block the action for a user without permission", ["Sign in as a user with a lower role", "Try the action"], "The action is refused with 403 and no data leaks", "high");
  }
  if (/\b(form|field|button|page|screen|modal|dialog|click|enter)\b/i.test(all) || criteria.length) {
    add("a11y", "Complete the flow with the keyboard only", ["Tab through the flow without a mouse", "Activate controls with Enter and Space"], "Every control is reachable, focus is visible and the order is logical", "medium");
    add("a11y", "Errors are announced to screen readers", ["Trigger a validation error with a screen reader running"], "The error is read out and linked to its field with aria-describedby", "low");
  }

  return { story, criteria, cases, spec: toPlaywright(story, cases), warnings };
}

/**
 * Render test cases as a Playwright spec skeleton.
 * @param {object|null} story
 * @param {TestCase[]} cases
 */
export function toPlaywright(story, cases) {
  const name = story ? cap(story.goal).replace(/'/g, "\\'") : "Feature";
  const body = cases
    .map((c) => {
      const steps = c.steps.map((s) => `    // ${s}`).join("\n");
      return `  test('${c.id} ${c.title.replace(/'/g, "\\'")}', async ({ page }) => {\n${steps}\n    // Expect: ${c.expected}\n  });`;
    })
    .join("\n\n");
  return `import { test, expect } from '@playwright/test';\n\ntest.describe('${name}', () => {\n${body}\n});\n`;
}
