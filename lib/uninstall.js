"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");

function pathExistsNoFollow(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch (err) {
    if (err && err.code === "ENOENT") return false;
    return false;
  }
}

function getClaudeDesktopConfigPath(home, platform = process.platform, env = process.env) {
  if (platform === "darwin") {
    return path.join(home, "Library/Application Support/Claude/claude_desktop_config.json");
  }
  if (platform === "win32") {
    return path.join(env.APPDATA || path.join(home, "AppData/Roaming"), "Claude/claude_desktop_config.json");
  }
  return path.join(home, ".config/Claude/claude_desktop_config.json");
}

function removeRecursiveSync(targetPath) {
  try {
    const stats = fs.lstatSync(targetPath);
    if (stats.isSymbolicLink() || !stats.isDirectory()) {
      fs.unlinkSync(targetPath);
      return true;
    }
    fs.rmSync(targetPath, { recursive: true, force: true });
    return true;
  } catch (err) {
    if (err && err.code !== "ENOENT") {
      console.warn("  [WARN] Could not remove " + targetPath + ": " + err.message);
      return false;
    }
    return true;
  }
}

function parseTomlTableHeader(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith("[")) return null;
  let i = 1;
  let isArrayTable = false;
  if (trimmed[i] === "[") {
    isArrayTable = true;
    i++;
  }
  const segments = [];
  while (i < trimmed.length) {
    while (i < trimmed.length && /\s/.test(trimmed[i])) i++;
    if (trimmed[i] === '"' || trimmed[i] === "'") {
      const quote = trimmed[i++];
      let seg = "";
      let esc = false;
      let closed = false;
      while (i < trimmed.length) {
        const ch = trimmed[i++];
        if (quote === '"' && esc) {
          seg += ch;
          esc = false;
        } else if (quote === '"' && ch === "\\") {
          esc = true;
        } else if (ch === quote) {
          closed = true;
          break;
        } else {
          seg += ch;
        }
      }
      if (!closed) return null;
      segments.push(seg);
    } else {
      let seg = "";
      while (i < trimmed.length && /[A-Za-z0-9_-]/.test(trimmed[i])) {
        seg += trimmed[i++];
      }
      if (!seg) return null;
      segments.push(seg);
    }
    while (i < trimmed.length && /\s/.test(trimmed[i])) i++;
    if (trimmed[i] === ".") {
      i++;
      continue;
    }
    break;
  }
  const closing = isArrayTable ? "]]" : "]";
  if (trimmed.slice(i, i + closing.length) !== closing) return null;
  const rest = trimmed.slice(i + closing.length).trim();
  if (rest && !rest.startsWith("#")) return null;
  return segments;
}

function updateTomlScanState(line, state) {
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    const next3 = line.slice(i, i + 3);
    if (state.multiQuote) {
      if (state.multiQuote === '"""' && ch === "\\") {
        i += 2;
        continue;
      }
      if (next3 === state.multiQuote) {
        const q = state.multiQuote[0];
        let run = 3;
        while (run < 5 && line[i + run] === q) run++;
        state.multiQuote = null;
        i += run;
        continue;
      }
      i++;
      continue;
    }
    if (ch === "#") {
      break;
    }
    if (next3 === '"""' || next3 === "'''") {
      state.multiQuote = next3;
      i += 3;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      while (i < line.length) {
        if (q === '"' && line[i] === "\\") {
          i += 2;
          continue;
        }
        if (line[i] === q) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === "[") {
      state.arrayDepth++;
    } else if (ch === "]" && state.arrayDepth > 0) {
      state.arrayDepth--;
    }
    i++;
  }
}

