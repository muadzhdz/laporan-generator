"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const { parseJsonc, getClaudeDesktopConfigPath, parseTomlTableHeader, updateTomlScanState } = require("./uninstall");

const KNOWN_HOSTS = ["agents", "antigravity", "claude", "codex", "grok", "opencode", "kiro", "workspace"];

function copyRecursiveSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    fs.copyFileSync(src, dest);
  }
}

function syncInternalResources(packageRoot) {
  const skillRoot = path.join(packageRoot, ".agents/skills/nyerast");
  const resDir = path.join(skillRoot, "resources");
  const skillScriptsDir = path.join(skillRoot, "scripts");
  const skillRefsDir = path.join(skillRoot, "references");
  const skillLocalesDir = path.join(skillRoot, "locales");
  const staleResScriptsDir = path.join(resDir, "scripts");
  const resPresetsDir = path.join(resDir, "presets");
  const resChaptersDir = path.join(resDir, "chapters");

  fs.rmSync(staleResScriptsDir, { recursive: true, force: true });
  fs.rmSync(skillScriptsDir, { recursive: true, force: true });
  fs.rmSync(skillRefsDir, { recursive: true, force: true });
  fs.rmSync(skillLocalesDir, { recursive: true, force: true });
  fs.rmSync(resPresetsDir, { recursive: true, force: true });
  fs.rmSync(resChaptersDir, { recursive: true, force: true });

  fs.mkdirSync(resDir, { recursive: true });
  fs.mkdirSync(skillScriptsDir, { recursive: true });
  fs.mkdirSync(skillRefsDir, { recursive: true });
  fs.mkdirSync(skillLocalesDir, { recursive: true });
  fs.mkdirSync(resPresetsDir, { recursive: true });
  fs.mkdirSync(resChaptersDir, { recursive: true });

  const srcScripts = path.join(packageRoot, "scripts");
  if (fs.existsSync(srcScripts)) {
    for (const f of fs.readdirSync(srcScripts)) {
      if (f.startsWith("__pycache__") || f.endsWith(".pyc") || f === "test_scripts.py") continue;
      const srcFile = path.join(srcScripts, f);
      copyRecursiveSync(srcFile, path.join(skillScriptsDir, f));
    }
  }

  const srcDocs = path.join(packageRoot, "docs");
  if (fs.existsSync(srcDocs)) {
    copyRecursiveSync(srcDocs, skillRefsDir);
  }

  const srcLocales = path.join(packageRoot, "locales");
  if (fs.existsSync(srcLocales)) {
    copyRecursiveSync(srcLocales, skillLocalesDir);
  }

  const srcPresets = path.join(packageRoot, "presets");
  if (fs.existsSync(srcPresets)) {
    copyRecursiveSync(srcPresets, resPresetsDir);
  }

  const srcChapters = fs.existsSync(path.join(packageRoot, "templates/default/chapters"))
    ? path.join(packageRoot, "templates/default/chapters")
    : path.join(packageRoot, "chapters");
  if (fs.existsSync(srcChapters)) {
    copyRecursiveSync(srcChapters, resChaptersDir);
  }

  const templateFiles = [
    "template.typ",
    "reference.docx",
    "docx.lua",
    "references.bib",
    "apa.csl",
    "ieee.csl",
    "metadata.yml",
    "cover.md",
    "logo.jpg"
  ];

  const tplDir = path.join(packageRoot, "templates/default");
  for (const tf of templateFiles) {
    const src = fs.existsSync(path.join(tplDir, tf))
      ? path.join(tplDir, tf)
      : path.join(packageRoot, tf);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(resDir, tf));
    }
  }
}

function isEphemeralNpxPath(packageRoot) {
  return /(?:^|[\\/])_npx(?:[\\/]|$)/.test(String(packageRoot || ""));
}

function buildMcpServerEntry(packageRoot, extra = {}) {
  if (isEphemeralNpxPath(packageRoot)) {
    return Object.assign({
      command: "npx",
      args: ["-y", "nyerast", "mcp"]
    }, extra);
  }
  return Object.assign({
    command: "node",
    args: [path.join(packageRoot, "bin/mcp-server.js")]
  }, extra);
}

