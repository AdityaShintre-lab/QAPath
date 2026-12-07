import { test } from "node:test";
import assert from "node:assert/strict";
import { testRegex } from "../qapath/index.js";

test("finds all matches with named groups", () => {
  const r = testRegex("(?<y>\\d{4})-(?<m>\\d{2})", "g", "from 2026-01 to 2026-03");
  assert.equal(r.ok, true);
  assert.equal(r.matches.length, 2);
  assert.deepEqual(r.matches[1].named, { y: "2026", m: "03" });
});

test("without g only the first match is returned", () => {
  assert.equal(testRegex("a", "", "aaa").matches.length, 1);
});

test("zero-length matches do not loop forever", () => {
  const r = testRegex("x*", "g", "abc");
  assert.equal(r.ok, true);
  assert.ok(r.matches.length <= 4);
});

test("segments rebuild the original text", () => {
  const r = testRegex("o", "g", "foo boo");
  assert.equal(r.segments.map((s) => s.text).join(""), "foo boo");
  assert.equal(r.segments.filter((s) => s.hit).length, 4);
});

test("bad patterns and flags give plain-language errors", () => {
  assert.match(testRegex("(abc", "g", "").error, /never closed/);
  assert.match(testRegex("a", "gg", "").error, /not a valid set of flags/);
  assert.match(testRegex("", "g", "x").error, /Type a pattern/);
});
