"use strict";

const fs = require("fs");
const path = require("path");
const { PACKAGE_ROOT, resolveTargetDir } = require("./build");

function runClean(options = {}) {
  const cwd = options.cwd || process.cwd();
  const targetDir = resolveTargetDir(options.targetArg || null, cwd);
  const silent = Boolean(options.silent);
  const artifacts = ["Laporan.pdf", "Laporan.docx", "Laporan.html"];
  const dirsToClean = [targetDir];
  if (cwd === PACKAGE_ROOT) {
    dirsToClean.push(path.join(PACKAGE_ROOT, "templates/default"));
  }

  const removed = [];
  for (const dir of dirsToClean) {
    for (const fileName of artifacts) {
      const target = path.join(dir, fileName);
      if (fs.existsSync(target)) {
        fs.rmSync(target, { force: true });
        removed.push(target);
      }
    }
    const tmpDir = path.join(dir, "tmp");
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      removed.push(tmpDir);
    }
  }

  if (!silent) {
    console.log("Cleaned build artifacts (" + removed.length + " removed).");
  }
  return { exitCode: 0, removed };
}

module.exports = { runClean };