function parseSyncFlags(argv = []) {
  let showHelp = false;
  let selectAll = false;
  let explicitHosts = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      showHelp = true;
    } else if (arg === "--all") {
      selectAll = true;
    } else if (arg === "--hosts") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        return { error: "Missing host list for --hosts. Known hosts: " + KNOWN_HOSTS.join(", ") };
      }
      explicitHosts = next
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      i++;
    } else if (arg.startsWith("--hosts=")) {
      explicitHosts = arg
        .slice("--hosts=".length)
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      if (explicitHosts.length === 0) {
        return { error: "Empty host list for --hosts. Known hosts: " + KNOWN_HOSTS.join(", ") };
      }
    } else {
      return { error: "Unknown option for sync-hosts: " + arg };
    }
  }
  if (explicitHosts) {
    const invalid = explicitHosts.filter((h) => !KNOWN_HOSTS.includes(h));
    if (invalid.length > 0) {
      return { error: "Unknown host(s): " + invalid.join(", ") + ". Valid hosts: " + KNOWN_HOSTS.join(", ") };
    }
  }
  return { showHelp, selectAll, explicitHosts };
}

function detectEnabledHosts(home, cwd, flags, options = {}) {
  if (flags.selectAll) {
    return new Set(KNOWN_HOSTS);
  }
  if (flags.explicitHosts && flags.explicitHosts.length > 0) {
    return new Set(flags.explicitHosts);
  }
  const claudeDesktopPath = getClaudeDesktopConfigPath(home, options.platform, options.env);
  const detected = new Set();
  if (fs.existsSync(path.join(home, ".agents"))) detected.add("agents");
  if (fs.existsSync(path.join(home, ".gemini"))) detected.add("antigravity");
  if (
    fs.existsSync(path.join(home, ".claude")) ||
    fs.existsSync(path.join(home, ".claude.json")) ||
    fs.existsSync(path.dirname(claudeDesktopPath))
  ) {
    detected.add("claude");
  }
  if (fs.existsSync(path.join(home, ".codex"))) detected.add("codex");
  if (fs.existsSync(path.join(home, ".grok"))) detected.add("grok");
  if (fs.existsSync(path.join(home, ".config/opencode"))) detected.add("opencode");
  if (fs.existsSync(path.join(home, ".kiro"))) detected.add("kiro");
  if (fs.existsSync(path.join(cwd, ".agents"))) detected.add("workspace");
  return detected;
}

function escapeTomlString(value) {
  return '"' + String(value)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t") + '"';
}

function formatCodexTomlMcpSection(serverName, entry) {
  const argsList = (entry.args || []).map(escapeTomlString).join(", ");
  return [
    "[mcp_servers." + serverName + "]",
    "command = " + escapeTomlString(entry.command),
    "args = [" + argsList + "]"
  ].join("\n");
}

function upsertCodexTomlMcpServer(rawToml, serverName, entry) {
  const eol = rawToml.includes("\r\n") ? "\r\n" : "\n";
  const lines = rawToml ? rawToml.split(/\r?\n/) : [];
  const sectionBlock = formatCodexTomlMcpSection(serverName, entry).split("\n");
  const state = { multiQuote: null, arrayDepth: 0 };

  let startIdx = -1;
  let endIdx = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const atTopLevel = !state.multiQuote && state.arrayDepth === 0;
    const header = atTopLevel ? parseTomlTableHeader(line) : null;
    if (header) {
      if (startIdx === -1 && header.length === 2 && header[0] === "mcp_servers" && header[1] === serverName) {
        startIdx = i;
      } else if (startIdx !== -1) {
        endIdx = i;
        break;
      }
    }
    updateTomlScanState(line, state);
  }

  if (startIdx !== -1) {
    const trailingBlank = endIdx < lines.length && lines[endIdx - 1] === "" ? [""] : [];
    const updated = [
      ...lines.slice(0, startIdx),
      ...sectionBlock,
      ...trailingBlank,
      ...lines.slice(endIdx)
    ];
    return updated.join(eol).replace(/\s*$/, "") + eol;
  }

  const trimmed = rawToml.replace(/\s*$/, "");
  if (!trimmed) {
    return sectionBlock.join(eol) + eol;
  }
  return trimmed + eol + eol + sectionBlock.join(eol) + eol;
}

