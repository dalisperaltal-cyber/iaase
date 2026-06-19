let rawData = null;

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const number = new Intl.NumberFormat("en-US");

function el(id) {
  return document.getElementById(id);
}

function fmtTokens(input, output) {
  return `${number.format(input + output)} total`;
}

function filteredSessions() {
  const model = el("modelFilter").value;
  const from = el("fromDate").value;
  const to = el("toDate").value;
  return rawData.sessions.filter((session) => {
    const modelOk = model === "all" || session.models.includes(model) || session.primaryModel === model;
    const fromOk = !from || session.date >= from;
    const toOk = !to || session.date <= to;
    return modelOk && fromOk && toOk;
  });
}

function aggregate(sessions) {
  const byDay = new Map();
  const byModel = new Map();
  const summary = { totalCost: 0, sessions: sessions.length, totalInput: 0, totalOutput: 0, models: 0 };
  for (const session of sessions) {
    summary.totalCost += session.cost;
    summary.totalInput += session.inputTokens;
    summary.totalOutput += session.outputTokens;
    const day = byDay.get(session.date) || { day: session.date, sessions: 0, inputTokens: 0, outputTokens: 0, cost: 0 };
    day.sessions += 1;
    day.inputTokens += session.inputTokens;
    day.outputTokens += session.outputTokens;
    day.cost += session.cost;
    byDay.set(session.date, day);
    const model = session.primaryModel;
    const row = byModel.get(model) || { model, sessions: 0, inputTokens: 0, outputTokens: 0, cost: 0 };
    row.sessions += 1;
    row.inputTokens += session.inputTokens;
    row.outputTokens += session.outputTokens;
    row.cost += session.cost;
    byModel.set(model, row);
  }
  summary.models = byModel.size;
  return {
    summary,
    byDay: Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day)),
    byModel: Array.from(byModel.values()).sort((a, b) => b.cost - a.cost),
  };
}

function renderMetrics(summary) {
  el("metrics").innerHTML = [
    ["Gasto estimado", money.format(summary.totalCost), "Tarifas API publicadas"],
    ["Sesiones", number.format(summary.sessions), "Claude + Codex local"],
    ["Modelos", number.format(summary.models), "Detectados en sesiones"],
    ["Tokens", number.format(summary.totalInput + summary.totalOutput), "Input + output"],
  ]
    .map(([label, value, sub]) => `<article class="metric"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></article>`)
    .join("");
}

function rowOrEmpty(rows, cols) {
  return rows || `<tr><td colspan="${cols}" class="empty">Sin datos para mostrar.</td></tr>`;
}

function renderTables(view) {
  el("dayRows").innerHTML = rowOrEmpty(
    view.byDay
      .map((row) => `<tr><td>${row.day}</td><td>${row.sessions}</td><td>${fmtTokens(row.inputTokens, row.outputTokens)}</td><td>${money.format(row.cost)}</td></tr>`)
      .join(""),
    4,
  );
  el("modelRows").innerHTML = rowOrEmpty(
    view.byModel
      .map((row) => `<tr><td>${row.model}</td><td>${row.sessions}</td><td>${fmtTokens(row.inputTokens, row.outputTokens)}</td><td>${money.format(row.cost)}</td></tr>`)
      .join(""),
    4,
  );
}

function renderSessions(sessions) {
  if (!sessions.length) {
    el("sessions").innerHTML = `<div class="empty">No hay sesiones en el filtro actual.</div>`;
    return;
  }
  el("sessions").innerHTML = sessions
    .map((session) => {
      const activity = session.activity.length ? session.activity.map((item) => `<div>${escapeHtml(item)}</div>`).join("") : "Sin actividad resumible.";
      const badges = [session.provider, session.primaryModel, session.hasUsage ? "tokens" : "sin tokens"].map((item) => `<span class="pill">${escapeHtml(item)}</span>`).join(" ");
      return `<article class="session">
        <div>
          <div class="session-title">${session.date}</div>
          <div class="muted">${escapeHtml(session.sessionId)}</div>
        </div>
        <div>
          <div>${badges}</div>
          <div class="activity">${activity}</div>
        </div>
        <div>
          <div class="session-title">${money.format(session.cost)}</div>
          <div class="muted">${number.format(session.messages)} mensajes</div>
        </div>
      </article>`;
    })
    .join("");
}

function renderEnvironment() {
  const source = rawData.sources;
  const items = [
    ["Claude", source.claude.exists ? "Detectado" : "No detectado", source.claude.root],
    ["Claude transcripts", `${source.claude.parsedFiles}/${source.claude.candidateFiles} archivos parseados`, `${source.claude.sessions.length} sesiones`],
    ["Codex", source.codex.exists ? "Detectado" : "No detectado", source.codex.root],
    ["Codex history", `${source.codex.historyCount} entradas`, source.codex.historyPath],
    ["Modelos Codex", `${source.codex.modelsDetected} modelos`, "Desde models_cache.json"],
    ["Modo de acceso", "Read-only", "No escribe en carpetas fuente"],
  ];
  el("environment").innerHTML = items.map(([name, value, detail]) => `<div class="item"><strong>${name}: ${value}</strong><span>${escapeHtml(detail)}</span></div>`).join("");
}

function renderSkills() {
  if (!rawData.skills.length) {
    el("skills").innerHTML = `<div class="empty">No se detectaron Skills.</div>`;
    return;
  }
  el("skills").innerHTML = rawData.skills
    .map((skill) => `<div class="item"><strong>${escapeHtml(skill.name)}</strong><span>${escapeHtml(skill.description || skill.source)}</span></div>`)
    .join("");
}

function renderWarnings() {
  if (!rawData.warnings.length) {
    el("warnings").innerHTML = `<div class="item"><strong>Sin advertencias</strong><span>Los datos disponibles se procesaron correctamente.</span></div>`;
    return;
  }
  el("warnings").innerHTML = rawData.warnings.map((warning) => `<div class="item warn"><strong>Atencion</strong><span>${escapeHtml(warning)}</span></div>`).join("");
}

function render() {
  const sessions = filteredSessions();
  const view = aggregate(sessions);
  renderMetrics(view.summary);
  renderTables(view);
  renderSessions(sessions);
  renderEnvironment();
  renderSkills();
  renderWarnings();
}

function setupFilters() {
  const models = Array.from(new Set(rawData.sessions.flatMap((session) => session.models))).sort();
  el("modelFilter").innerHTML = `<option value="all">Todos</option>` + models.map((model) => `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`).join("");
  for (const id of ["modelFilter", "fromDate", "toDate"]) el(id).addEventListener("change", render);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

async function main() {
  const response = await fetch("/api/data", { cache: "no-store" });
  rawData = await response.json();
  setupFilters();
  render();
  el("status").textContent = `Actualizado ${new Date(rawData.generatedAt).toLocaleTimeString()}`;
  el("status").classList.add("ready");
}

main().catch((error) => {
  el("status").textContent = "Error";
  el("warnings").innerHTML = `<div class="item warn"><strong>Error</strong><span>${escapeHtml(error.message)}</span></div>`;
});
