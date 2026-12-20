"use strict";

const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { PACKAGE_ROOT, resolveTargetDir } = require("./build");

function resolvePdfPath(options = {}) {
  const cwd = options.cwd || process.cwd();
  const targetDir = resolveTargetDir(options.targetArg || null, cwd);
  const primary = path.join(targetDir, "Laporan.pdf");
  if (fs.existsSync(primary)) return primary;
  if (cwd === PACKAGE_ROOT) {
    const fallback = path.join(PACKAGE_ROOT, "templates/default/Laporan.pdf");
    if (fs.existsSync(fallback)) return fallback;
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
    return { cmd: "cmd", args: ["/c", "start", "", pdfPath] };
  }
  if (platform === "darwin") {
    return { cmd: "open", args: [pdfPath] };
  }
  return { cmd: "xdg-open", args: [pdfPath] };
}

function runView(options = {}) {
  const silent = Boolean(options.silent);
  const pdfPath = resolvePdfPath(options);
  if (!pdfPath) {
    const message = "Error: Laporan.pdf not found. Run 'nyerast build' first.";
    if (!silent) console.error(message);
    return { exitCode: 1, error: message };
  }

  if (options.dryRun) {
    return { exitCode: 0, pdfPath };
  }

  const viewer = options.viewer || resolveViewerCommand(pdfPath);
  const env = options.env || process.env;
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
