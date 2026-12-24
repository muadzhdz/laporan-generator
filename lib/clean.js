"use strict";

const fs = require("fs");
const path = require("path");
const { PACKAGE_ROOT, LEGACY_COMPAT_OUTPUTS, resolveTargetDir, resolveOutputName } = require("./build");

function runClean(options = {}) {
  const cwd = options.cwd || process.cwd();
  const targetDir = resolveTargetDir(options.targetArg || null, cwd);
  const silent = Boolean(options.silent);

  let outputName;
  try {
    outputName = resolveOutputName(targetDir);
  } catch (err) {
    if (!silent) console.error("Error: " + err.message);
    return { exitCode: 1, error: err.message, removed: [] };
  }

  const artifacts = Array.from(new Set([
    outputName + ".pdf",
    outputName + ".docx",
    outputName + ".html",
    "Document.pdf",
    "Document.docx",
    "Document.html",
    ...LEGACY_COMPAT_OUTPUTS
  ]));
  const dirsToClean = [targetDir];
  if (!options.targetArg && path.resolve(cwd) === path.resolve(PACKAGE_ROOT)) {
    dirsToClean.push(path.join(PACKAGE_ROOT, "templates/default"));
  }
  const uniqueDirs = Array.from(new Set(dirsToClean.map((d) => path.resolve(d))));

  const removed = [];
  for (const dir of uniqueDirs) {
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

module.exports = { LEGACY_COMPAT_OUTPUTS, runClean };
