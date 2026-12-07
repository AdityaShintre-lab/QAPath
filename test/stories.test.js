import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStory, storyToTests } from "../qapath/index.js";

const STORY = `As a returning shopper, I want to save my delivery address so that checkout is faster.

Acceptance criteria
- The postcode must be at least 5 characters
- I can store up to 3 addresses
- The address list loads within 300 ms
Given I am signed in
When I save a new address
Then it appears in my address book
And it is marked as default`;

test("parses the story line", () => {
  const { story } = parseStory(STORY);
  assert.equal(story.role, "returning shopper");
  assert.match(story.goal, /save my delivery address/);
  assert.match(story.benefit, /checkout is faster/);
});

test("keeps bullets and Given/When/Then blocks as criteria", () => {
  const { criteria } = parseStory(STORY);
  assert.equal(criteria.length, 4);
  assert.deepEqual(criteria[3].then, ["it appears in my address book", "it is marked as default"]);
});

test("generates boundary cases from numeric rules", () => {
  const { cases } = storyToTests(STORY);
  const titles = cases.map((c) => c.title);
  assert.ok(titles.includes("Reject value 4 (at least 5)"));
  assert.ok(titles.includes("Accept value 5 (at least 5)"));
  assert.ok(titles.includes("Reject value 4 (up to 3)"));
  assert.ok(cases.some((c) => c.title.startsWith("Performance budget")));
});

test("adds security and a11y cases, ids are sequential", () => {
  const { cases } = storyToTests(STORY);
  assert.ok(cases.some((c) => c.kind === "security"));
  assert.ok(cases.some((c) => c.kind === "a11y"));
  cases.forEach((c, i) => assert.equal(c.id, `TC-${String(i + 1).padStart(2, "0")}`));
});

test("Playwright skeleton has one test per case", () => {
  const { cases, spec } = storyToTests(STORY);
  assert.match(spec, /import \{ test, expect \} from '@playwright\/test'/);
  assert.equal((spec.match(/\btest\('/g) || []).length, cases.length);
});

test("warns when the story is missing", () => {
  const { warnings } = storyToTests("- Users can export a CSV");
  assert.ok(warnings.some((w) => /No "As a/.test(w)));
});
