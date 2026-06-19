const fs = require("fs");
const path = require("path");
const http = require("http");
const os = require("os");

const PORT = Number(process.env.PORT || 4173);
const HOME = os.homedir();
const ROOTS = {
  claude: process.env.CLAUDE_DIR || path.join(HOME, ".claude"),
  codex: process.env.CODEX_DIR || path.join(HOME, ".codex"),
  workspaceCodex: path.join(__dirname, ".codex"),
  workspaceSkills: path.join(__dirname, "skills"),
};

const PRICES = {
  "claude-fable-5": { provider: "Anthropic", input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1, source: "https://claude.com/pricing" },
  "claude-opus-4.8": { provider: "Anthropic", input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5, source: "https://claude.com/pricing" },
  "claude-opus-4.7": { provider: "Anthropic", input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5, source: "https://claude.com/pricing" },
  "claude-opus-4.6": { provider: "Anthropic", input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5, source: "https://claude.com/pricing" },
  "claude-opus-4.5": { provider: "Anthropic", input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5, source: "https://claude.com/pricing" },
  "claude-opus-4.1": { provider: "Anthropic", input: 15, output: 75, cacheWrite: 18.75, cacheRead: 1.5, source: "https://claude.com/pricing" },
  "claude-opus-4": { provider: "Anthropic", input: 15, output: 75, cacheWrite: 18.75, cacheRead: 1.5, source: "https://claude.com/pricing" },
  "claude-sonnet-4.6": { provider: "Anthropic", input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3, source: "https://claude.com/pricing" },
  "claude-sonnet-4.5": { provider: "Anthropic", input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3, source: "https://claude.com/pricing" },
  "claude-sonnet-4": { provider: "Anthropic", input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3, source: "https://claude.com/pricing" },
  "claude-haiku-4.5": { provider: "Anthropic", input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1, source: "https://claude.com/pricing" },
  "gpt-5.5": { provider: "OpenAI", input: 5, output: 30, cacheRead: 0.5, source: "https://openai.com/api/pricing/" },
  "gpt-5.4": { provider: "OpenAI", input: 2.5, output: 15, cacheRead: 0.25, source: "https://openai.com/api/pricing/" },
  "gpt-5.4-mini": { provider: "OpenAI", input: 0.75, output: 4.5, cacheRead: 0.075, source: "https://openai.com/api/pricing/" },
};

function safeStat(filePath) {
  try {
    return fs.statSync(filePath);
  } catch {
    return null;
  }
}

function readText(filePath, limit = 10 * 1024 * 1024) {
  const stat = safeStat(filePath);
  if (!stat || !stat.isFile() || stat.size > limit) return null;
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

function listFiles(root, maxDepth = 5) {
  const files = [];
  const seen = new Set();
  function walk(current, depth) {
    if (depth > maxDepth || seen.has(current)) return;
    seen.add(current);
    let entries = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      if (entry.isFile()) files.push(full);
    }
  }
  if (safeStat(root)?.isDirectory()) walk(root, 0);
  return files;
}

function parseJsonLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function normalizeModel(model) {
  return String(model || "unknown").toLowerCase().replace(/_/g, "-");
}

