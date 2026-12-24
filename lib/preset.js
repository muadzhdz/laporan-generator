"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { PACKAGE_ROOT, extractYamlScalar, getPythonCommand, resolveTargetDir, isSafePresetId } = require("./build");

function normalizePresetId(presetId) {
  if (!presetId) return null;
  const cleanId = String(presetId).replace(/\.ya?ml$/i, "").trim();
  return isSafePresetId(cleanId) ? cleanId : null;
}

function findPresetFile(presetId, targetDir) {
  const cleanId = normalizePresetId(presetId);
  if (!cleanId) return null;
  const candidates = [
    path.join(targetDir, "presets", cleanId + ".yml"),
    path.join(PACKAGE_ROOT, "presets", cleanId + ".yml")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function listPresets(targetDir = process.cwd()) {
  const dirs = [path.join(targetDir, "presets"), path.join(PACKAGE_ROOT, "presets")];
  const seen = new Set();
  const presets = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".yml")).sort();
    for (const file of files) {
      const id = file.slice(0, -4);
      if (seen.has(id)) continue;
      seen.add(id);
      const fullPath = path.join(dir, file);
      presets.push({
        id,
        name: extractYamlScalar("name", fullPath) || id,
        description: extractYamlScalar("description", fullPath) || "",
        filePath: fullPath
      });
    }
  }
  return presets;
}

function formatLineDiff(leftLabel, leftText, rightLabel, rightText) {
  const leftLines = leftText.split(/\r?\n/);
  const rightLines = rightText.split(/\r?\n/);
  const leftSet = new Set(leftLines);
  const rightSet = new Set(rightLines);
  const out = ["--- " + leftLabel, "+++ " + rightLabel];
  for (const line of leftLines) {
    if (!rightSet.has(line)) out.push("- " + line);
  }
  for (const line of rightLines) {
    if (!leftSet.has(line)) out.push("+ " + line);
  }
  if (out.length === 2) {
    out.push("(no differences)");
  }
  return out.join("\n");
}

function applyPresetToMetadata(metaPath, presetId) {
  const cleanId = normalizePresetId(presetId);
  if (!cleanId) {
    throw new Error("Invalid preset ID: " + presetId);
  }
  const content = fs.readFileSync(metaPath, "utf8");
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  let updated;
  if (/^preset:/m.test(content)) {
    updated = content.replace(/^preset:[^\r\n]*/m, () => 'preset: "' + cleanId + '"');
  } else if (/^margin_preset:/m.test(content)) {
    updated = content.replace(/^margin_preset:[^\r\n]*/m, () => 'preset: "' + cleanId + '"');
  } else if (/^\.\.\.[ \t]*$/m.test(content)) {
    updated = content.replace(/^\.\.\.[ \t]*$/m, () => 'preset: "' + cleanId + '"' + eol + "...");
  } else {
    const suffix = content.endsWith("\n") ? "" : eol;
    updated = content + suffix + 'preset: "' + cleanId + '"' + eol;
  }
  fs.writeFileSync(metaPath, updated, "utf8");
}

