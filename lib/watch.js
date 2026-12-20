"use strict";

const fs = require("fs");
const path = require("path");
const { buildPdf, resolveTargetDir, resolveOutputName } = require("./build");

function shouldIgnoreWatchPath(filePath) {
  if (!filePath) return true;
  const normalized = String(filePath).replace(/\\/g, "/");
  const segments = normalized.split("/");
  if (segments.includes(".git") || segments.includes("tmp") || segments.includes("node_modules")) {
    return true;
  }
  const base = path.basename(normalized);
  if (
    base === "Document.pdf" ||
    base === "Document.docx" ||
    base === "Document.html" ||
    base === "Laporan.pdf" ||
    base === "Laporan.docx" ||
    base === "Laporan.html"
  ) {
    return true;
  }
  if (/\.(pdf|docx|html|tmp|bak|swp)$/i.test(base)) {
    return true;
  }
  return false;
}

function runWatch(argv = [], options = {}) {
  const targetArg = argv.find((arg) => !arg.startsWith("-")) || null;
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  resolveOutputName(targetDir);
  const debounceMs = options.debounceMs || 350;
  const watchDirs = [targetDir];
  for (const sub of ["chapters", "gambar"]) {
    const subPath = path.join(targetDir, sub);
    if (fs.existsSync(subPath)) {
      watchDirs.push(subPath);
    }
  }

  let timer = null;
  let building = false;
  const triggerBuild = (changedName) => {
    if (shouldIgnoreWatchPath(changedName)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (building) return;
      building = true;
      console.log("Change detected (" + changedName + "). Rebuilding PDF...");
      try {
        buildPdf(targetDir);
      } catch (err) {
        console.error("Watch rebuild failed: " + err.message);
      } finally {
        building = false;
      }
    }, debounceMs);
  };

  console.log("Watching " + targetDir + " for changes... (Ctrl+C to stop)");
  const watchers = watchDirs.map((dir) =>
    fs.watch(dir, (_eventType, filename) => {
      if (filename) triggerBuild(filename);
    })
  );

  process.on("SIGINT", () => {
    for (const watcher of watchers) watcher.close();
    process.exit(0);
  });

  return { targetDir, watchers };
}

module.exports = { shouldIgnoreWatchPath, runWatch };
