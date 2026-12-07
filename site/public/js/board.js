// Task board: renders tasks.json as filterable cards, plus the feature
// progress cards and hero stats. Claiming a task opens a pre-filled issue.

const $ = (sel) => document.querySelector(sel);
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const TRACK_LABEL = { ai: "AI feature", web: "Web development", content: "Content & docs", design: "Design" };
const LEVEL_LABEL = { "good-first-issue": "Good first issue", intermediate: "Intermediate", advanced: "Advanced" };

/** Tiny markdown for task bodies: paragraphs, bullet lists, **bold** and `code`. */
function md(src) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
  return src
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split("\n");
      const head = lines[0].startsWith("- ") ? "" : `<p>${inline(lines.shift())}</p>`;
      const items = lines.filter((l) => l.startsWith("- ")).map((l) => `<li>${inline(l.slice(2))}</li>`).join("");
      return head + (items ? `<ul>${items}</ul>` : "");
    })
    .join("");
}
const summary = (body) => body.split(/\n{2,}/)[0].replace(/\*\*|`/g, "");

export function initBoard({ repo, site }) {
  let board = { features: [], tasks: [] };
  let track = "";
  const PAGE = 12;
  let shown = PAGE;

  const claimUrl = (t) => {
    const body = `I'd like to work on **${t.id}: ${t.title}**.\n\n${t.body}\n\n**My plan:**\n- \n\n_Claimed from https://${site}/#tasks_`;
    return `${repo}/issues/new?${new URLSearchParams({ title: `[${t.id}] ${t.title}`, body })}`;
  };
  const searchUrl = (t) => `${repo}/issues?q=${encodeURIComponent(`is:issue "[${t.id}]"`)}`;

  function renderTasks() {
    const feature = $("#f-feature").value, level = $("#f-level").value, status = $("#f-status").value;
    const q = ($("#f-q")?.value || "").trim().toLowerCase();
    const list = board.tasks.filter(
      (t) => (!track || t.track === track) && (!feature || t.feature === feature) && (!level || t.level === level) &&
        (!status || t.status === status) && (!q || `${t.id} ${t.title} ${t.body}`.toLowerCase().includes(q)),
    );
    const all = list.length;
    const more = all - shown;
    $("#task-count").textContent = `${list.length} task${list.length === 1 ? "" : "s"}`;
    $("#task-list").innerHTML = list.length
      ? list.slice(0, shown).map((t, i) => {
          const f = board.features.find((x) => x.id === t.feature);
          const action = t.status === "done"
            ? `<span class="badge done">Shipped</span>`
            : `<span class="claim"><a href="${searchUrl(t)}" rel="noopener">Taken?</a><a class="btn small" href="${claimUrl(t)}" rel="noopener">Claim on GitHub</a></span>`;
          return `<li class="task ${t.status}" style="animation-delay:${Math.min(i, 12) * 30}ms">
            <header><span class="id">${esc(t.id)}</span><span class="badge ${t.level}">${LEVEL_LABEL[t.level] ?? esc(t.level)}</span><span class="badge track">${TRACK_LABEL[t.track] ?? esc(t.track)}</span></header>
            <h3>${esc(t.title)}</h3>
            <p>${esc(summary(t.body))}</p>
            <details><summary>Acceptance criteria</summary><div class="md">${md(t.body.split(/\n{2,}/).slice(1).join("\n\n"))}</div></details>
            <footer><span>${esc(f?.name ?? t.feature)}</span>${action}</footer>
          </li>`;
        }).join("")
      : `<li class="empty-state"><svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><circle cx="21" cy="21" r="12" fill="none" stroke="currentColor" stroke-width="3"/><path d="M30 30l10 10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><p>No tasks match these filters. Try another feature or level, or clear the search.</p></li>`;
    const btn = $("#task-more");
    btn.hidden = more <= 0;
    btn.textContent = `Show ${Math.min(PAGE, more)} more · ${more} left`;
  }

  function renderFeatures() {
    $("#features-grid").innerHTML = board.features.map((f, i) => {
      const tasks = board.tasks.filter((t) => t.feature === f.id);
      const done = tasks.filter((t) => t.status === "done").length;
      return `<article class="feature reveal in" style="animation-delay:${i * 60}ms">
        <span class="feature-icon" aria-hidden="true">${f.icon || ""}</span>
        <h3>${esc(f.name)}</h3>
        <p>${esc(f.summary)}</p>
        <div class="meta"><span>${tasks.length} tasks</span><span>${tasks.filter((t) => t.level === "good-first-issue").length} good first issues</span></div>
        <div class="bar" role="img" aria-label="${done} of ${tasks.length} tasks done"><span style="width:${tasks.length ? Math.max(4, (100 * done) / tasks.length) : 0}%"></span></div>
        ${f.module ? `<a class="small" href="${repo}/blob/main/${f.module}" rel="noopener"><code>${esc(f.module)}</code></a>` : ""}
      </article>`;
    }).join("");
  }

  function renderStats() {
    const open = board.tasks.filter((t) => t.status === "open");
    const stats = [
      ["Open tasks", open.length],
      ["Good first issues", open.filter((t) => t.level === "good-first-issue").length],
      ["AI tasks", open.filter((t) => t.track === "ai").length],
      ["Features", board.features.length],
    ];
    $("#stats").innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }

  document.querySelectorAll(".track-tabs button").forEach((b) =>
    b.addEventListener("click", () => {
      track = b.dataset.track;
      document.querySelectorAll(".track-tabs button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      shown = PAGE; renderTasks();
    }),
  );
  const reset = () => { shown = PAGE; renderTasks(); };
  ["#f-feature", "#f-level", "#f-status"].forEach((id) => $(id).addEventListener("change", reset));
  $("#f-q")?.addEventListener("input", reset);
  $("#task-more").addEventListener("click", () => { shown += PAGE; renderTasks(); });

  return fetch("/data/tasks.json")
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      board = data;
      $("#f-feature").insertAdjacentHTML("beforeend", board.features.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join(""));
      renderStats(); renderFeatures(); renderTasks();
    })
    .catch(() => {
      $("#task-list").innerHTML = `<li class="empty-state"><p>The task board didn't load. Refresh the page, or read <a href="${repo}/blob/main/tasks.json">tasks.json on GitHub</a>.</p></li>`;
    });
}