function runPreset(argv = [], options = {}) {
  const cwd = options.cwd || process.cwd();
  const targetDir = resolveTargetDir(null, cwd);
  const silent = Boolean(options.silent);
  const subcmd = argv[0] || "list";
  const emit = (text) => {
    if (!silent) console.log(text);
    return text;
  };
  const emitErr = (text) => {
    if (!silent) console.error(text);
    return text;
  };

  if (subcmd === "-h" || subcmd === "--help" || subcmd === "help") {
    return {
      exitCode: 0,
      output: emit("Usage: nyerast preset [list | show <id> | apply <id> | diff <id1> [id2] | validate [id] | scan <pdf>]")
    };
  }

  if (subcmd === "list") {
    const presets = listPresets(targetDir);
    const lines = ["Available academic presets:", ""];
    for (const p of presets) {
      lines.push("  * " + p.id + " - " + p.name);
      if (p.description) lines.push("    " + p.description);
    }
    lines.push("");
    lines.push("Related commands: nyerast preset show <id> | apply <id> | diff <id1> [id2] | validate [id] | scan <pdf>");
    return { exitCode: 0, output: emit(lines.join("\n")) };
  }

  if (subcmd === "show") {
    const id = argv[1];
    if (!id) {
      return { exitCode: 1, output: emitErr("Error: Specify a preset ID. Example: nyerast preset show itb-ta") };
    }
    const presetFile = findPresetFile(id, targetDir);
    if (!presetFile) {
      return { exitCode: 1, output: emitErr("Error: Preset '" + id + "' not found.") };
    }
    const body = "Preset configuration: " + id + "\n" + "-".repeat(56) + "\n" + fs.readFileSync(presetFile, "utf8");
    return { exitCode: 0, output: emit(body) };
  }

  if (subcmd === "apply") {
    const rawId = argv[1];
    if (!rawId) {
      return { exitCode: 1, output: emitErr("Error: Specify a preset ID. Example: nyerast preset apply itb-ta") };
    }
    const cleanId = normalizePresetId(rawId);
    const presetFile = cleanId ? findPresetFile(cleanId, targetDir) : null;
    if (!presetFile) {
      return { exitCode: 1, output: emitErr("Error: Preset '" + rawId + "' not found.") };
    }
    let metaPath = path.join(cwd, "metadata.yml");
    if (!fs.existsSync(metaPath) && cwd === PACKAGE_ROOT && fs.existsSync(path.join(PACKAGE_ROOT, "templates/default/metadata.yml"))) {
      metaPath = path.join(PACKAGE_ROOT, "templates/default/metadata.yml");
    }
    if (!fs.existsSync(metaPath)) {
      return { exitCode: 1, output: emitErr("Error: metadata.yml not found. Run 'nyerast init' first.") };
    }
    applyPresetToMetadata(metaPath, cleanId);
    return { exitCode: 0, output: emit("Applied preset '" + cleanId + "' to " + metaPath) };
  }

  if (subcmd === "diff") {
    const p1 = argv[1];
    const p2 = argv[2];
    if (!p1) {
      return { exitCode: 1, output: emitErr("Error: Specify at least one preset ID. Example: nyerast preset diff itb-ta ui-skripsi") };
    }
    const p1File = findPresetFile(p1, targetDir);
    if (!p1File) {
      return { exitCode: 1, output: emitErr("Error: Preset '" + p1 + "' not found.") };
    }
    if (p2) {
      const p2File = findPresetFile(p2, targetDir);
      if (!p2File) {
        return { exitCode: 1, output: emitErr("Error: Preset '" + p2 + "' not found.") };
      }
      const diffText = formatLineDiff(p1, fs.readFileSync(p1File, "utf8"), p2, fs.readFileSync(p2File, "utf8"));
      return { exitCode: 0, output: emit(diffText) };
    }
    const metaPath = path.join(targetDir, "metadata.yml");
    const active = extractYamlScalar("preset|margin_preset", metaPath) || "standard";
    const activeFile = findPresetFile(active, targetDir);
    if (!activeFile) {
      return { exitCode: 1, output: emitErr("Error: Active preset '" + active + "' not found.") };
    }
    const diffText = formatLineDiff(active, fs.readFileSync(activeFile, "utf8"), p1, fs.readFileSync(p1File, "utf8"));
    return { exitCode: 0, output: emit(diffText) };
  }

  if (subcmd === "validate") {
    const pyCmd = getPythonCommand();
    const validator = path.join(PACKAGE_ROOT, "scripts", "validate-preset.py");
    const targetArg = argv[1];
    let pyArgs;
    if (targetArg && targetArg !== "--all") {
      const resolvedPreset = findPresetFile(targetArg, targetDir) || path.resolve(cwd, targetArg);
      pyArgs = [validator, resolvedPreset];
    } else {
      pyArgs = [validator, "--all"];
    }
    const proc = spawnSync(pyCmd, pyArgs, {
      cwd: PACKAGE_ROOT,
      encoding: "utf8",
      env: Object.assign({}, process.env, { PYTHONUTF8: "1" }),
      stdio: silent ? "pipe" : "inherit",
      windowsHide: true
    });
    const code = proc.error ? 1 : (Number.isInteger(proc.status) ? proc.status : 1);
    const out = silent ? ((proc.stdout || "") + (proc.stderr || "")).trim() : "";
    return { exitCode: code, output: out };
  }

  if (subcmd === "scan") {
    const pdfArg = argv[1];
    if (!pdfArg) {
      return { exitCode: 1, output: emitErr("Error: Specify a PDF guideline path. Example: nyerast preset scan guideline.pdf") };
    }
    const resolvedPdf = path.resolve(cwd, pdfArg);
    if (!fs.existsSync(resolvedPdf)) {
      return { exitCode: 1, output: emitErr("Error: File '" + pdfArg + "' not found.") };
    }
    const pyCmd = getPythonCommand();
    const scanner = path.join(PACKAGE_ROOT, "scripts", "scan-preset.py");
    const proc = spawnSync(pyCmd, [scanner, resolvedPdf, ...argv.slice(2)], {
      cwd,
      encoding: "utf8",
      env: Object.assign({}, process.env, { PYTHONUTF8: "1" }),
      stdio: silent ? "pipe" : "inherit",
      windowsHide: true
    });
    const code = proc.error ? 1 : (Number.isInteger(proc.status) ? proc.status : 1);
    const out = silent ? ((proc.stdout || "") + (proc.stderr || "")).trim() : "";
    return { exitCode: code, output: out };
  }

  return {
    exitCode: 1,
    output: emitErr("Unknown preset subcommand: " + subcmd + "\nUsage: nyerast preset [list | show <id> | apply <id> | diff <id1> [id2] | validate [id] | scan <pdf>]")
  };
}

module.exports = {
  findPresetFile,
  listPresets,
  applyPresetToMetadata,
  formatLineDiff,
  runPreset
};
