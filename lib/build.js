"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const PACKAGE_ROOT = path.join(__dirname, "..");
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
const OUTPUT_LIMIT = 256 * 1024;

function getPythonCommand() {
  const candidates = process.platform === "win32" ? ["python", "python3"] : ["python3", "python"];
  for (const cmd of candidates) {
    const check = spawnSync(cmd, ["--version"], { stdio: "ignore", windowsHide: true });
    if (!check.error && check.status === 0) {
      return cmd;
    }
  }
  return candidates[0];
}

function getImageMagickCommand() {
  for (const cmd of ["magick", "convert"]) {
    const check = spawnSync(cmd, ["-version"], { stdio: "ignore", windowsHide: true });
    if (!check.error && check.status === 0) {
      return cmd;
    }
  }
  return null;
}

function resolveTargetDir(inputArg, cwd = process.cwd()) {
  if (inputArg) {
    return path.resolve(cwd, inputArg);
  }
  const resolvedCwd = path.resolve(cwd);
  if (fs.existsSync(path.join(resolvedCwd, "metadata.yml")) && fs.existsSync(path.join(resolvedCwd, "chapters"))) {
    return resolvedCwd;
  }
  const defaultTemplate = path.join(PACKAGE_ROOT, "templates/default");
  if (
    resolvedCwd === path.resolve(PACKAGE_ROOT) &&
    fs.existsSync(path.join(defaultTemplate, "metadata.yml")) &&
    fs.existsSync(path.join(defaultTemplate, "chapters"))
  ) {
    return defaultTemplate;
  }
  return resolvedCwd;
}

function stripInlineYamlComment(raw) {
  let inSingle = false;
  let inDouble = false;
  let result = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      result += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      result += ch;
      continue;
    }
    if (ch === "#" && !inSingle && !inDouble && (i === 0 || /\s/.test(raw[i - 1]))) {
      break;
    }
    result += ch;
  }
  return result.trim().replace(/^["']|["']$/g, "").trim();
}

function extractYamlScalar(keyPattern, filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return "";
  }
  const content = fs.readFileSync(filePath, "utf8").replace(/\r/g, "");
  const matcher = new RegExp("^\\s*(?:" + keyPattern + "):\\s*(.*)$");
  for (const rawLine of content.split("\n")) {
    const match = rawLine.match(matcher);
    if (match) {
      return stripInlineYamlComment(match[1]);
    }
  }
  return "";
}

function naturalCompare(a, b) {
  const partsA = String(a).split(/(\d+)/);
  const partsB = String(b).split(/(\d+)/);
  const maxLen = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < maxLen; i++) {
    const segA = partsA[i] || "";
    const segB = partsB[i] || "";
    if (segA === segB) continue;
    const numA = /^\d+$/.test(segA);
    const numB = /^\d+$/.test(segB);
    if (numA && numB) {
      const diff = Number(segA) - Number(segB);
      if (diff !== 0) return diff;
    }
    if (segA < segB) return -1;
    if (segA > segB) return 1;
  }
  return 0;
}

function collectInputFiles(sourceDir, docType) {
  const chaptersDir = path.join(sourceDir, "chapters");
  if (!fs.existsSync(chaptersDir) || !fs.statSync(chaptersDir).isDirectory()) {
    throw new Error("Directory chapters/ not found in " + sourceDir);
  }
  const entries = fs.readdirSync(chaptersDir).filter((name) => name.endsWith(".md"));
  if (docType === "journal") {
    const journalChapters = entries
      .filter((name) => name !== "cover.md")
      .sort(naturalCompare)
      .map((name) => path.join(chaptersDir, name));
    if (journalChapters.length === 0) {
      throw new Error("No markdown chapter files found in chapters/");
    }
    return journalChapters;
  }
  const thesisChapters = entries
    .filter((name) => /^bab.*\.md$/.test(name))
    .sort(naturalCompare)
    .map((name) => path.join(chaptersDir, name));
  if (thesisChapters.length === 0) {
    throw new Error("No bab*.md files found in chapters/");
  }
  const coverPath = path.join(sourceDir, "cover.md");
  return fs.existsSync(coverPath) ? [coverPath, ...thesisChapters] : thesisChapters;
}

function getFallbackDirs(targetDir) {
  return [
    targetDir,
    path.join(PACKAGE_ROOT, "templates/default"),
    PACKAGE_ROOT,
    path.join(os.homedir(), ".agents/skills/nyerast/resources"),
    path.join(os.homedir(), ".agents/skills/nyerast")
  ];
}

