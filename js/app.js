// Naive keyword router + renderer for the throwaway prototype. This is intentionally
// dumb string-matching, not a real NLU pipeline -- the real router logic lives in
// backend/app/llm/orchestrator.py once that exists. This file exists only to make the
// UI states (result, disambiguation, caveat, retry-exhausted, follow-up) clickable and
// feel-able before any backend is built.

const thread = document.getElementById("thread");
const composerForm = document.getElementById("composer-form");
const composerInput = document.getElementById("composer-input");
const suggestedWrap = document.getElementById("suggested-questions");
const emptyState = document.getElementById("empty-state");

let sessionResolvedEntities = {}; // e.g. { SKY: "SA Yadav" } -- purely cosmetic here,
                                   // demonstrates the real backend's session memory

function pickFixtureKey(question) {
  const q = question.toLowerCase();
  if (/medium-fast|medium fast/.test(q)) return "fuzzy_vocab_confirm";
  if (/chinnaswamy/.test(q)) return "ambiguous_venue";
  if (/kohli/.test(q)) return "ambiguous_player";
  if (/correlation|significance/.test(q)) return "chart_override";
  if (/odi world cup|death overs economy/.test(q)) return "low_data";
  if (/best strike rate/.test(q)) return "low_semantic";
  if (/compare sky/.test(q)) return "followup_1";
  if (/sky.*(average|balls)/.test(q) || /average.*sky/.test(q)) return "followup_2";
  if (q.trim().length < 6 || /asdkjalksdj|asdf{2,}|zzzxxx/.test(q)) return "retry_exhausted";
  return "clean";
}

function confidenceColorVar(status) {
  switch (status) {
    case "pass":
    case "high":
    case "complete":
    case "clear":
      return "var(--color-confidence-high)";
    case "medium":
    case "partial":
      return "var(--color-confidence-medium)";
    case "low":
    case "unvalidated":
    case "ambiguous":
    case "fail":
      return "var(--color-confidence-low)";
    default:
      return "var(--color-confidence-neutral)";
  }
}

function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function renderUserTurn(question) {
  const node = el(`
    <div class="turn-in flex justify-end">
      <div class="max-w-2xl bg-primary text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm shadow-lg shadow-blue-900/20">
        ${escapeHtml(question)}
      </div>
    </div>
  `);
  thread.appendChild(node);
}

function renderThinking() {
  const node = el(`
    <div class="turn-in flex items-center gap-2 text-[#92a4c9] text-sm pl-1" id="thinking-indicator">
      <span class="material-symbols-outlined !text-[18px] text-primary">science</span>
      <span>Resolving entities</span>
      <span class="flex gap-0.5">
        <span class="thinking-dot" style="animation-delay:0ms">.</span>
        <span class="thinking-dot" style="animation-delay:150ms">.</span>
        <span class="thinking-dot" style="animation-delay:300ms">.</span>
      </span>
    </div>
  `);
  thread.appendChild(node);
  thread.scrollTop = thread.scrollHeight;
  return node;
}