function modelPrice(model) {
  const key = normalizeModel(model);
  if (PRICES[key]) return PRICES[key];
  const compact = key.replace(/^anthropic\//, "").replace(/^openai\//, "");
  if (PRICES[compact]) return PRICES[compact];
  if (compact.includes("sonnet-4-5") || compact.includes("sonnet-4.5")) return PRICES["claude-sonnet-4.5"];
  if (compact.includes("sonnet-4") || compact.includes("sonnet")) return PRICES["claude-sonnet-4.6"];
  if (compact.includes("opus-4-8") || compact.includes("opus-4.8")) return PRICES["claude-opus-4.8"];
  if (compact.includes("opus-4-7") || compact.includes("opus-4.7")) return PRICES["claude-opus-4.7"];
  if (compact.includes("opus-4") || compact.includes("opus")) return PRICES["claude-opus-4"];
  if (compact.includes("haiku")) return PRICES["claude-haiku-4.5"];
  if (compact.includes("gpt-5.5")) return PRICES["gpt-5.5"];
  if (compact.includes("gpt-5.4-mini")) return PRICES["gpt-5.4-mini"];
  if (compact.includes("gpt-5.4")) return PRICES["gpt-5.4"];
  return null;
}

function tokenUsageFrom(value) {
  const usage = value?.usage || value?.message?.usage || value?.response?.usage || value?.tokenUsage || {};
  const input = usage.input_tokens ?? usage.inputTokens ?? usage.prompt_tokens ?? usage.promptTokens ?? value?.input_tokens ?? 0;
  const output = usage.output_tokens ?? usage.outputTokens ?? usage.completion_tokens ?? usage.completionTokens ?? value?.output_tokens ?? 0;
  const cacheRead = usage.cache_read_input_tokens ?? usage.cacheReadInputTokens ?? usage.cached_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? usage.cacheCreationInputTokens ?? 0;
  return {
    input: Number(input) || 0,
    output: Number(output) || 0,
    cacheRead: Number(cacheRead) || 0,
    cacheWrite: Number(cacheWrite) || 0,
  };
}

function costFor(model, usage) {
  const price = modelPrice(model);
  if (!price) return { cost: 0, estimated: false, missingPrice: true };
  const cost =
    (usage.input / 1_000_000) * price.input +
    (usage.output / 1_000_000) * price.output +
    (usage.cacheRead / 1_000_000) * (price.cacheRead || 0) +
    (usage.cacheWrite / 1_000_000) * (price.cacheWrite || price.input || 0);
  return { cost, estimated: true, missingPrice: false };
}

function extractIsoTime(value, fallbackMs) {
  const raw = value?.timestamp || value?.created_at || value?.createdAt || value?.ts || value?.time;
  if (typeof raw === "number") {
    const ms = raw > 10_000_000_000 ? raw : raw * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof raw === "string" && !Number.isNaN(Date.parse(raw))) return new Date(raw).toISOString();
  return new Date(fallbackMs).toISOString();
}

function shortText(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value || "");
  return text.replace(/\s+/g, " ").slice(0, 160);
}

function parseClaudeTranscripts() {
  const files = listFiles(ROOTS.claude, 8);
  const candidates = files.filter((file) => /\.(jsonl|json|ndjson)$/i.test(file) && path.basename(file) !== "settings.json");
  const sessions = new Map();
  const warnings = [];
  let parsedFiles = 0;

  for (const file of candidates) {
    const text = readText(file);
    if (!text) {
      warnings.push(`No se pudo leer ${file}`);
      continue;
    }
    const records = file.endsWith(".jsonl") || file.endsWith(".ndjson") ? parseJsonLines(text) : [safeParseJson(text)].filter(Boolean);
    if (!records.length) {
      warnings.push(`Sin registros JSON parseables en ${file}`);
      continue;
    }
    parsedFiles += 1;
    for (const record of records) {
      const sessionId = record.sessionId || record.session_id || record.conversation_id || record.uuid || path.basename(file);
      const model = record.model || record.message?.model || record.request?.model || record.response?.model || "unknown";
      const usage = tokenUsageFrom(record);
      const time = extractIsoTime(record, safeStat(file)?.mtimeMs || Date.now());
      const key = `claude:${sessionId}`;
      const existing = sessions.get(key) || {
        id: key,
        provider: "Claude Code",
        sessionId,
        date: time.slice(0, 10),
        startedAt: time,
        endedAt: time,
        models: new Set(),
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        messages: 0,
        tools: new Set(),
        files: new Set(),
        activity: [],
        sourceFiles: new Set(),
      };
      existing.models.add(model);
      existing.inputTokens += usage.input;
      existing.outputTokens += usage.output;
      existing.cacheReadTokens += usage.cacheRead;
      existing.cacheWriteTokens += usage.cacheWrite;
      existing.messages += 1;
      existing.startedAt = time < existing.startedAt ? time : existing.startedAt;
      existing.endedAt = time > existing.endedAt ? time : existing.endedAt;
      existing.sourceFiles.add(file);
      collectActivity(record, existing);
      sessions.set(key, existing);
    }
  }

  return {
    root: ROOTS.claude,
    exists: Boolean(safeStat(ROOTS.claude)?.isDirectory()),
    totalFiles: files.length,
    candidateFiles: candidates.length,
    parsedFiles,
    warnings,
    sessions: Array.from(sessions.values()).map(finalizeSession),
  };
}

function safeParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function collectActivity(record, session) {
  const toolName = record.tool_name || record.toolName || record.name || record.message?.tool_name;
  if (toolName && String(toolName).length < 80) session.tools.add(String(toolName));
  const text = shortText(record.text || record.content || record.message?.content || record.summary || "");
  if (text) session.activity.push(text);
  const raw = JSON.stringify(record);
  for (const match of raw.matchAll(/(?:\/[\w.-]+)+(?:\.[\w.-]+)?/g)) {
    const item = match[0];
    if (item.length > 4 && item.length < 140) session.files.add(item);
    if (session.files.size > 12) break;
  }
}

function finalizeSession(session) {
  const models = Array.from(session.models).filter(Boolean);
  const primaryModel = models[0] || "unknown";
  const usage = {
    input: session.inputTokens,
    output: session.outputTokens,
    cacheRead: session.cacheReadTokens,
    cacheWrite: session.cacheWriteTokens,
  };
  const cost = costFor(primaryModel, usage);
  return {
    ...session,
    models,
    primaryModel,
    tools: Array.from(session.tools),
    files: Array.from(session.files),
    activity: session.activity.slice(0, 5),
    sourceFiles: Array.from(session.sourceFiles),
    cost: cost.cost,
    costEstimated: cost.estimated,
    missingPrice: cost.missingPrice,
    hasUsage: usage.input + usage.output + usage.cacheRead + usage.cacheWrite > 0,
  };
}

function parseCodex() {
  const historyPath = path.join(ROOTS.codex, "history.jsonl");
  const modelsPath = path.join(ROOTS.codex, "models_cache.json");
  const history = parseJsonLines(readText(historyPath, 20 * 1024 * 1024) || "");
  const grouped = new Map();
  for (const item of history) {
    const id = item.session_id || item.sessionId || "codex-history";
    const time = extractIsoTime(item, Date.now());
    const key = `codex:${id}`;
    const session = grouped.get(key) || {
      id: key,
      provider: "Codex",
      sessionId: id,
      date: time.slice(0, 10),
      startedAt: time,
      endedAt: time,
      models: new Set(["Codex"]),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      messages: 0,
      tools: new Set(),
      files: new Set(),
      activity: [],
      sourceFiles: new Set([historyPath]),
    };
    session.messages += 1;
    session.startedAt = time < session.startedAt ? time : session.startedAt;
    session.endedAt = time > session.endedAt ? time : session.endedAt;
    if (item.text) session.activity.push(shortText(item.text));
    grouped.set(key, session);
  }

  const modelsCache = safeParseJson(readText(modelsPath, 20 * 1024 * 1024) || "{}") || {};
  const models = Array.isArray(modelsCache.models)
    ? modelsCache.models.map((model) => ({
        slug: model.slug,
        name: model.display_name || model.slug,
        description: model.description || "",
        supportedInApi: Boolean(model.supported_in_api),
      }))
    : [];

  return {
    root: ROOTS.codex,
    exists: Boolean(safeStat(ROOTS.codex)?.isDirectory()),
    historyPath,
    historyCount: history.length,
    models,
    sessions: Array.from(grouped.values()).map(finalizeSession),
  };
}

