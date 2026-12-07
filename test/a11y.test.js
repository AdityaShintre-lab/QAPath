import { test } from "node:test";
import assert from "node:assert/strict";
import { auditHtml, parseHtml, textOf } from "../qapath/index.js";

const rules = (html) => auditHtml(html).issues.map((i) => i.rule);

test("parser tolerates unclosed tags and keeps text", () => {
  const root = parseHtml("<ul><li>One<li>Two</ul><p>Hi <b>there</p>");
  assert.match(textOf(root), /One Two Hi there/);
});

test("flags images without alt but allows empty alt", () => {
  assert.deepEqual(rules('<img src="a.png">'), ["img-alt"]);
  assert.deepEqual(rules('<img src="a.png" alt="">'), []);
});

test("labels via wrapping, for/id and aria-label all count", () => {
  assert.deepEqual(rules('<label>Email <input name="e"></label>'), []);
  assert.deepEqual(rules('<label for="x">Email</label><input id="x">'), []);
  assert.deepEqual(rules('<input aria-label="Search">'), []);
  assert.deepEqual(rules('<input name="email" placeholder="Email">'), ["input-label"]);
});

test("icon buttons need a name", () => {
  assert.deepEqual(rules('<button><svg aria-hidden="true"></svg></button>'), ["button-name"]);
  assert.deepEqual(rules('<button aria-label="Close"><svg></svg></button>'), []);
});

test("heading jumps, vague links and missing lang", () => {
  const r = rules('<html><h1>A</h1><h3>B</h3><a href="/x">click here</a></html>');
  assert.ok(r.includes("heading-order"));
  assert.ok(r.includes("link-purpose"));
  assert.ok(r.includes("html-lang"));
});

test("score drops with severity and reports line numbers", () => {
  const r = auditHtml('<p>ok</p>\n<img src="x">');
  assert.equal(r.score, 90);
  assert.equal(r.issues[0].line, 2);
});

test("iframes need a non-empty title", () => {
  assert.deepEqual(rules('<iframe src="map.html"></iframe>'), ["frame-title"]);
  assert.deepEqual(rules('<iframe title=""></iframe>'), ["frame-title"]);
  assert.deepEqual(rules('<iframe title="   "></iframe>'), ["frame-title"]);
  assert.deepEqual(rules('<iframe title="Location map"></iframe>'), []);
});