function copyAsset(asset, destDir, fallbackDirs) {
  for (const base of fallbackDirs) {
    const src = path.join(base, asset);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(destDir, asset), { recursive: true });
      return true;
    }
  }
  return false;
}

function findAssetPath(asset, fallbackDirs) {
  for (const base of fallbackDirs) {
    const candidate = path.join(base, asset);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function flattenPngAlpha(dirPath) {
  const imCmd = getImageMagickCommand();
  if (!imCmd || !fs.existsSync(dirPath)) return;
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && /\.png$/i.test(entry.name)) {
        spawnSync(imCmd, [fullPath, "-alpha", "off", fullPath], {
          stdio: "ignore",
          windowsHide: true
        });
      }
    }
  }
}

function resolveDocumentSettings(tmpDir) {
  const metaFile = path.join(tmpDir, "metadata.yml");
  const presetName = extractYamlScalar("preset|margin_preset", metaFile);
  const presetPath = presetName ? path.join(tmpDir, "presets", presetName + ".yml") : null;
  const standardPresetPath = path.join(tmpDir, "presets", "standard.yml");
  const presetArgs = [];
  let activePresetFile = null;
  if (presetPath && fs.existsSync(presetPath)) {
    presetArgs.push("--metadata-file=" + presetPath);
    activePresetFile = presetPath;
  } else if (fs.existsSync(standardPresetPath)) {
    presetArgs.push("--metadata-file=" + standardPresetPath);
    activePresetFile = standardPresetPath;
  }

  let docType = extractYamlScalar("doc_type", metaFile);
  if (!docType && activePresetFile) {
    docType = extractYamlScalar("doc_type", activePresetFile);
  }

  let requestedCsl = extractYamlScalar("csl|citation_style", metaFile);
  if (!requestedCsl && activePresetFile) {
    requestedCsl = extractYamlScalar("csl|citation_style", activePresetFile);
  }
  const cslFile = requestedCsl === "ieee" || requestedCsl === "ieee.csl" ? "ieee.csl" : "apa.csl";
  const topLevelDivision = docType === "journal" ? "section" : "chapter";

  return { presetName, presetArgs, docType, cslFile, topLevelDivision };
}

function prepareWorkspace(targetDir, tmpDir, mode) {
  const fallbackDirs = getFallbackDirs(targetDir);
  const sharedAssets = [
    "cover.md",
    "logo.jpg",
    "metadata.yml",
    "references.bib",
    "apa.csl",
    "ieee.csl",
    "presets"
  ];
  const modeAssets = mode === "pdf"
    ? ["template.typ"]
    : ["reference.docx", "docx.lua", "scripts"];

  for (const asset of [...sharedAssets, ...modeAssets]) {
    copyAsset(asset, tmpDir, fallbackDirs);
  }

  const settings = resolveDocumentSettings(tmpDir);
  const sourceInputs = collectInputFiles(targetDir, settings.docType);
  const stagedInputs = [];
  for (const filePath of sourceInputs) {
    const fileName = path.basename(filePath);
    const dest = path.join(tmpDir, fileName);
    if (fileName !== "cover.md" || !fs.existsSync(dest)) {
      fs.copyFileSync(filePath, dest);
    }
    stagedInputs.push(dest);
  }
  if (settings.docType !== "journal") {
    const coverInTmp = path.join(tmpDir, "cover.md");
    if (fs.existsSync(coverInTmp) && !stagedInputs.includes(coverInTmp)) {
      stagedInputs.unshift(coverInTmp);
    }
  }

  const gambarSrc = path.join(targetDir, "gambar");
  if (fs.existsSync(gambarSrc)) {
    const gambarDest = path.join(tmpDir, "gambar");
    fs.cpSync(gambarSrc, gambarDest, { recursive: true });
    if (mode === "pdf") {
      flattenPngAlpha(gambarDest);
    }
  } else if (mode === "docx" && fs.existsSync(path.join(PACKAGE_ROOT, "gambar"))) {
    fs.cpSync(path.join(PACKAGE_ROOT, "gambar"), path.join(tmpDir, "gambar"), { recursive: true });
  }

  return { settings, stagedInputs, fallbackDirs };
}

function parseExtraCiteprocOpts() {
  const raw = (process.env.CITEPROC_OPTS || "").trim();
  if (!raw) return [];
  return raw.split(/\s+/).filter(Boolean);
}