function scanJsoncValueEnd(text, start) {
  let i = start;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || (i === 0 && ch === "\uFEFF")) {
      i++;
    } else if (ch === "/" && text[i + 1] === "/") {
      i += 2;
      while (i < n && text[i] !== "\n") i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < n && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i += 2;
    } else {
      break;
    }
  }
  const valStart = i;
  if (valStart >= n) return { start: valStart, end: valStart };
  const first = text[valStart];
  if (first === '"') {
    i = valStart + 1;
    let esc = false;
    while (i < n) {
      if (esc) {
        esc = false;
      } else if (text[i] === "\\") {
        esc = true;
      } else if (text[i] === '"') {
        return { start: valStart, end: i + 1 };
      }
      i++;
    }
    return { start: valStart, end: n };
  }
  if (first === "{" || first === "[") {
    const open = first;
    const close = first === "{" ? "}" : "]";
    let depth = 0;
    let inStr = false;
    let esc = false;
    let inLine = false;
    let inBlock = false;
    for (i = valStart; i < n; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inLine) {
        if (ch === "\n") inLine = false;
        continue;
      }
      if (inBlock) {
        if (ch === "*" && next === "/") {
          inBlock = false;
          i++;
        }
        continue;
      }
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === "/" && next === "/") {
        inLine = true;
        i++;
        continue;
      }
      if (ch === "/" && next === "*") {
        inBlock = true;
        i++;
        continue;
      }
      if (ch === '"') {
        inStr = true;
        continue;
      }
      if (ch === open) depth++;
      else if (ch === close) {
        depth--;
        if (depth === 0) return { start: valStart, end: i + 1 };
      }
    }
    return { start: valStart, end: n };
  }
  i = valStart;
  while (i < n && !/[\s,}\]]/.test(text[i]) && !(text[i] === "/" && (text[i + 1] === "/" || text[i + 1] === "*"))) i++;
  return { start: valStart, end: i };
}

function findJsoncChildProp(text, objStart, objEnd, keyName) {
  let i = objStart + 1;
  let depth = 0;
  let inStr = false;
  let esc = false;
  let inLine = false;
  let inBlock = false;
  while (i < objEnd) {
    const ch = text[i];
    const next = text[i + 1];
    if (inLine) {
      if (ch === "\n") inLine = false;
      i++;
      continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") {
        inBlock = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLine = true;
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlock = true;
      i += 2;
      continue;
    }
    if (ch === "{" || ch === "[") {
      depth++;
      i++;
      continue;
    }
    if (ch === "}" || ch === "]") {
      depth--;
      i++;
      continue;
    }
    if (depth === 0 && ch === '"') {
      const strSpan = scanJsoncValueEnd(text, i);
      const parsedKey = JSON.parse(text.slice(strSpan.start, strSpan.end));
      let j = strSpan.end;
      while (j < objEnd) {
        if (/\s/.test(text[j])) j++;
        else if (text[j] === "/" && text[j + 1] === "/") {
          j += 2;
          while (j < objEnd && text[j] !== "\n") j++;
        } else if (text[j] === "/" && text[j + 1] === "*") {
          j += 2;
          while (j < objEnd && !(text[j] === "*" && text[j + 1] === "/")) j++;
          j += 2;
        } else {
          break;
        }
      }
      if (text[j] === ":") {
        const valSpan = scanJsoncValueEnd(text, j + 1);
        if (parsedKey === keyName) {
          return { keyStart: strSpan.start, valStart: valSpan.start, valEnd: valSpan.end };
        }
        i = valSpan.end;
        continue;
      }
      i = strSpan.end;
      continue;
    }
    i++;
  }
  return null;
}

