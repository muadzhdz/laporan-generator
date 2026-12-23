"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");

function removeRecursiveSync(targetPath) {
  try {
    const stats = fs.lstatSync(targetPath);
    if (stats.isSymbolicLink() || !stats.isDirectory()) {
      fs.unlinkSync(targetPath);
      return;
    }
    fs.rmSync(targetPath, { recursive: true, force: true });
  } catch (err) {
    if (err && err.code !== "ENOENT") {
      console.warn("  [WARN] Could not remove " + targetPath + ": " + err.message);
    }
  }
}

function removeCodexTomlMcpServers(rawToml, keys) {
  const eol = rawToml.includes("\r\n") ? "\r\n" : "\n";
  const lines = rawToml.split(/\r?\n/);
  const escapedKeys = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const targetTableRx = new RegExp("^\\s*\\[mcp_servers\\.(?:" + escapedKeys + ")(?:\\.[^\\]]+)?\\]\\s*(?:#.*)?$");
  const anyTableRx = /^\s*\[(?:\[)?[^\]]+\](?:\])?\s*(?:#.*)?$/;

  const kept = [];
  let skipping = false;
  let removed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (targetTableRx.test(line)) {
      skipping = true;
      removed = true;
      while (kept.length > 0 && kept[kept.length - 1] === "") {
        kept.pop();
      }
      continue;
    }
    if (skipping) {
      if (anyTableRx.test(line)) {
        skipping = false;
        if (kept.length > 0 && kept[kept.length - 1] !== "") {
          kept.push("");
        }
        kept.push(line);
      }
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

function removeJsoncNestedKeys(rawText, parentKey, childKeys) {
  let text = rawText;
  let removedAny = false;
  for (const childKey of childKeys) {
    const escapedParent = parentKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const escapedChild = childKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parentRx = new RegExp('"' + escapedParent + '"\\s*:\\s*\\{');
    const parentMatch = parentRx.exec(text);
    if (!parentMatch) continue;
    const objStart = parentMatch.index + parentMatch[0].length - 1;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let inLine = false;
    let inBlock = false;
    let objEnd = -1;
    for (let i = objStart; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inLine) { if (ch === "\n") inLine = false; continue; }
      if (inBlock) { if (ch === "*" && next === "/") { inBlock = false; i++; } continue; }
      if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === "/" && next === "/") { inLine = true; i++; continue; }
      if (ch === "/" && next === "*") { inBlock = true; i++; continue; }
      if (ch === '"') { inStr = true; continue; }
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) { objEnd = i; break; }
      }
    }
    if (objEnd === -1) continue;
    const block = text.slice(objStart, objEnd + 1);
    const keyRx = new RegExp('([ \\t]*)"' + escapedChild + '"\\s*:\\s*\\{');
    const keyMatch = keyRx.exec(block);
    if (!keyMatch) continue;
    const valBraceStart = keyMatch.index + keyMatch[0].length - 1;
    depth = 0;
    inStr = false;
    esc = false;
    inLine = false;
    inBlock = false;
    let valBraceEnd = -1;
    for (let i = valBraceStart; i < block.length; i++) {
      const ch = block[i];
      const next = block[i + 1];
      if (inLine) { if (ch === "\n") inLine = false; continue; }
      if (inBlock) { if (ch === "*" && next === "/") { inBlock = false; i++; } continue; }
      if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === "/" && next === "/") { inLine = true; i++; continue; }
      if (ch === "/" && next === "*") { inBlock = true; i++; continue; }
      if (ch === '"') { inStr = true; continue; }
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) { valBraceEnd = i; break; }
      }
    }
    if (valBraceEnd === -1) continue;
    let cutStart = objStart + keyMatch.index;
    let cutEnd = objStart + valBraceEnd + 1;
    if (text[cutEnd] === ",") cutEnd++;
    if (text[cutEnd] === "\r") cutEnd++;
    if (text[cutEnd] === "\n") cutEnd++;
    const candidate = text.slice(0, cutStart) + text.slice(cutEnd);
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
  const withoutComments = stripJsoncComments(content);
  const withoutTrailingCommas = stripJsoncTrailingCommas(withoutComments).trim();
  return JSON.parse(withoutTrailingCommas);
}

const KNOWN_KEYS = ["nyerast", "laporan", "laporan-generator"];

function run(argv = [], options = {}) {
  const home = options.homeDir || os.homedir();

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
      if (fs.existsSync(sDir)) {
        removeRecursiveSync(sDir);
        console.log("  [REMOVED] Skill: " + sDir);
      }
    }
  }

  for (const key of KNOWN_KEYS) {
    const kAgent = path.join(home, ".kiro/agents", key + ".json");
    if (fs.existsSync(kAgent)) {
      removeRecursiveSync(kAgent);
      console.log("  [REMOVED] Kiro Agent: " + kAgent);
    }
  }

  const workflowRoots = [
    path.join(home, ".agents/workflows"),
    path.join(home, ".claude/commands")
  ];
  for (const wRoot of workflowRoots) {
    for (const key of KNOWN_KEYS) {
      const wFile = path.join(wRoot, key + ".md");
      if (fs.existsSync(wFile)) {
        removeRecursiveSync(wFile);
        console.log("  [REMOVED] Command / Workflow: " + wFile);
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
      console.log("  [OPENCODE CLEAN ERROR] " + err.message);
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
      console.log("  [CODEX CLEAN SKIP] " + err.message);
    }
  }

  const mcpConfigs = [
    path.join(home, ".gemini/config/mcp_config.json"),
    path.join(home, ".claude.json"),
    path.join(home, ".config/Claude/claude_desktop_config.json")
  ];
  for (const mcpFile of mcpConfigs) {
    if (fs.existsSync(mcpFile)) {
      try {
        const raw = fs.readFileSync(mcpFile, "utf8");
        const data = JSON.parse(raw);
        let removedAny = false;
        if (data.mcpServers) {
          for (const key of KNOWN_KEYS) {
            if (data.mcpServers[key]) {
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
        console.log("  [MCP CLEAN SKIP] " + mcpFile + ": " + err.message);
      }
    }
  }

  console.log("\n==========================================================");
  console.log("Uninstall complete. All Nyerast and legacy AI integrations were removed.");
  console.log("==========================================================\n");
}

module.exports = { run, removeRecursiveSync, parseJsonc, removeCodexTomlMcpServers, removeJsoncNestedKeys };