function buildPdfArgs(stagedInputs, settings, reportPath) {
  return [
    ...stagedInputs,
    "--template=template.typ",
    ...settings.presetArgs,
    "--metadata-file=metadata.yml",
    ...parseExtraCiteprocOpts(),
    "--citeproc",
    "--bibliography=references.bib",
    "--csl=" + settings.cslFile,
    "--metadata=reference-section-title=DAFTAR PUSTAKA",
    "--top-level-division=" + settings.topLevelDivision,
    "--pdf-engine=typst",
    "--no-highlight",
    "-o",
    reportPath
  ];
}

function buildDocxArgs(stagedInputs, settings, tmpDocxPath) {
  return [
    ...stagedInputs,
    ...settings.presetArgs,
    "--metadata-file=metadata.yml",
    "--citeproc",
    "--bibliography=references.bib",
    "--csl=" + settings.cslFile,
    "--metadata=reference-section-title=DAFTAR PUSTAKA",
    "--top-level-division=" + settings.topLevelDivision,
    "--reference-doc=reference.docx",
    "--lua-filter=docx.lua",
    "-o",
    tmpDocxPath
  ];
}

function runCommandSync(cmd, args, options = {}) {
  const res = spawnSync(cmd, args, {
    cwd: options.cwd,
    env: options.env || process.env,
    encoding: "utf8",
    timeout: options.timeoutMs || DEFAULT_TIMEOUT_MS,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true
  });
  if (res.error) {
    throw new Error(cmd + " failed to start: " + res.error.message);
  }
  if (res.status !== 0) {
    const details = ((res.stderr || "") + "\n" + (res.stdout || "")).trim();
    throw new Error(cmd + " exited with code " + res.status + (details ? ": " + details : ""));
  }
  return { stdout: res.stdout || "", stderr: res.stderr || "" };
}

function appendLimited(current, chunk) {
  const next = current + chunk.toString("utf8");
  return next.length > OUTPUT_LIMIT ? next.slice(-OUTPUT_LIMIT) : next;
}

function runCommandAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let killTimer;
    const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
    const child = spawn(cmd, args, {
      cwd: options.cwd,
      env: options.env || process.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      if (err) reject(err);
      else resolve(val);
    };

    child.stdout.on("data", (chunk) => { stdout = appendLimited(stdout, chunk); });
    child.stderr.on("data", (chunk) => { stderr = appendLimited(stderr, chunk); });
    child.once("error", (err) => finish(new Error(cmd + " failed to start: " + err.message)));
    child.once("close", (code) => {
      if (timedOut) {
        return finish(new Error(cmd + " timed out after " + timeoutMs + "ms"));
      }
      if (code !== 0) {
        const details = (stderr || stdout).trim();
        return finish(new Error(cmd + " exited with code " + code + (details ? ": " + details.slice(-4000) : "")));
      }
      finish(null, { stdout, stderr });
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
      killTimer = setTimeout(() => child.kill("SIGKILL"), 2000);
      if (killTimer.unref) killTimer.unref();
    }, timeoutMs);
    if (timer.unref) timer.unref();
  });
}