function findLastSignificantIndex(text, objStart, objEnd) {
  let i = objStart + 1;
  let lastSig = -1;
  let inStr = false;
  let esc = false;
  let inLine = false;
  let inBlock = false;
  while (i < objEnd) {
    const ch = text[i];
    const next = text[i + 1];
    if (inLine) {
      if (ch === "\n") inLine = false;
      i++;
      continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") {
        inBlock = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (inStr) {
      lastSig = i;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLine = true;
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlock = true;
      i += 2;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      lastSig = i;
      i++;
      continue;
    }
    if (!/\s/.test(ch)) {
      lastSig = i;
    }
    i++;
  }
  return lastSig;
}

function formatJsonIndented(val, indent) {
  return JSON.stringify(val, null, 2).replace(/\n/g, "\n" + indent);
}

function setJsoncPath(text, pathKeys, value) {
  const rootSpan = scanJsoncValueEnd(text, 0);
  if (text[rootSpan.start] !== "{") {
    throw new Error("Root JSONC value is not an object");
  }
  let curStart = rootSpan.start;
  let curEnd = rootSpan.end - 1;
  let currentText = text;

  for (let idx = 0; idx < pathKeys.length - 1; idx++) {
    const k = pathKeys[idx];
    let prop = findJsoncChildProp(currentText, curStart, curEnd, k);
    if (!prop) {
      const indent = "  ".repeat(idx + 1);
      const closingIndent = "  ".repeat(idx);
      const lastSig = findLastSignificantIndex(currentText, curStart, curEnd);
      const entry = indent + JSON.stringify(k) + ": {\n" + indent + "}";
      if (lastSig === -1) {
        currentText = currentText.slice(0, curStart + 1) + "\n" + entry + "\n" + closingIndent + currentText.slice(curEnd);
      } else {
        const needsComma = currentText[lastSig] !== ",";
        const before = needsComma
          ? currentText.slice(0, lastSig + 1) + "," + currentText.slice(lastSig + 1, curEnd)
          : currentText.slice(0, curEnd);
        const trimmedBefore = before.replace(/[ \t]*$/, "");
        const sep = trimmedBefore.endsWith("\n") ? "" : "\n";
        currentText = trimmedBefore + sep + entry + "\n" + closingIndent + currentText.slice(curEnd);
      }
      const nextRoot = scanJsoncValueEnd(currentText, 0);
      curStart = nextRoot.start;
      curEnd = nextRoot.end - 1;
      for (let j = 0; j <= idx; j++) {
        prop = findJsoncChildProp(currentText, curStart, curEnd, pathKeys[j]);
        curStart = prop.valStart;
        curEnd = prop.valEnd - 1;
      }
    } else {
      curStart = prop.valStart;
      curEnd = prop.valEnd - 1;
    }
  }

  const leafKey = pathKeys[pathKeys.length - 1];
  const indent = "  ".repeat(pathKeys.length);
  const closingIndent = "  ".repeat(pathKeys.length - 1);
  const formattedVal = formatJsonIndented(value, indent);
  const existing = findJsoncChildProp(currentText, curStart, curEnd, leafKey);
  if (existing) {
    return currentText.slice(0, existing.valStart) + formattedVal + currentText.slice(existing.valEnd);
  }
  const lastSig = findLastSignificantIndex(currentText, curStart, curEnd);
  const entry = indent + JSON.stringify(leafKey) + ": " + formattedVal;
  if (lastSig === -1) {
    return currentText.slice(0, curStart + 1) + "\n" + entry + "\n" + closingIndent + currentText.slice(curEnd);
  }
  const needsComma = currentText[lastSig] !== ",";
  const before = needsComma
    ? currentText.slice(0, lastSig + 1) + "," + currentText.slice(lastSig + 1, curEnd)
    : currentText.slice(0, curEnd);
  const trimmedBefore = before.replace(/[ \t]*$/, "");
  const sep = trimmedBefore.endsWith("\n") ? "" : "\n";
  return trimmedBefore + sep + entry + "\n" + closingIndent + currentText.slice(curEnd);
}

function updateOpenCodeJsonc(opencodeConfigPath, patchFn) {
  const exists = fs.existsSync(opencodeConfigPath);
  const raw = exists ? fs.readFileSync(opencodeConfigPath, "utf8") : "{\n}\n";
  const parsed = parseJsonc(raw);
  const updated = patchFn(raw, parsed);
  parseJsonc(updated);
  const opencodeDir = path.dirname(opencodeConfigPath);
  if (!fs.existsSync(opencodeDir)) {
    fs.mkdirSync(opencodeDir, { recursive: true });
  }
  fs.writeFileSync(opencodeConfigPath, updated, "utf8");
}

function registerMcpServers(packageRoot, home, enabledHosts, hostSignals = {}, options = {}) {
  let hadErrors = false;
  if (enabledHosts.has("antigravity")) {
    const agyMcpPath = path.join(home, ".gemini/config/mcp_config.json");
    try {
      let agyConfig = { mcpServers: {} };
      if (fs.existsSync(agyMcpPath)) {
        agyConfig = JSON.parse(fs.readFileSync(agyMcpPath, "utf8"));
      }
      if (!agyConfig || typeof agyConfig !== "object" || Array.isArray(agyConfig)) {
        throw new Error("Existing config root is not a JSON object");
      }
      if (agyConfig.mcpServers === undefined || agyConfig.mcpServers === null) {
        agyConfig.mcpServers = {};
      }
      if (typeof agyConfig.mcpServers !== "object" || Array.isArray(agyConfig.mcpServers)) {
        throw new Error("Existing mcpServers field is not a JSON object");
      }
      agyConfig.mcpServers["nyerast"] = buildMcpServerEntry(packageRoot, { disabled: false });
      fs.mkdirSync(path.dirname(agyMcpPath), { recursive: true });
      fs.writeFileSync(agyMcpPath, JSON.stringify(agyConfig, null, 2), "utf8");
      console.log('  [ANTIGRAVITY MCP] Registered server "nyerast" -> ~/.gemini/config/mcp_config.json');
    } catch (err) {
      hadErrors = true;
      console.error("  [ANTIGRAVITY MCP SKIP] " + err.message);
    }
  }

  if (enabledHosts.has("claude")) {
    const claudeDesktopPath = getClaudeDesktopConfigPath(home, options.platform, options.env);
    const claudePaths = [];
    if (hostSignals.claudeDesktopDetected) {
      claudePaths.push(claudeDesktopPath);
    }
    if (hostSignals.claudeCodeDetected) {
      claudePaths.push(path.join(home, ".claude.json"));
    }
    for (const cPath of claudePaths) {
      try {
        let conf = { mcpServers: {} };
        if (fs.existsSync(cPath)) {
          conf = JSON.parse(fs.readFileSync(cPath, "utf8"));
        }
        if (!conf || typeof conf !== "object" || Array.isArray(conf)) {
          throw new Error("Existing config root is not a JSON object");
        }
        if (conf.mcpServers === undefined || conf.mcpServers === null) {
          conf.mcpServers = {};
        }
        if (typeof conf.mcpServers !== "object" || Array.isArray(conf.mcpServers)) {
          throw new Error("Existing mcpServers field is not a JSON object");
        }
        conf.mcpServers["nyerast"] = buildMcpServerEntry(packageRoot);
        fs.mkdirSync(path.dirname(cPath), { recursive: true });
        fs.writeFileSync(cPath, JSON.stringify(conf, null, 2), "utf8");
        console.log('  [CLAUDE MCP] Registered server "nyerast" -> ' + cPath);
      } catch (err) {
        hadErrors = true;
        console.error("  [CLAUDE MCP SKIP] " + cPath + ": " + err.message);
      }
    }
  }

  if (enabledHosts.has("codex")) {
    const codexConfigPath = path.join(home, ".codex/config.toml");
    try {
      const existing = fs.existsSync(codexConfigPath) ? fs.readFileSync(codexConfigPath, "utf8") : "";
      const entry = buildMcpServerEntry(packageRoot);
      const updated = upsertCodexTomlMcpServer(existing, "nyerast", entry);
      fs.mkdirSync(path.dirname(codexConfigPath), { recursive: true });
      fs.writeFileSync(codexConfigPath, updated, "utf8");
      console.log('  [CODEX MCP] Registered server "nyerast" -> ~/.codex/config.toml');
    } catch (err) {
      hadErrors = true;
      console.error("  [CODEX MCP SKIP] " + err.message);
    }
  }

  if (enabledHosts.has("opencode")) {
    const opencodeConfigPath = path.join(home, ".config/opencode/opencode.jsonc");
    if (fs.existsSync(opencodeConfigPath)) {
      try {
        const entry = buildMcpServerEntry(packageRoot);
        updateOpenCodeJsonc(opencodeConfigPath, (raw) => setJsoncPath(raw, ["mcpServers", "nyerast"], entry));
        console.log('  [OPENCODE MCP] Registered MCP server "nyerast" -> ~/.config/opencode/opencode.jsonc');
      } catch (err) {
        hadErrors = true;
        console.error("  [OPENCODE MCP SKIP] " + err.message);
      }
    }
  }
  return hadErrors;
}

function run(argv = [], options = {}) {
  const flags = parseSyncFlags(argv);
  if (flags.showHelp) {
    console.log("Usage: nyerast sync-hosts [--all] [--hosts <list>]");
    console.log("Valid hosts: " + KNOWN_HOSTS.join(", "));
    return { exitCode: 0 };
  }
  if (flags.error) {
    console.error("Error: " + flags.error);
    console.error("Usage: nyerast sync-hosts [--all] [--hosts <list>]");
    return { exitCode: 1 };
  }

  const home = options.homeDir || os.homedir();
  const cwd = options.cwd || process.cwd();
  const packageRoot = options.packageRoot || path.join(__dirname, "..");
  const skillSource = path.join(packageRoot, ".agents/skills/nyerast");
  const workflowSource = path.join(packageRoot, ".agents/workflows/nyerast.md");
  const enabledHosts = detectEnabledHosts(home, cwd, flags, options);
  const claudeDesktopPath = getClaudeDesktopConfigPath(home, options.platform, options.env);
  const forceClaude = Boolean(
    flags.selectAll || (Array.isArray(flags.explicitHosts) && flags.explicitHosts.includes("claude"))
  );
  const hostSignals = {
    claudeCodeDetected: forceClaude || fs.existsSync(path.join(home, ".claude")) || fs.existsSync(path.join(home, ".claude.json")),
    claudeDesktopDetected: forceClaude || fs.existsSync(path.dirname(claudeDesktopPath))
  };
  let hadErrors = false;

  console.log("\n==========================================================");
  console.log("   NYERAST - AI AGENT SKILLS & MCP SYNC");
  console.log("==========================================================\n");

  if (!options.skipInternalSync) {
    let isWritable = false;
    try {
      fs.accessSync(packageRoot, fs.constants.W_OK);
      isWritable = true;
    } catch (_) {
      console.log("  [INTERNAL SYNC SKIP] Package directory is read-only; using bundled skill resources.");
    }
    if (isWritable) {
      try {
        syncInternalResources(packageRoot);
        console.log("  [INTERNAL SYNC] Root scripts & templates synced to .agents/skills/nyerast");
      } catch (err) {
        console.error("  [INTERNAL SYNC ERROR] " + err.message);
        return { exitCode: 1, error: err.message };
      }
    }
  }

  if (enabledHosts.size === 0) {
    console.log("  [INFO] No supported AI hosts detected. Use --hosts <name> or --all to force sync.");
    return { exitCode: 0 };
  }

  const targets = [
    {
      id: "agents",
      name: "Global Agents (~/.agents/skills/)",
      skillsDir: path.join(home, ".agents/skills")
    },
    {
      id: "antigravity",
      name: "Antigravity CLI (~/.gemini/config/skills/)",
      skillsDir: path.join(home, ".gemini/config/skills")
    },
    {
      id: "claude",
      name: "Claude Code (~/.claude/skills/)",
      skillsDir: path.join(home, ".claude/skills")
    },
    {
      id: "codex",
      name: "Codex CLI (~/.codex/skills/)",
      skillsDir: path.join(home, ".codex/skills")
    },
    {
      id: "grok",
      name: "Grok CLI (~/.grok/skills/)",
      skillsDir: path.join(home, ".grok/skills")
    },
    {
      id: "opencode",
      name: "OpenCode (~/.config/opencode/skills/)",
      skillsDir: path.join(home, ".config/opencode/skills")
    },
    {
      id: "workspace",
      name: "Local Project Workspace (.agents/skills/)",
      skillsDir: path.join(cwd, ".agents/skills")
    }
  ];

  for (const target of targets) {
    if (!enabledHosts.has(target.id)) continue;
    if (target.id === "claude" && !hostSignals.claudeCodeDetected) continue;
    try {
      const destSkill = path.join(target.skillsDir, "nyerast");
      copyRecursiveSync(skillSource, destSkill);
      console.log("  [INSTALLED] " + target.name);
    } catch (err) {
      hadErrors = true;
      console.error("  [SKIP] " + target.name + ": " + err.message);
    }
  }

  if (enabledHosts.has("opencode")) {
    const opencodeConfigPath = path.join(home, ".config/opencode/opencode.jsonc");
    try {
      updateOpenCodeJsonc(opencodeConfigPath, (raw, parsed) => {
        const existingPaths = parsed.skills && Array.isArray(parsed.skills.paths) ? parsed.skills.paths : [];
        const skillPaths = new Set(existingPaths);
        skillPaths.add(path.join(home, ".agents/skills"));
        skillPaths.add(path.join(home, ".config/opencode/skills"));
        let nextText = raw;
        if (!parsed["$schema"]) {
          nextText = setJsoncPath(nextText, ["$schema"], "https://opencode.ai/config.json");
        }
        nextText = setJsoncPath(nextText, ["command", "nyerast"], {
          description: "Academic Document & Thesis Generator (Typst PDF + OpenXML DOCX)",
          template: "Use the nyerast skill to draft, audit, or compile this academic document: $ARGUMENTS"
        });
        nextText = setJsoncPath(nextText, ["skills", "paths"], Array.from(skillPaths));
        return nextText;
      });
      console.log("  [OPENCODE] Registered /nyerast command -> ~/.config/opencode/opencode.jsonc");
    } catch (err) {
      hadErrors = true;
      console.error("  [OPENCODE SKIP] " + err.message);
    }
  }

  if (enabledHosts.has("kiro")) {
    const kiroAgentsDir = path.join(home, ".kiro/agents");
    try {
      if (!fs.existsSync(kiroAgentsDir)) {
        fs.mkdirSync(kiroAgentsDir, { recursive: true });
      }
      const kiroPrompt = [
        "You are an expert academic writing assistant powered by Nyerast and Native MCP Tools.",
        "",
        "CRITICAL INSTRUCTION: Do not write raw Typst files from scratch or import external @preview packages.",
        "",
        "Always follow the Modular Markdown Architecture:",
        "1. Scaffolding: Use MCP tool nyerast_init or run npx nyerast init.",
        "2. Metadata: Edit metadata.yml to set title, author, institution, faculty, department, year, and preset.",
        "3. Content: Write chapters in pure Markdown inside chapters/.",
        "4. Citations: Use MCP tool nyerast_citations to search DOIs on Crossref, add BibTeX entries to references.bib, and cite using [@citekey].",
        "5. Audit: Use MCP tool nyerast_doctor to audit document health.",
        "6. Compilation: Use MCP tool nyerast_build or run nyerast build to compile both PDF and Word DOCX."
      ].join("\n");

      const kiroConfig = {
        name: "nyerast",
        description: "Academic Document & Thesis Generator with Native MCP Tools",
        prompt: kiroPrompt,
        tools: ["read", "write", "shell", "grep", "glob"],
        allowedTools: ["read", "write", "shell", "grep", "glob"]
      };
      fs.writeFileSync(
        path.join(kiroAgentsDir, "nyerast.json"),
        JSON.stringify(kiroConfig, null, 2),
        "utf8"
      );
      console.log('  [KIRO AGENT] Registered agent "nyerast" -> ~/.kiro/agents/');
    } catch (err) {
      hadErrors = true;
      console.error("  [KIRO SKIP] " + err.message);
    }
  }

  const workflowDestinations = [
    { id: "agents", dir: path.join(home, ".agents/workflows") },
    { id: "workspace", dir: path.join(cwd, ".agents/workflows") },
    { id: "claude", dir: path.join(home, ".claude/commands") }
  ];

  if (fs.existsSync(workflowSource)) {
    for (const dest of workflowDestinations) {
      if (!enabledHosts.has(dest.id)) continue;
      if (dest.id === "claude" && !hostSignals.claudeCodeDetected) continue;
      try {
        if (!fs.existsSync(dest.dir)) {
          fs.mkdirSync(dest.dir, { recursive: true });
        }
        fs.copyFileSync(workflowSource, path.join(dest.dir, "nyerast.md"));
        console.log("  [SLASH COMMAND] /nyerast -> " + dest.dir);
      } catch (err) {
        hadErrors = true;
        console.error("  [SLASH COMMAND SKIP] " + dest.dir + ": " + err.message);
      }
    }
  }

  const mcpErrors = registerMcpServers(packageRoot, home, enabledHosts, hostSignals, options);
  if (mcpErrors) hadErrors = true;

  console.log("\n==========================================================");
  console.log(hadErrors
    ? "Sync finished with errors. Review messages above."
    : "Sync complete. Nyerast skills and MCP server registered.");
  console.log("==========================================================\n");
  return { exitCode: hadErrors ? 1 : 0 };
}

module.exports = { run, syncInternalResources, buildMcpServerEntry, detectEnabledHosts, upsertCodexTomlMcpServer, KNOWN_HOSTS };
