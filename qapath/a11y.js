// Accessibility snippet audit: a small tolerant HTML parser plus rules
// modelled on WCAG 2.2 success criteria. It runs the same in Node and the
// browser (no DOMParser), so the rules are unit-testable.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title"]);

/**
 * @typedef {{ tag: string, attrs: Record<string,string>, children: Node[], parent: Node|null, line: number, text?: string }} Node
 */

/** Parse HTML into a light tree. Unclosed tags are closed at their parent's end. */
export function parseHtml(html) {
  const src = String(html || "");
  const root = { tag: "#root", attrs: {}, children: [], parent: null, line: 1 };
  let cur = root, i = 0, line = 1;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/gi;
  let m;
  const pushText = (t) => { if (t) cur.children.push({ tag: "#text", attrs: {}, children: [], parent: cur, line, text: t }); };
  while ((m = re.exec(src))) {
    const before = src.slice(i, m.index);
    pushText(before); line += (before.match(/\n/g) || []).length;
    i = re.lastIndex;
    const raw = m[0];
    if (raw.startsWith("<!")) { line += (raw.match(/\n/g) || []).length; continue; }
    const tag = m[1].toLowerCase();
    if (raw.startsWith("</")) {
      let n = cur;
      while (n && n.tag !== tag) n = n.parent;
      if (n && n.parent) cur = n.parent;
      continue;
    }
    const attrs = {};
    (m[2] || "").replace(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g, (_, k, a, b, c) => { attrs[k.toLowerCase()] = a ?? b ?? c ?? ""; return ""; });
    const node = { tag, attrs, children: [], parent: cur, line };
    cur.children.push(node);
    line += (raw.match(/\n/g) || []).length;
    if (RAW.has(tag)) {
      const end = src.toLowerCase().indexOf(`</${tag}`, i);
      const inner = src.slice(i, end < 0 ? src.length : end);
      if (inner) node.children.push({ tag: "#text", attrs: {}, children: [], parent: node, line, text: inner });
      line += (inner.match(/\n/g) || []).length;
      i = end < 0 ? src.length : src.indexOf(">", end) + 1;
      re.lastIndex = i;
      continue;
    }
    if (!VOID.has(tag) && !m[3]) cur = node;
  }
  pushText(src.slice(i));
  return root;
}

/** Depth-first list of element nodes. */
export function elements(node, out = []) {
  for (const c of node.children) if (c.tag !== "#text") { out.push(c); elements(c, out); }
  return out;
}

/** Visible text of a node, including alt text of images inside it. */
export function textOf(node) {
  if (node.tag === "#text") return node.text.replace(/&nbsp;/g, " ");
  if (node.tag === "img") return node.attrs.alt || "";
  if (node.attrs && "aria-hidden" in node.attrs && node.attrs["aria-hidden"] !== "false") return "";
  return node.children.map(textOf).join(" ").replace(/\s+/g, " ").trim();
}

function accessibleName(el, all) {
  if (el.attrs["aria-label"]?.trim()) return el.attrs["aria-label"].trim();
  if (el.attrs["aria-labelledby"]) {
    const ids = el.attrs["aria-labelledby"].split(/\s+/);
    const t = all.filter((n) => ids.includes(n.attrs.id)).map(textOf).join(" ").trim();
    if (t) return t;
  }
  if (["input", "select", "textarea"].includes(el.tag)) {
    if (el.attrs.id && all.some((n) => n.tag === "label" && n.attrs.for === el.attrs.id && textOf(n))) return "label";
    for (let p = el.parent; p; p = p.parent) if (p.tag === "label" && textOf(p)) return "label";
    if (el.attrs.title?.trim()) return el.attrs.title.trim();
    if (["submit", "button", "reset"].includes(el.attrs.type) && el.attrs.value) return el.attrs.value;
    return "";
  }
  return textOf(el) || el.attrs.title || "";
}

const VAGUE = /^(click here|here|read more|more|learn more|link|this|go|details)$/i;
const snippet = (el) => `<${el.tag}${Object.entries(el.attrs).map(([k, v]) => ` ${k}="${v}"`).join("").slice(0, 70)}>`;