function buildPdf(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  fs.mkdirSync(outputDir, { recursive: true });
  const reportPath = path.join(outputDir, "Laporan.pdf");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-pdf-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs } = prepareWorkspace(targetDir, tmpDir, "pdf");
    const args = buildPdfArgs(stagedInputs, settings, reportPath);
    const proc = runCommandSync("pandoc", args, { cwd: tmpDir, timeoutMs: options.timeoutMs });
    if (!options.silent) {
      console.log("PDF built successfully: " + reportPath);
    }
    return { outputPath: reportPath, stdout: proc.stdout, stderr: proc.stderr };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function buildDocx(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  fs.mkdirSync(outputDir, { recursive: true });
  const reportPath = path.join(outputDir, "Laporan.docx");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-docx-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs, fallbackDirs } = prepareWorkspace(targetDir, tmpDir, "docx");
    const tmpDocx = path.join(tmpDir, "Laporan-tmp.docx");
    const sectDocx = path.join(tmpDir, "Laporan-sect.docx");
    const pandocProc = runCommandSync("pandoc", buildDocxArgs(stagedInputs, settings, tmpDocx), {
      cwd: tmpDir,
      timeoutMs: options.timeoutMs
    });

    const finalizeScript = findAssetPath("scripts/finalize-docx.py", [tmpDir, ...fallbackDirs]);
    const pagenumScript = findAssetPath("scripts/docx-pagenum.py", [tmpDir, ...fallbackDirs]);
    if (!finalizeScript || !pagenumScript) {
      throw new Error("DOCX post-processing scripts not found");
    }

    const pyCmd = getPythonCommand();
    const pyEnv = Object.assign({}, process.env, { PYTHONUTF8: "1" });
    const finalizeProc = runCommandSync(pyCmd, [finalizeScript, tmpDocx, sectDocx], {
      cwd: tmpDir,
      env: pyEnv,
      timeoutMs: options.timeoutMs
    });
    const pagenumProc = runCommandSync(pyCmd, [pagenumScript, sectDocx, reportPath], {
      cwd: tmpDir,
      env: pyEnv,
      timeoutMs: options.timeoutMs
    });

    if (!options.silent) {
      console.log("DOCX built successfully: " + reportPath);
    }
    return {
      outputPath: reportPath,
      stdout: [pandocProc.stdout, finalizeProc.stdout, pagenumProc.stdout].filter(Boolean).join("\n"),
      stderr: [pandocProc.stderr, finalizeProc.stderr, pagenumProc.stderr].filter(Boolean).join("\n")
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function buildPdfAsync(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  fs.mkdirSync(outputDir, { recursive: true });
  const reportPath = path.join(outputDir, "Laporan.pdf");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-pdf-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs } = prepareWorkspace(targetDir, tmpDir, "pdf");
    const args = buildPdfArgs(stagedInputs, settings, reportPath);
    const proc = await runCommandAsync("pandoc", args, { cwd: tmpDir, timeoutMs: options.timeoutMs });
    return { outputPath: reportPath, stdout: proc.stdout, stderr: proc.stderr };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function buildDocxAsync(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  fs.mkdirSync(outputDir, { recursive: true });
  const reportPath = path.join(outputDir, "Laporan.docx");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-docx-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs, fallbackDirs } = prepareWorkspace(targetDir, tmpDir, "docx");
    const tmpDocx = path.join(tmpDir, "Laporan-tmp.docx");
    const sectDocx = path.join(tmpDir, "Laporan-sect.docx");
    const pandocProc = await runCommandAsync("pandoc", buildDocxArgs(stagedInputs, settings, tmpDocx), {
      cwd: tmpDir,
      timeoutMs: options.timeoutMs
    });

    const finalizeScript = findAssetPath("scripts/finalize-docx.py", [tmpDir, ...fallbackDirs]);
    const pagenumScript = findAssetPath("scripts/docx-pagenum.py", [tmpDir, ...fallbackDirs]);
    if (!finalizeScript || !pagenumScript) {
      throw new Error("DOCX post-processing scripts not found");
    }

    const pyCmd = getPythonCommand();
    const pyEnv = Object.assign({}, process.env, { PYTHONUTF8: "1" });
    const finalizeProc = await runCommandAsync(pyCmd, [finalizeScript, tmpDocx, sectDocx], {
      cwd: tmpDir,
      env: pyEnv,
      timeoutMs: options.timeoutMs
    });
    const pagenumProc = await runCommandAsync(pyCmd, [pagenumScript, sectDocx, reportPath], {
      cwd: tmpDir,
      env: pyEnv,
      timeoutMs: options.timeoutMs
    });

    return {
      outputPath: reportPath,
      stdout: [pandocProc.stdout, finalizeProc.stdout, pagenumProc.stdout].filter(Boolean).join("\n"),
      stderr: [pandocProc.stderr, finalizeProc.stderr, pagenumProc.stderr].filter(Boolean).join("\n")
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function buildAll(targetArg, options = {}) {
  const pdf = buildPdf(targetArg, options);
  const docx = buildDocx(targetArg, options);
  return { pdf, docx };
}

function runBuildCli(format, argv = [], options = {}) {
  const targetArg = argv.find((arg) => !arg.startsWith("-")) || null;
  try {
    if (format === "pdf") {
      buildPdf(targetArg, options);
    } else if (format === "docx") {
      buildDocx(targetArg, options);
    } else {
      buildAll(targetArg, options);
    }
    return 0;
  } catch (err) {
    console.error("Build error: " + err.message);
    return 1;
  }
}

module.exports = {
  PACKAGE_ROOT,
  getPythonCommand,
  resolveTargetDir,
  extractYamlScalar,
  naturalCompare,
  collectInputFiles,
  buildPdf,
  buildDocx,
  buildAll,
  buildPdfAsync,
  buildDocxAsync,
  runBuildCli
};
