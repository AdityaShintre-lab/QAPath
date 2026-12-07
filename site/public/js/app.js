import { storyToTests, validateSchema, inferSchema, testRegex, PRESETS, auditHtml } from "./lib/index.js";
import { initBoard, esc } from "./board.js";

const REPO = "https://github.com/SJA-Pathway/QAPath";
const $ = (s) => document.querySelector(s);

// Fictional sample data only.
const SAMPLE = {
  story: `As a returning shopper, I want to save my delivery address so that checkout is faster.

Acceptance criteria
- The postcode must be at least 5 characters
- I can store up to 3 addresses
- The address list loads within 300 ms
Given I am signed in
When I save a new address with a valid postcode
Then it appears in my address book
And it is marked as default`,
  schema: JSON.stringify({
    type: "object",
    required: ["id", "email", "plan", "seats", "createdAt"],
    additionalProperties: false,
    properties: {
      id: { type: "string", format: "uuid" },
      email: { type: "string", format: "email" },
      plan: { enum: ["free", "team", "enterprise"] },
      seats: { type: "integer", minimum: 1, maximum: 500 },
      createdAt: { type: "string", format: "date-time" },
      tags: { type: "array", items: { type: "string", minLength: 2 }, uniqueItems: true },
    },
  }, null, 2),
  response: JSON.stringify({
    id: "4f8c2a1e-9b3d-4c7a-8e21-6d5f0b9a3c12",
    email: "lina.okafor@example",
    plan: "pro",
    seats: 0,
    createdAt: "2026-11-03T09:15:00Z",
    tags: ["beta", "x", "beta"],
    internalNote: "migrated",
  }, null, 2),
  regexText: `Order 2026-11-03 for lina.okafor@example.com failed with 502.
Retry on 2026-11-04 by ravi.menon@example.org returned 200, then 429.
Ticket 7d1e4b2a-3c5f-4e8d-9a0b-1c2d3e4f5a6b is still open.`,
  html: `<html>
<body>
  <img src="team.jpg">
  <h1>Book a demo</h1>
  <h3>Your details</h3>
  <form>
    <input type="email" name="email" placeholder="Email">
    <label for="co">Company</label>
    <input id="co" name="company">
    <button><svg viewBox="0 0 24 24"></svg></button>
  </form>
  <div onclick="openChat()">Chat with us</div>
  <a href="/pricing">Click here</a>
</body>
</html>`,
};

const KIND = { happy: "Happy path", negative: "Negative", boundary: "Boundary", security: "Security", a11y: "Accessibility" };

