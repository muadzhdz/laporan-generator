"use strict";

const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { PACKAGE_ROOT, LEGACY_COMPAT_OUTPUTS, resolveTargetDir, resolveOutputName } = require("./build");

const LEGACY_COMPAT_PDFS = LEGACY_COMPAT_OUTPUTS.filter((name) => name.endsWith(".pdf"));

function resolvePdfPath(options = {}) {
  const cwd = options.cwd || process.cwd();
  const targetDir = resolveTargetDir(options.targetArg || null, cwd);
  const outputName = resolveOutputName(targetDir);
  const candidates = Array.from(new Set([outputName + ".pdf", "Document.pdf", ...LEGACY_COMPAT_PDFS]));

  for (const name of candidates) {
    const primary = path.join(targetDir, name);
    if (fs.existsSync(primary)) return primary;
  }
  if (!options.targetArg && path.resolve(cwd) === path.resolve(PACKAGE_ROOT)) {
    for (const name of candidates) {
      const fallback = path.join(PACKAGE_ROOT, "templates/default", name);
      if (fs.existsSync(fallback)) return fallback;
    }
  }
  return null;
}

function commandExists(command, env = process.env) {
  const probe = process.platform === "win32" ? "where" : "which";
  const res = spawnSync(probe, [command], {
    env,
    stdio: "ignore",
    windowsHide: true
  });
  return !res.error && res.status === 0;
}

function resolveViewerCommand(pdfPath, platform = process.platform) {
  if (platform === "win32") {
    return {
      cmd: "powershell",
      args: ["-NoProfile", "-NonInteractive", "-Command", "Start-Process -LiteralPath $env:NYERAST_VIEW_PDF"],
      env: { NYERAST_VIEW_PDF: pdfPath }
    };
  }
  if (platform === "darwin") {
    return { cmd: "open", args: [pdfPath] };
  }
  return { cmd: "xdg-open", args: [pdfPath] };
}

function runView(options = {}) {
  const silent = Boolean(options.silent);
  let pdfPath;
  try {
    pdfPath = resolvePdfPath(options);
  } catch (err) {
    const message = "Error: " + err.message;
    if (!silent) console.error(message);
    return { exitCode: 1, error: message };
  }

  if (!pdfPath) {
    const message = "Error: Compiled PDF not found. Run 'nyerast build' first.";
    if (!silent) console.error(message);
    return { exitCode: 1, error: message };
  }

  if (options.dryRun) {
    return { exitCode: 0, pdfPath };
  }

  const viewer = options.viewer || resolveViewerCommand(pdfPath);
  const env = Object.assign({}, options.env || process.env, viewer.env || {});
  if (!commandExists(viewer.cmd, env)) {
    const message = "Error: PDF viewer command '" + viewer.cmd + "' not found on PATH (file at: " + pdfPath + ")";
    if (!silent) console.error(message);
    return { exitCode: 1, error: message, pdfPath };
  }

  const child = spawn(viewer.cmd, viewer.args, {
    env,
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.on("error", (err) => {
    if (!silent) {
      console.error("Error opening PDF viewer: " + err.message + " (file at: " + pdfPath + ")");
    }
  });
  child.unref();
  if (!silent) console.log("Opening PDF: " + pdfPath);
  return { exitCode: 0, pdfPath };
}

module.exports = { resolvePdfPath, commandExists, resolveViewerCommand, runView };