/** Rules: each returns issues for the parsed tree. */
export const RULES = [
  { id: "img-alt", wcag: "1.1.1", severity: "serious", check: (all) => all.filter((e) => e.tag === "img" && !("alt" in e.attrs) && e.attrs.role !== "presentation").map((e) => [e, "Image has no alt attribute", 'Add alt="…" describing the image, or alt="" if it is decorative']) },
  { id: "input-label", wcag: "1.3.1", severity: "serious", check: (all) => all.filter((e) => ["input", "select", "textarea"].includes(e.tag) && !["hidden", "submit", "button", "reset", "image"].includes(e.attrs.type) && !accessibleName(e, all)).map((e) => [e, `Form field${e.attrs.name ? ` "${e.attrs.name}"` : ""} has no label`, "Wrap it in a <label>, or link one with for/id. A placeholder is not a label"]) },
  { id: "button-name", wcag: "4.1.2", severity: "critical", check: (all) => all.filter((e) => (e.tag === "button" || e.attrs.role === "button") && !accessibleName(e, all)).map((e) => [e, "Button has no accessible name", "Add visible text, or aria-label for icon-only buttons"]) },
  { id: "link-name", wcag: "2.4.4", severity: "serious", check: (all) => all.filter((e) => e.tag === "a" && "href" in e.attrs && !accessibleName(e, all)).map((e) => [e, "Link has no text", "Give the link text, or an aria-label if it only holds an icon"]) },
  { id: "link-purpose", wcag: "2.4.4", severity: "moderate", check: (all) => all.filter((e) => e.tag === "a" && VAGUE.test(accessibleName(e, all))).map((e) => [e, `Link text "${accessibleName(e, all)}" does not say where it goes`, "Use text that makes sense out of context, such as “Read the pricing guide”"]) },
  { id: "heading-order", wcag: "1.3.1", severity: "moderate", check: (all) => { const out = []; let prev = 0; for (const e of all) { const m = /^h([1-6])$/.exec(e.tag); if (!m) continue; const lvl = +m[1]; if (prev && lvl > prev + 1) out.push([e, `Heading jumps from h${prev} to h${lvl}`, `Use h${prev + 1} here, or restyle with CSS instead of skipping levels`]); prev = lvl; } return out; } },
  { id: "empty-heading", wcag: "2.4.6", severity: "moderate", check: (all) => all.filter((e) => /^h[1-6]$/.test(e.tag) && !textOf(e)).map((e) => [e, "Heading is empty", "Remove it or give it text"]) },
  { id: "html-lang", wcag: "3.1.1", severity: "serious", check: (all) => all.filter((e) => e.tag === "html" && !e.attrs.lang?.trim()).map((e) => [e, "The <html> element has no lang attribute", 'Add lang="en" (or the page language) so screen readers pronounce it correctly']) },
  { id: "positive-tabindex", wcag: "2.4.3", severity: "moderate", check: (all) => all.filter((e) => +e.attrs.tabindex > 0).map((e) => [e, `tabindex="${e.attrs.tabindex}" changes the natural focus order`, 'Use tabindex="0" or reorder the DOM']) },
  { id: "click-div", wcag: "2.1.1", severity: "serious", check: (all) => all.filter((e) => ["div", "span"].includes(e.tag) && "onclick" in e.attrs && !e.attrs.role && !("tabindex" in e.attrs)).map((e) => [e, `<${e.tag}> has a click handler but cannot be reached by keyboard`, "Use a <button>, or add role, tabindex and key handlers"]) },
  { id: "duplicate-id", wcag: "4.1.1", severity: "minor", check: (all) => { const seen = new Map(); const out = []; for (const e of all) { const id = e.attrs.id; if (!id) continue; if (seen.has(id)) out.push([e, `id "${id}" is used more than once`, "Make each id unique so labels and ARIA references resolve"]); seen.set(id, true); } return out; } },
  { id: "frame-title", wcag: "4.1.2", severity: "serious", check: (all) => all.filter((e) => e.tag === "iframe" && !e.attrs.title?.trim()).map((e) => [e, "Iframe has no title", "Add a title describing the iframe content"]) },
  { id: "autoplay-media", wcag: "1.4.2", severity: "moderate", check: (all) => all.filter((e) => ["video", "audio"].includes(e.tag) && "autoplay" in e.attrs && !("muted" in e.attrs)).map((e) => [e, "Media autoplays with sound", "Add muted, or let the user start playback"]) },
];

const WEIGHT = { critical: 15, serious: 10, moderate: 5, minor: 2 };

/**
 * Audit an HTML snippet.
 * @param {string} html
 * @returns {{ score: number, issues: {rule:string, wcag:string, severity:string, message:string, fix:string, line:number, snippet:string}[], passed: string[], counts: Record<string,number> }}
 */
export function auditHtml(html) {
  const all = elements(parseHtml(html));
  const issues = [], passed = [];
  for (const r of RULES) {
    const found = r.check(all);
    if (!found.length) { passed.push(r.id); continue; }
    for (const [el, message, fix] of found) issues.push({ rule: r.id, wcag: r.wcag, severity: r.severity, message, fix, line: el.line, snippet: snippet(el) });
  }
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  issues.forEach((x) => counts[x.severity]++);
  const score = Math.max(0, 100 - issues.reduce((s, x) => s + WEIGHT[x.severity], 0));
  return { score, issues, passed, counts };
}