function removeCodexTomlMcpServers(rawToml, keys) {
  const eol = rawToml.includes("\r\n") ? "\r\n" : "\n";
  const lines = rawToml.split(/\r?\n/);
  const keySet = new Set(keys);
  const state = { multiQuote: null, arrayDepth: 0 };

  const kept = [];
  let skipping = false;
  let removed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const atTopLevel = !state.multiQuote && state.arrayDepth === 0;
    const header = atTopLevel ? parseTomlTableHeader(line) : null;
    if (header) {
      if (header.length >= 2 && header[0] === "mcp_servers" && keySet.has(header[1])) {
        skipping = true;
        removed = true;
        while (kept.length > 0 && kept[kept.length - 1] === "") {
          kept.pop();
        }
        updateTomlScanState(line, state);
        continue;
      }
      if (skipping) {
        skipping = false;
        if (kept.length > 0 && kept[kept.length - 1] !== "") {
          kept.push("");
        }
        kept.push(line);
        updateTomlScanState(line, state);
        continue;
      }
    }
    updateTomlScanState(line, state);
    if (skipping) {
      continue;
    }
    kept.push(line);
  }
  if (!removed) {
    return { text: rawToml, removed: false };
  }
  const out = kept.join(eol).replace(/\s*$/, "");
  return { text: out ? out + eol : "", removed: true };
}

function skipJsoncTrivia(text, start, end = text.length) {
  let i = start;
  while (i < end) {
    const ch = text[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || (i === 0 && ch === "\uFEFF")) {
      i++;
    } else if (ch === "/" && text[i + 1] === "/") {
      i += 2;
      while (i < end && text[i] !== "\n") i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      i += 2;
      while (i + 1 < end && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i += 2;
    } else {
      break;
    }
  }
  return i;
}

function scanJsoncValueBounds(text, start, end = text.length) {
  const valStart = skipJsoncTrivia(text, start, end);
  if (valStart >= end) return { start: valStart, end: valStart };
  const first = text[valStart];
  if (first === '"') {
    let i = valStart + 1;
    let esc = false;
    while (i < end) {
      if (esc) esc = false;
      else if (text[i] === "\\") esc = true;
      else if (text[i] === '"') return { start: valStart, end: i + 1 };
      i++;
    }
    return { start: valStart, end };
  }
  if (first === "{" || first === "[") {
    const open = first;
    const close = first === "{" ? "}" : "]";
    let depth = 0;
    let inStr = false;
    let esc = false;
    let inLine = false;
    let inBlock = false;
    for (let i = valStart; i < end; i++) {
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
    return { start: valStart, end };
  }
  let i = valStart;
  while (i < end && !/[\s,}\]]/.test(text[i]) && !(text[i] === "/" && (text[i + 1] === "/" || text[i + 1] === "*"))) i++;
  return { start: valStart, end: i };
}

function findDirectJsoncProp(text, objStart, objEnd, keyName) {
  let i = objStart + 1;
  while (i < objEnd) {
    i = skipJsoncTrivia(text, i, objEnd);
    if (i >= objEnd || text[i] === "}") break;
    if (text[i] === ",") {
      i++;
      continue;
    }
    if (text[i] !== '"') break;
    const keySpan = scanJsoncValueBounds(text, i, objEnd);
    const parsedKey = JSON.parse(text.slice(keySpan.start, keySpan.end));
    const colonPos = skipJsoncTrivia(text, keySpan.end, objEnd);
    if (text[colonPos] !== ":") break;
    const valSpan = scanJsoncValueBounds(text, colonPos + 1, objEnd);
    if (parsedKey === keyName) {
      return { keyStart: keySpan.start, valStart: valSpan.start, valEnd: valSpan.end };
    }
    i = valSpan.end;
  }
  return null;
}

function findPreviousCommaInObject(text, objStart, keyStart) {
  let lastSig = -1;
  let i = objStart + 1;
  let depth = 0;
  let inStr = false;
  let esc = false;
  let inLine = false;
  let inBlock = false;
  while (i < keyStart) {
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
    if (ch === "{" || ch === "[") {
      depth++;
      lastSig = i;
    } else if (ch === "}" || ch === "]") {
      depth--;
      lastSig = i;
    } else if (!/\s/.test(ch)) {
      if (depth === 0) lastSig = i;
    }
    i++;
  }
  return lastSig !== -1 && text[lastSig] === "," ? lastSig : -1;
}