function confidencePillsHtml(confidence) {
  const fields = [
    ["Syntactic", confidence.syntactic.status, confidence.syntactic.detail],
    ["Semantic", confidence.semantic.status, confidence.semantic.detail],
    ["Data", confidence.data.status, confidence.data.detail],
    ["Ambiguity", confidence.ambiguity.status, confidence.ambiguity.detail || ""],
  ];
  return `
    <div class="flex flex-wrap gap-2">
      ${fields.map(([label, status, detail]) => `
        <div class="group relative inline-flex items-center gap-1.5 bg-[#192233] border border-[#2a364d] rounded-full pl-2 pr-3 py-1 text-xs cursor-default">
          <span class="confidence-dot" style="background:${confidenceColorVar(status)}"></span>
          <span class="text-[#92a4c9]">${label}</span>
          <span class="font-semibold text-white">${status}</span>
          <div class="absolute bottom-full left-0 mb-2 hidden group-hover:block w-64 bg-[#0d1117] border border-[#2a364d] rounded-lg p-2 text-[11px] text-[#92a4c9] z-20 shadow-xl">
            ${escapeHtml(detail)}
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function caveatBannerHtml(caveat) {
  if (!caveat) return "";
  const isData = caveat.field === "data";
  const color = isData ? "#f5b843" : "#f2555a";
  const icon = isData ? "database" : "psychology_alt";
  return `
    <div class="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs" style="border-color:${color}55; background:${color}14; color:${color}">
      <span class="material-symbols-outlined !text-[16px] mt-0.5">${icon}</span>
      <span>${escapeHtml(caveat.message)}</span>
    </div>
  `;
}

function tableHtml(table) {
  if (!table) return "";
  return `
    <div class="overflow-x-auto rounded-lg border border-[#232f48]">
      <table class="w-full text-left border-collapse text-sm">
        <thead>
          <tr class="bg-[#192233] text-xs uppercase text-[#92a4c9] font-semibold">
            ${table.columns.map((c) => `<th class="px-4 py-2">${escapeHtml(c)}</th>`).join("")}
          </tr>
        </thead>
        <tbody class="divide-y divide-[#232f48]">
          ${table.rows.map((row) => `
            <tr class="hover:bg-[#1c263a] transition-colors">
              ${row.map((cell) => `<td class="px-4 py-2 font-mono text-[13px] text-[#e2e8f0]">${escapeHtml(String(cell))}</td>`).join("")}
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function chartOverrideNoteHtml(viz) {
  if (!viz.override_reason) return "";
  return `
    <p class="mt-3 text-[11px] text-[#5e6e87] flex items-start gap-1">
      <span class="material-symbols-outlined !text-[14px] mt-0.5">smart_toy</span>
      <span><span class="font-semibold text-[#92a4c9]">Chart chosen by model:</span> ${escapeHtml(viz.override_reason)}</span>
    </p>
  `;
}

function chartHtml(viz) {
  if (!viz) return "";

  if (viz.chart_type === "stat_tile") {
    return `
      <div class="rounded-xl border border-[#232f48] bg-[#111722] p-5">
        <p class="text-xs text-[#92a4c9] mb-1">${escapeHtml(viz.data.label)}</p>
        <p class="text-3xl font-bold font-mono text-white">${escapeHtml(String(viz.data.value))}</p>
        <p class="text-xs text-[#5e6e87] mt-1">${escapeHtml(viz.data.sublabel || "")}</p>
        ${chartOverrideNoteHtml(viz)}
      </div>
    `;
  }

  if (viz.chart_type === "scatter") {
    const pts = viz.data.points;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const xMin = Math.min(...xs) - 10, xMax = Math.max(...xs) + 10;
    const yMin = Math.min(...ys) - 10, yMax = Math.max(...ys) + 10;
    const toX = (x) => ((x - xMin) / (xMax - xMin)) * 260 + 20;
    const toY = (y) => 220 - ((y - yMin) / (yMax - yMin)) * 200;
    return `
      <div class="rounded-xl border border-[#232f48] bg-[#111722] p-5">
        <p class="text-xs text-[#92a4c9] mb-3">${escapeHtml(viz.data.x_label)} vs ${escapeHtml(viz.data.y_label)}</p>
        <svg viewBox="0 0 300 240" class="w-full h-56">
          <line x1="20" y1="220" x2="300" y2="220" stroke="#232f48" />
          <line x1="20" y1="0" x2="20" y2="220" stroke="#232f48" />
          ${pts.map((p) => `<circle cx="${toX(p[0]).toFixed(1)}" cy="${toY(p[1]).toFixed(1)}" r="5" fill="#135bec" fill-opacity="0.85" />`).join("")}
        </svg>
        ${chartOverrideNoteHtml(viz)}
      </div>
    `;
  }

  // bar / line default. Bar heights are computed as fixed pixel values (not CSS
  // percentages) -- percentage heights on a nested flex child require the entire
  // ancestor chain to have definite (non-auto) heights, which flex's default
  // content-based sizing doesn't give you; pixels sidestep that pitfall entirely.
  const labels = viz.data.labels;
  const values = viz.data.values;
  const max = Math.max(...values);
  const MAX_BAR_PX = 140;
  return `
    <div class="rounded-xl border border-[#232f48] bg-[#111722] p-5">
      <div class="h-48 w-full flex items-end justify-between gap-2">
        ${labels.map((label, i) => {
          const heightPx = Math.max(6, Math.round((values[i] / max) * MAX_BAR_PX));
          return `
            <div class="chart-bar-group flex-1 h-full flex flex-col justify-end items-center gap-2 relative">
              <div class="chart-tooltip absolute -top-7 bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap">${values[i]}</div>
              <div class="chart-bar w-full max-w-[36px] bg-primary rounded-t-sm" style="height:${heightPx}px"></div>
              <span class="text-[10px] text-[#92a4c9] truncate max-w-full">${escapeHtml(String(label))}</span>
            </div>
          `;
        }).join("")}
      </div>
      ${chartOverrideNoteHtml(viz)}
    </div>
  `;
}

function executionTraceHtml(trace) {
  if (!trace) return "";
  const rows = trace.attempts.map((a, i) => `
    <div class="flex items-start gap-2 text-[11px] py-1.5 ${i > 0 ? "border-t border-[#232f48]" : ""}">
      <span class="material-symbols-outlined !text-[14px] mt-0.5 ${a.success ? "text-green-500" : "text-red-400"}">
        ${a.success ? "check_circle" : "error"}
      </span>
      <div class="flex-1 min-w-0">
        <code class="text-[#92a4c9] break-all">${escapeHtml(a.sql || "")}</code>
        ${a.error ? `<div class="text-red-400 mt-0.5">${escapeHtml(a.error)}</div>` : ""}
        ${a.success ? `<div class="text-[#5e6e87] mt-0.5">${a.row_count} row(s)</div>` : ""}
      </div>
    </div>
  `).join("");
  return `
    <details class="rounded-lg border border-[#232f48] bg-[#0d1117] text-xs">
      <summary class="cursor-pointer px-3 py-2 text-[#92a4c9] font-medium select-none">
        Execution trace (${trace.attempts.length} attempt${trace.attempts.length > 1 ? "s" : ""}, tools: ${trace.tool_calls.join(", ")})
      </summary>
      <div class="px-3 pb-2">${rows}${trace.note ? `<div class="text-[#5e6e87] mt-1 italic">${escapeHtml(trace.note)}</div>` : ""}</div>
    </details>
  `;
}

function sqlDisclosureHtml(sql) {
  if (!sql) return "";
  return `
    <details class="rounded-lg border border-[#232f48] bg-[#0d1117] text-xs">
      <summary class="cursor-pointer px-3 py-2 text-[#92a4c9] font-medium select-none">Show SQL</summary>
      <pre class="px-3 pb-3 font-mono text-[12px] text-[#79c0ff] whitespace-pre-wrap">${escapeHtml(sql)}</pre>
    </details>
  `;
}

function renderResultTurn(fixture) {
  if (fixture.resolved_entity) {
    sessionResolvedEntities[fixture.resolved_entity.label] = fixture.resolved_entity.value;
  }
  const resolvedBanner = fixture.resolved_entity
    ? `<div class="text-[11px] text-[#5e6e87] flex items-center gap-1">
         <span class="material-symbols-outlined !text-[13px]">memory</span>
         Reused from this session: “${escapeHtml(fixture.resolved_entity.label)}” → ${escapeHtml(fixture.resolved_entity.value)}
       </div>`
    : "";

  const node = el(`
    <div class="turn-in flex justify-start">
      <div class="max-w-3xl w-full bg-[#111722] border border-[#232f48] rounded-2xl rounded-tl-sm p-5 flex flex-col gap-4 shadow-sm">
        ${resolvedBanner}
        <p class="text-sm text-white leading-relaxed">${escapeHtml(fixture.narrative)}</p>
        ${confidencePillsHtml(fixture.confidence)}
        ${caveatBannerHtml(fixture.caveat)}
        ${fixture.visualization ? chartHtml(fixture.visualization) : ""}
        ${fixture.result_table ? tableHtml(fixture.result_table) : ""}
        <div class="flex flex-col gap-2">
          ${sqlDisclosureHtml(fixture.sql)}
          ${executionTraceHtml(fixture.execution_trace)}
        </div>
      </div>
    </div>
  `);
  thread.appendChild(node);
}

function renderDisambiguationTurn(fixture) {
  const isMerge = fixture.mode === "merge_confirm";
  const node = el(`
    <div class="turn-in flex justify-start">
      <div class="max-w-2xl w-full bg-[#111722] border border-primary/40 rounded-2xl rounded-tl-sm p-5 flex flex-col gap-3 shadow-lg shadow-blue-900/10">
        <div class="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wide">
          <span class="material-symbols-outlined !text-[16px]">help</span>
          Needs clarification before I can answer
        </div>
        ${fixture.note ? `<p class="text-sm text-[#92a4c9]">${escapeHtml(fixture.note)}</p>` : `<p class="text-sm text-[#92a4c9]">I found more than one match — which did you mean?</p>`}
        <div class="flex flex-col gap-2" data-candidates></div>
        ${isMerge ? `<button class="mt-1 text-left px-3 py-2 rounded-lg border border-dashed border-primary/50 text-primary text-sm hover:bg-primary/10 transition-colors" data-merge-option>+ ${escapeHtml(fixture.merge_option_label)}</button>` : ""}
      </div>
    </div>
  `);

  const candidatesWrap = node.querySelector("[data-candidates]");
  fixture.candidates.forEach((c) => {
    const btn = el(`
      <button class="text-left px-3 py-2 rounded-lg border border-[#2a364d] bg-[#192233] hover:border-primary hover:bg-primary/10 transition-colors">
        <div class="text-sm font-medium text-white">${escapeHtml(c.label)}</div>
        <div class="text-xs text-[#92a4c9]">${escapeHtml(c.sublabel)}</div>
      </button>
    `);
    btn.addEventListener("click", () => {
      node.remove();
      renderUserTurn(`→ ${c.label}`);
      const thinking = renderThinking();
      setTimeout(() => {
        thinking.remove();
        renderResultTurn(FIXTURES[fixture.resolves_to_fixture]);
        thread.scrollTop = thread.scrollHeight;
      }, 500);
    });
    candidatesWrap.appendChild(btn);
  });

  if (isMerge) {
    node.querySelector("[data-merge-option]").addEventListener("click", () => {
      node.remove();
      renderUserTurn("→ Include both");
      const thinking = renderThinking();
      setTimeout(() => {
        thinking.remove();
        renderResultTurn(FIXTURES[fixture.resolves_to_fixture]);
        thread.scrollTop = thread.scrollHeight;
      }, 500);
    });
  }

  thread.appendChild(node);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function submitQuestion(question) {
  if (!question.trim()) return;
  emptyState?.classList.add("hidden");
  renderUserTurn(question);
  composerInput.value = "";
  const thinking = renderThinking();
  const key = pickFixtureKey(question);
  const fixture = FIXTURES[key];
  const delay = key === "retry_exhausted" ? 1400 : 750;
  setTimeout(() => {
    thinking.remove();
    if (fixture.type === "disambiguation") {
      renderDisambiguationTurn(fixture);
    } else {
      renderResultTurn(fixture);
    }
    thread.scrollTop = thread.scrollHeight;
  }, delay);
  thread.scrollTop = thread.scrollHeight;
}

composerForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitQuestion(composerInput.value);
});

SUGGESTED_QUESTIONS.forEach((q) => {
  const chip = el(`
    <button class="text-left px-3 py-2 rounded-lg border border-[#2a364d] bg-[#192233] hover:border-primary hover:bg-primary/10 transition-colors text-xs text-[#92a4c9] hover:text-white">
      ${escapeHtml(q)}
    </button>
  `);
  chip.addEventListener("click", () => submitQuestion(q));
  suggestedWrap.appendChild(chip);
});

document.getElementById("reset-btn").addEventListener("click", () => {
  thread.innerHTML = "";
  sessionResolvedEntities = {};
  emptyState?.classList.remove("hidden");
});
