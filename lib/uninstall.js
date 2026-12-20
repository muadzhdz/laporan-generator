"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");

function removeRecursiveSync(targetPath) {
  if (!fs.existsSync(targetPath)) return;
  try {
    const stats = fs.statSync(targetPath);
    if (stats.isDirectory()) {
      fs.readdirSync(targetPath).forEach((child) => {
        removeRecursiveSync(path.join(targetPath, child));
      });
      fs.rmdirSync(targetPath);
    } else {
      fs.unlinkSync(targetPath);
    }
  } catch (err) {
    if (err && err.code !== "ENOENT") {
      console.warn("  [WARN] Could not remove " + targetPath + ": " + err.message);
    }
  }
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
      const opencodeConfig = parseJsonc(raw);
      let modified = false;

      if (opencodeConfig.command) {
        let cmdModified = false;
        for (const key of KNOWN_KEYS) {
          if (opencodeConfig.command[key]) {
            delete opencodeConfig.command[key];
            cmdModified = true;
          }
        }
        if (cmdModified) {
          modified = true;
          if (Object.keys(opencodeConfig.command).length === 0) {
            delete opencodeConfig.command;
          }
        }
      }

      if (opencodeConfig.mcpServers) {
        let mcpModified = false;
        for (const key of KNOWN_KEYS) {
          if (opencodeConfig.mcpServers[key]) {
            delete opencodeConfig.mcpServers[key];
            mcpModified = true;
          }
        }
        if (mcpModified) {
          modified = true;
          if (Object.keys(opencodeConfig.mcpServers).length === 0) {
            delete opencodeConfig.mcpServers;
          }
        }
      }

      if (modified) {
        fs.writeFileSync(opencodeConfigPath, JSON.stringify(opencodeConfig, null, 2), "utf8");
        console.log("  [CLEANED] OpenCode config (~/.config/opencode/opencode.jsonc)");
      }
    } catch (err) {
      console.log("  [OPENCODE CLEAN ERROR] " + err.message);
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

module.exports = { run, removeRecursiveSync, parseJsonc };