function removeJsoncNestedKeys(rawText, parentKey, childKeys) {
  let text = rawText;
  let removedAny = false;
  for (const childKey of childKeys) {
    const rootSpan = scanJsoncValueBounds(text, 0);
    if (text[rootSpan.start] !== "{") continue;
    const parentProp = findDirectJsoncProp(text, rootSpan.start, rootSpan.end - 1, parentKey);
    if (!parentProp || text[parentProp.valStart] !== "{") continue;
    const objStart = parentProp.valStart;
    const objEnd = parentProp.valEnd - 1;
    const childProp = findDirectJsoncProp(text, objStart, objEnd, childKey);
    if (!childProp) continue;

    let cutStart = childProp.keyStart;
    while (cutStart > objStart + 1 && (text[cutStart - 1] === " " || text[cutStart - 1] === "\t")) {
      cutStart--;
    }
    let cutEnd = childProp.valEnd;
    const afterVal = skipJsoncTrivia(text, cutEnd, objEnd);
    let removedTrailingComma = false;
    if (afterVal < objEnd && text[afterVal] === ",") {
      cutEnd = afterVal + 1;
      removedTrailingComma = true;
    }
    if (text[cutEnd] === "\r") cutEnd++;
    if (text[cutEnd] === "\n") cutEnd++;

    let candidate;
    if (!removedTrailingComma) {
      const prevComma = findPreviousCommaInObject(text, objStart, childProp.keyStart);
      if (prevComma !== -1) {
        candidate = text.slice(0, prevComma) + text.slice(prevComma + 1, cutStart) + text.slice(cutEnd);
      } else {
        candidate = text.slice(0, cutStart) + text.slice(cutEnd);
      }
    } else {
      candidate = text.slice(0, cutStart) + text.slice(cutEnd);
    }
    parseJsonc(candidate);
    text = candidate;
    removedAny = true;
  }
  return { text, removed: removedAny };
}

function stripJsoncComments(content) {
  let out = "";
  let inString = false;
  let escapeNext = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];
    if (inString) {
      out += ch;
      if (escapeNext) {
        escapeNext = false;
      } else if (ch === "\\") {
        escapeNext = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < content.length && content[i] !== "\n") i++;
      if (i < content.length) out += "\n";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i + 1 < content.length && !(content[i] === "*" && content[i + 1] === "/")) i++;
      i++;
      continue;
    }
    out += ch;
  }
  return out;
}