function parseSkills() {
  const roots = [
    path.join(ROOTS.codex, "skills"),
    ROOTS.workspaceSkills,
  ];
  const skills = [];
  for (const root of roots) {
    for (const file of listFiles(root, 5).filter((item) => path.basename(item) === "SKILL.md")) {
      const text = readText(file, 512 * 1024) || "";
      const frontmatter = text.match(/^---\n([\s\S]*?)\n---/);
      const meta = {};
      if (frontmatter) {
        for (const line of frontmatter[1].split(/\r?\n/)) {
          const match = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
          if (match) meta[match[1]] = match[2].replace(/^["']|["']$/g, "");
        }
      }
      skills.push({
        name: meta.name || path.basename(path.dirname(file)),
        description: meta.description || "",
        path: file,
        source: file.startsWith(ROOTS.codex) ? "Codex" : "Workspace",
      });
    }
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

function aggregate(sessions) {
  const byDay = new Map();
  const byModel = new Map();
  let totalCost = 0;
  let totalInput = 0;
  let totalOutput = 0;
  for (const session of sessions) {
    totalCost += session.cost;
    totalInput += session.inputTokens;
    totalOutput += session.outputTokens;
    const day = byDay.get(session.date) || { day: session.date, sessions: 0, inputTokens: 0, outputTokens: 0, cost: 0 };
    day.sessions += 1;
    day.inputTokens += session.inputTokens;
    day.outputTokens += session.outputTokens;
    day.cost += session.cost;
    byDay.set(session.date, day);
    const model = session.primaryModel || "unknown";
    const row = byModel.get(model) || { model, provider: session.provider, sessions: 0, inputTokens: 0, outputTokens: 0, cost: 0, missingPrice: false };
    row.sessions += 1;
    row.inputTokens += session.inputTokens;
    row.outputTokens += session.outputTokens;
    row.cost += session.cost;
    row.missingPrice = row.missingPrice || session.missingPrice;
    byModel.set(model, row);
  }
  return {
    summary: {
      totalCost,
      sessions: sessions.length,
      totalInput,
      totalOutput,
      models: byModel.size,
      lastSession: sessions.map((s) => s.endedAt).sort().at(-1) || null,
    },
    byDay: Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day)),
    byModel: Array.from(byModel.values()).sort((a, b) => b.cost - a.cost),
  };
}

function buildData() {
  const claude = parseClaudeTranscripts();
  const codex = parseCodex();
  const sessions = [...claude.sessions, ...codex.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const data = {
    generatedAt: new Date().toISOString(),
    readOnly: true,
    sources: {
      claude,
      codex: {
        root: codex.root,
        exists: codex.exists,
        historyPath: codex.historyPath,
        historyCount: codex.historyCount,
        modelsDetected: codex.models.length,
      },
    },
    prices: PRICES,
    installedModels: codex.models,
    skills: parseSkills(),
    sessions,
    ...aggregate(sessions),
  };
  data.warnings = [
    ...claude.warnings,
    ...(claude.sessions.length ? [] : ["No se encontraron transcripts de sesiones Claude Code parseables en .claude."]),
    ...(sessions.some((s) => s.missingPrice) ? ["Hay sesiones/modelos sin tarifa conocida; su costo aparece como 0 o incompleto."] : []),
  ];
  return data;
}

function serveStatic(req, res) {
  const publicDir = path.join(__dirname, "public");
  const requested = req.url === "/" ? "/index.html" : decodeURIComponent(req.url.split("?")[0]);
  const full = path.normalize(path.join(publicDir, requested));
  if (!full.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  const content = readText(full, 2 * 1024 * 1024);
  if (content == null) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(full);
  const type = ext === ".css" ? "text/css" : ext === ".js" ? "application/javascript" : "text/html";
  res.writeHead(200, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store" });
  res.end(content);
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/data")) {
    const payload = JSON.stringify(buildData());
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(payload);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`AI spend dashboard running at http://127.0.0.1:${PORT}`);
});
