// API response validator: a dependency-free subset of JSON Schema
// (draft 2020-12 keywords) with readable errors and JSON-pointer-style paths.

/** @typedef {{ path: string, keyword: string, message: string }} SchemaError */

const FORMATS = {
  email: (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
  uri: (s) => /^[a-z][a-z0-9+.-]*:\/\/[^\s]+$/i.test(s),
  "date-time": (s) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(s) && !Number.isNaN(Date.parse(s)),
  date: (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)),
  uuid: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s),
};

/** The JSON type name of a value, distinguishing integer, array and null. */
export function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

const show = (v) => (typeof v === "string" ? JSON.stringify(v.length > 40 ? v.slice(0, 40) + "…" : v) : JSON.stringify(v));

/**
 * Validate data against a schema.
 * @param {unknown} data
 * @param {object} schema
 * @returns {{ valid: boolean, errors: SchemaError[] }}
 */
export function validateSchema(data, schema) {
  const errors = [];
  walk(data, schema, "$", errors, schema);
  return { valid: errors.length === 0, errors };
}

function resolve(schema, root) {
  if (schema && typeof schema.$ref === "string" && schema.$ref.startsWith("#/")) {
    return schema.$ref.slice(2).split("/").reduce((o, k) => (o ? o[k] : undefined), root) || {};
  }
  return schema;
}

function walk(v, schema, path, errors, root) {
  schema = resolve(schema, root);
  if (schema === true || schema == null) return;
  if (schema === false) { errors.push({ path, keyword: "false", message: "No value is allowed here" }); return; }
  const err = (keyword, message) => errors.push({ path, keyword, message });
  const t = typeOf(v);

  if (schema.type) {
    const types = [].concat(schema.type);
    const ok = types.some((ty) => ty === t || (ty === "number" && t === "integer"));
    if (!ok) { err("type", `Expected ${types.join(" or ")}, got ${t}`); return; }
  }
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(v))) err("enum", `${show(v)} is not one of ${schema.enum.map(show).join(", ")}`);
  if ("const" in schema && JSON.stringify(schema.const) !== JSON.stringify(v)) err("const", `Must equal ${show(schema.const)}`);

  if (t === "string") {
    if (schema.minLength != null && v.length < schema.minLength) err("minLength", `Too short: ${v.length} characters, minimum ${schema.minLength}`);
    if (schema.maxLength != null && v.length > schema.maxLength) err("maxLength", `Too long: ${v.length} characters, maximum ${schema.maxLength}`);
    if (schema.pattern) { try { if (!new RegExp(schema.pattern, "u").test(v)) err("pattern", `${show(v)} does not match /${schema.pattern}/`); } catch { err("pattern", `The schema pattern /${schema.pattern}/ is not a valid regex`); } }
    if (schema.format && FORMATS[schema.format] && !FORMATS[schema.format](v)) err("format", `${show(v)} is not a valid ${schema.format}`);
  }
  if (t === "number" || t === "integer") {
    if (schema.minimum != null && v < schema.minimum) err("minimum", `${v} is below the minimum of ${schema.minimum}`);
    if (schema.maximum != null && v > schema.maximum) err("maximum", `${v} is above the maximum of ${schema.maximum}`);
    if (schema.exclusiveMinimum != null && v <= schema.exclusiveMinimum) err("exclusiveMinimum", `${v} must be greater than ${schema.exclusiveMinimum}`);
    if (schema.exclusiveMaximum != null && v >= schema.exclusiveMaximum) err("exclusiveMaximum", `${v} must be less than ${schema.exclusiveMaximum}`);
    if (schema.multipleOf && Math.abs(v / schema.multipleOf - Math.round(v / schema.multipleOf)) > 1e-9) err("multipleOf", `${v} is not a multiple of ${schema.multipleOf}`);
  }
  if (t === "array") {
    if (schema.minItems != null && v.length < schema.minItems) err("minItems", `Has ${v.length} items, minimum ${schema.minItems}`);
    if (schema.maxItems != null && v.length > schema.maxItems) err("maxItems", `Has ${v.length} items, maximum ${schema.maxItems}`);
    if (schema.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) err("uniqueItems", "Items must be unique");
    if (schema.items) v.forEach((item, i) => walk(item, schema.items, `${path}[${i}]`, errors, root));
  }
  if (t === "object") {
    for (const key of schema.required || []) if (!(key in v)) err("required", `Missing required property "${key}"`);
    const props = schema.properties || {};
    for (const [k, val] of Object.entries(v)) {
      const child = /^[A-Za-z_$][\w$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
      if (k in props) walk(val, props[k], child, errors, root);
      else if (schema.additionalProperties === false) errors.push({ path: child, keyword: "additionalProperties", message: `Unexpected property "${k}"` });
      else if (typeof schema.additionalProperties === "object") walk(val, schema.additionalProperties, child, errors, root);
    }
  }
  for (const [kw, list] of [["anyOf", schema.anyOf], ["oneOf", schema.oneOf]]) {
    if (!list) continue;
    const passing = list.filter((s) => validateSchema(v, { ...resolve(s, root), $defs: root.$defs }).valid).length;
    if (kw === "anyOf" && passing === 0) err(kw, "Does not match any of the allowed shapes");
    if (kw === "oneOf" && passing !== 1) err(kw, `Must match exactly one shape, matched ${passing}`);
  }
}

/**
 * Infer a starter schema from an example response, so testers can tighten it by hand.
 * @param {unknown} v
 */
export function inferSchema(v) {
  const t = typeOf(v);
  if (t === "object") {
    const properties = {};
    for (const [k, val] of Object.entries(v)) properties[k] = inferSchema(val);
    return { type: "object", required: Object.keys(v), properties };
  }
  if (t === "array") return v.length ? { type: "array", items: inferSchema(v[0]) } : { type: "array" };
  if (t === "string") {
    const fmt = Object.keys(FORMATS).find((f) => FORMATS[f](v));
    return fmt ? { type: "string", format: fmt } : { type: "string" };
  }
  return { type: t };
}