function stripJsoncTrailingCommas(content) {
  let out = "";
  let inString = false;
  let escapeNext = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inString) {
      out += ch;
      if (escapeNext) {
        escapeNext = false;
      } else if (ch === "\\") {
        escapeNext = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < content.length && /\s/.test(content[j])) j++;
      if (content[j] === "}" || content[j] === "]") {
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function parseJsonc(content) {
  const cleanContent = String(content || "").replace(/^\uFEFF/, "");
  const withoutComments = stripJsoncComments(cleanContent);
  const withoutTrailingCommas = stripJsoncTrailingCommas(withoutComments).trim();
  return JSON.parse(withoutTrailingCommas);
}

const KNOWN_KEYS = ["nyerast", "laporan", "laporan-generator"];

function run(argv = [], options = {}) {
  if (argv.includes("-h") || argv.includes("--help") || argv.includes("help")) {
    console.log("Usage: nyerast uninstall");
    console.log("Removes Nyerast (and legacy laporan) skills, workflows, and MCP server registrations.");
    return { exitCode: 0 };
  }
  if (argv.length > 0) {
    console.error("Unknown argument for uninstall: " + argv[0]);
    console.error("Usage: nyerast uninstall");
    return { exitCode: 1 };
  }

  const home = options.homeDir || os.homedir();
  let hadErrors = false;

  console.log("\n==========================================================");
  console.log("   NYERAST - AI AGENT SKILLS & MCP UNINSTALL");
  console.log("==========================================================\n");

  const skillRoots = [
    path.join(home, ".agents/skills"),
    path.join(home, ".gemini/config/skills"),
    path.join(home, ".claude/skills"),
    path.join(home, ".codex/skills"),
    path.join(home, ".grok/skills"),
    path.join(home, ".config/opencode/skills")
  ];

  for (const root of skillRoots) {
    for (const key of KNOWN_KEYS) {
      const sDir = path.join(root, key);
      if (pathExistsNoFollow(sDir)) {
        if (removeRecursiveSync(sDir)) {
          console.log("  [REMOVED] Skill: " + sDir);
        } else {
          hadErrors = true;
        }
      }
    }
  }

  for (const key of KNOWN_KEYS) {
    const kAgent = path.join(home, ".kiro/agents", key + ".json");
    if (pathExistsNoFollow(kAgent)) {
      if (removeRecursiveSync(kAgent)) {
        console.log("  [REMOVED] Kiro Agent: " + kAgent);
      } else {
        hadErrors = true;
      }
    }
  }

  const workflowRoots = [
    path.join(home, ".agents/workflows"),
    path.join(home, ".claude/commands")
  ];
  for (const wRoot of workflowRoots) {
    for (const key of KNOWN_KEYS) {
      const wFile = path.join(wRoot, key + ".md");
      if (pathExistsNoFollow(wFile)) {
        if (removeRecursiveSync(wFile)) {
          console.log("  [REMOVED] Command / Workflow: " + wFile);
        } else {
          hadErrors = true;
        }
      }
    }
  }

  const opencodeConfigPath = path.join(home, ".config/opencode/opencode.jsonc");
  if (fs.existsSync(opencodeConfigPath)) {
    try {
      const raw = fs.readFileSync(opencodeConfigPath, "utf8");
      parseJsonc(raw);
      const afterCmd = removeJsoncNestedKeys(raw, "command", KNOWN_KEYS);
      const afterMcp = removeJsoncNestedKeys(afterCmd.text, "mcpServers", KNOWN_KEYS);
      if (afterCmd.removed || afterMcp.removed) {
        fs.writeFileSync(opencodeConfigPath, afterMcp.text, "utf8");
        console.log("  [CLEANED] OpenCode config (~/.config/opencode/opencode.jsonc)");
      }
    } catch (err) {
      hadErrors = true;
      console.error("  [OPENCODE CLEAN ERROR] " + err.message);
    }
  }

  const codexConfigPath = path.join(home, ".codex/config.toml");
  if (fs.existsSync(codexConfigPath)) {
    try {
      const raw = fs.readFileSync(codexConfigPath, "utf8");
      const cleaned = removeCodexTomlMcpServers(raw, KNOWN_KEYS);
      if (cleaned.removed) {
        fs.writeFileSync(codexConfigPath, cleaned.text, "utf8");
        console.log("  [CLEANED MCP] Removed Nyerast/legacy server entries from: " + codexConfigPath);
      }
    } catch (err) {
      hadErrors = true;
      console.error("  [CODEX CLEAN ERROR] " + err.message);
    }
  }

  const mcpConfigs = Array.from(new Set([
    path.join(home, ".gemini/config/mcp_config.json"),
    path.join(home, ".claude.json"),
    getClaudeDesktopConfigPath(home, options.platform, options.env)
  ]));
  for (const mcpFile of mcpConfigs) {
    if (fs.existsSync(mcpFile)) {
      try {
        const raw = fs.readFileSync(mcpFile, "utf8");
        const data = JSON.parse(raw);
        let removedAny = false;
        if (data && data.mcpServers && typeof data.mcpServers === "object" && !Array.isArray(data.mcpServers)) {
          for (const key of KNOWN_KEYS) {
            if (Object.prototype.hasOwnProperty.call(data.mcpServers, key)) {
              delete data.mcpServers[key];
              removedAny = true;
            }
          }
        }
        if (removedAny) {
          fs.writeFileSync(mcpFile, JSON.stringify(data, null, 2), "utf8");
          console.log("  [CLEANED MCP] Removed Nyerast/legacy server entries from: " + mcpFile);
        }
      } catch (err) {
        hadErrors = true;
        console.error("  [MCP CLEAN ERROR] " + mcpFile + ": " + err.message);
      }
    }
  }

  console.log("\n==========================================================");
  console.log(hadErrors
    ? "Uninstall finished with errors. Review messages above."
    : "Uninstall complete. All Nyerast and legacy AI integrations were removed.");
  console.log("==========================================================\n");
  return { exitCode: hadErrors ? 1 : 0 };
}

module.exports = {
  run,
  removeRecursiveSync,
  pathExistsNoFollow,
  getClaudeDesktopConfigPath,
  parseJsonc,
  parseTomlTableHeader,
  updateTomlScanState,
  removeCodexTomlMcpServers,
  removeJsoncNestedKeys
};