// ---------------------------------------------------------------- Tools
const tools = {
  story() {
    const r = storyToTests($("#story").value);
    if (!$("#story").value.trim()) return `<div class="err">Paste a user story to generate test cases.</div>`;
    const counts = Object.entries(r.cases.reduce((a, c) => ((a[c.kind] = (a[c.kind] || 0) + 1), a), {}));
    return `<div class="score"><b>${r.cases.length}</b><span>test cases from ${r.criteria.length} criteria</span></div>
      <ul class="chips">${counts.map(([k, n]) => `<li class="chip ${k === "happy" ? "good" : k === "negative" ? "bad" : "warn"}">${KIND[k]} · ${n}</li>`).join("")}</ul>
      ${r.warnings.map((w) => `<p class="warn-line">${esc(w)}</p>`).join("")}
      <ol class="cases">${r.cases.map((c) => `<li><span class="cid">${c.id}</span><span class="badge kind-${c.kind}">${KIND[c.kind]}</span><span class="prio">${c.priority}</span>
        <strong>${esc(c.title)}</strong><span class="exp">Expect: ${esc(c.expected)}</span></li>`).join("")}</ol>
      <div class="code mini"><div class="code-bar"><span></span><span></span><span></span><button type="button" class="copy" data-copy="#spec">Copy spec</button></div><pre id="spec"><code>${esc(r.spec)}</code></pre></div>`;
  },
  schema() {
    let schema, data;
    try { schema = JSON.parse($("#schema").value); } catch (e) { return `<div class="err">The schema isn't valid JSON: ${esc(e.message)}</div>`; }
    try { data = JSON.parse($("#response").value); } catch (e) { return `<div class="err">The response isn't valid JSON: ${esc(e.message)}</div>`; }
    const r = validateSchema(data, schema);
    if (r.valid) return `<div class="score"><b class="pass">Pass</b><span>the response matches the contract</span></div><p class="ok-note">Every field has the right type, format and range. Save this schema as a contract test so a future change can't break it silently.</p>`;
    return `<div class="score"><b>${r.errors.length}</b><span>contract violation${r.errors.length === 1 ? "" : "s"}</span></div>
      <ul class="violations">${r.errors.map((e) => `<li><code>${esc(e.path)}</code><span class="badge">${esc(e.keyword)}</span><p>${esc(e.message)}</p></li>`).join("")}</ul>`;
  },
  regex() {
    const r = testRegex($("#pattern").value, $("#flags").value, $("#rtext").value);
    if (!r.ok) return `<div class="err">${esc(r.error)}</div>`;
    const hl = r.segments.map((s) => (s.hit ? `<mark>${esc(s.text)}</mark>` : esc(s.text))).join("");
    return `<div class="score"><b>${r.matches.length}</b><span>match${r.matches.length === 1 ? "" : "es"}${r.truncated ? " (first 500)" : ""}</span></div>
      <pre class="hl">${hl}</pre>
      ${r.matches.length ? `<div class="table-wrap"><table class="mt"><thead><tr><th>#</th><th>At</th><th>Match</th><th>Groups</th></tr></thead><tbody>${r.matches.slice(0, 50).map((m, i) => `<tr><td>${i + 1}</td><td>${m.index}</td><td><code>${esc(m.match)}</code></td><td>${Object.keys(m.named).length ? Object.entries(m.named).map(([k, v]) => `${esc(k)}=<code>${esc(v)}</code>`).join(" ") : m.groups.map((g) => `<code>${esc(g)}</code>`).join(" ") || "–"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">No matches. Check the flags, or try a preset.</p>`}`;
  },
  a11y() {
    if (!$("#html").value.trim()) return `<div class="err">Paste some HTML to audit.</div>`;
    const r = auditHtml($("#html").value);
    const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
    const issues = [...r.issues].sort((a, b) => order[a.severity] - order[b.severity]);
    return `<div class="score"><b>${r.score}</b><span>/ 100 · ${r.issues.length} issue${r.issues.length === 1 ? "" : "s"}, ${r.passed.length} rules passed</span></div>
      <ul class="chips">${Object.entries(r.counts).map(([k, n]) => `<li class="chip sev-${k}">${k} · ${n}</li>`).join("")}</ul>
      ${issues.length ? `<ul class="violations">${issues.map((x) => `<li><span class="badge sev-${x.severity}">${x.severity}</span><span class="wcag">WCAG ${x.wcag} · line ${x.line}</span><p><strong>${esc(x.message)}</strong></p><p class="fix">${esc(x.fix)}</p><code class="snip">${esc(x.snippet)}</code></li>`).join("")}</ul>` : `<p class="ok-note">No issues found by the automated rules. Automated checks catch about a third of problems, so finish with a keyboard and screen reader pass.</p>`}`;
  },
};

let current = "story";
function run(name = current) {
  const out = $(`#o-${name}`);
  out.innerHTML = tools[name]();
  out.querySelectorAll(".copy").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(out.querySelector(b.dataset.copy).innerText); b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy spec"), 1600); } catch { /* clipboard blocked */ }
  }));
}
function select(name) {
  current = name;
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tool === name)));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("on", p.id === `p-${name}`));
  run(name);
}
function fill() {
  $("#story").value = SAMPLE.story;
  $("#schema").value = SAMPLE.schema;
  $("#response").value = SAMPLE.response;
  $("#pattern").value = PRESETS[0].pattern; $("#flags").value = PRESETS[0].flags;
  $("#rtext").value = SAMPLE.regexText;
  $("#html").value = SAMPLE.html;
}

document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => select(b.dataset.tool)));
document.querySelectorAll("[data-run]").forEach((b) => b.addEventListener("click", () => run(b.dataset.run)));
document.querySelectorAll("[data-reset]").forEach((b) => b.addEventListener("click", () => { fill(); run(b.dataset.reset); }));
$("#infer").addEventListener("click", () => {
  try { $("#schema").value = JSON.stringify(inferSchema(JSON.parse($("#response").value)), null, 2); run("schema"); }
  catch (e) { $("#o-schema").innerHTML = `<div class="err">Can't infer a schema: the response isn't valid JSON (${esc(e.message)}).</div>`; }
});
["#pattern", "#flags", "#rtext"].forEach((id) => $(id).addEventListener("input", () => run("regex")));
$("#presets").innerHTML = PRESETS.map((p, i) => `<button type="button" class="btn small" data-preset="${i}">${esc(p.name)}</button>`).join("");
$("#presets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-preset]"); if (!b) return;
  const p = PRESETS[+b.dataset.preset]; $("#pattern").value = p.pattern; $("#flags").value = p.flags; run("regex");
});

fill();
// Short skeleton beat so the output animates in rather than popping.
setTimeout(() => select("story"), 350);
initBoard({ repo: REPO, site: "qapath.sjapathway.com" });
