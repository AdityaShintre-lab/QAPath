import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSchema, inferSchema } from "../qapath/index.js";

const schema = {
  type: "object",
  required: ["id", "email", "orders"],
  additionalProperties: false,
  properties: {
    id: { type: "integer", minimum: 1 },
    email: { type: "string", format: "email" },
    plan: { enum: ["free", "pro"] },
    orders: { type: "array", items: { type: "object", required: ["total"], properties: { total: { type: "number", minimum: 0 } } } },
  },
};

test("valid data passes", () => {
  assert.deepEqual(validateSchema({ id: 1, email: "a@b.io", plan: "pro", orders: [{ total: 9.5 }] }, schema), { valid: true, errors: [] });
});

test("reports errors with paths", () => {
  const r = validateSchema({ id: 0, email: "nope", plan: "gold", orders: [{ total: -1 }, {}], extra: 1 }, schema);
  const byPath = Object.fromEntries(r.errors.map((e) => [e.path + ":" + e.keyword, e.message]));
  assert.ok(byPath["$.id:minimum"]);
  assert.ok(byPath["$.email:format"]);
  assert.ok(byPath["$.plan:enum"]);
  assert.ok(byPath["$.orders[0].total:minimum"]);
  assert.ok(byPath["$.orders[1]:required"]);
  assert.ok(byPath["$.extra:additionalProperties"]);
});

test("type mismatch stops deeper checks", () => {
  const r = validateSchema({ id: "7", email: "a@b.io", orders: [] }, schema);
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].message, "Expected integer, got string");
});

test("supports $ref, oneOf and patterns", () => {
  const s = { $defs: { sku: { type: "string", pattern: "^SKU-\\d{4}$" } }, type: "array", items: { $ref: "#/$defs/sku" } };
  assert.equal(validateSchema(["SKU-0001"], s).valid, true);
  assert.equal(validateSchema(["SKU-1"], s).errors[0].keyword, "pattern");
  const one = { oneOf: [{ type: "string" }, { type: "integer" }] };
  assert.equal(validateSchema(3, one).valid, true);
  assert.equal(validateSchema(true, one).valid, false);
});

test("infers a starter schema", () => {
  const s = inferSchema({ id: 3, createdAt: "2026-01-02T10:00:00Z", tags: ["a"] });
  assert.deepEqual(s.required, ["id", "createdAt", "tags"]);
  assert.equal(s.properties.createdAt.format, "date-time");
  assert.equal(s.properties.tags.items.type, "string");
});
