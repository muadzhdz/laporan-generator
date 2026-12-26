"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const PACKAGE_ROOT = path.join(__dirname, "..");
const LEGACY_COMPAT_OUTPUTS = ["Laporan.pdf", "Laporan.docx", "Laporan.html"];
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
  const candidates = process.platform === "win32" ? ["magick"] : ["magick", "convert"];
  for (const cmd of candidates) {
    const check = spawnSync(cmd, ["-version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    if (!check.error && check.status === 0 && /ImageMagick/i.test(check.stdout || "")) {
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

const WINDOWS_RESERVED_NAMES = new Set([
  "con", "prn", "aux", "nul",
  "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
  "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"
]);

function isSafePresetId(presetId) {
  return typeof presetId === "string" && /^[a-zA-Z0-9_-]+$/.test(presetId);
}

function hasYamlKey(keyPattern, filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return false;
  }
  const content = fs.readFileSync(filePath, "utf8").replace(/\r/g, "");
  const matcher = new RegExp("^(?:" + keyPattern + "):\\s*");
  return content.split("\n").some((line) => matcher.test(line));
}

function sanitizeOutputName(rawName) {
  const trimmed = String(rawName == null ? "" : rawName).trim();
  if (!trimmed || /[\x00-\x1f\x7f/\\:<>\"|?*&^%]/.test(trimmed) || trimmed.includes("..")) {
    throw new Error("Invalid output_name: must be a safe filename without path separators, '..', shell/Windows-illegal characters, or control characters.");
  }
  const stem = trimmed.replace(/\.(pdf|docx)$/i, "").trim();
  if (
    !stem ||
    stem === "." ||
    stem === ".." ||
    stem.startsWith(".") ||
    stem.startsWith("-") ||
    stem.endsWith(".") ||
    /[\x00-\x1f\x7f/\\:<>\"|?*&^%]/.test(stem) ||
    stem.includes("..") ||
    WINDOWS_RESERVED_NAMES.has(stem.split(".")[0].toLowerCase())
  ) {
    throw new Error("Invalid output_name: stem must not be empty, reserved, start with '.' or '-', or end with '.'.");
  }
  return stem;
}

function resolveOutputName(targetDir) {
  const metaFile = path.join(targetDir, "metadata.yml");
  if (!hasYamlKey("output_name", metaFile)) {
    return "Document";
  }
  return sanitizeOutputName(extractYamlScalar("output_name", metaFile));
}

function resolveBoolSetting(primaryKey, legacyKey, metaFile, presetFile) {
  const parseBool = (val) => ["true", "1", "yes"].includes(String(val).trim().toLowerCase());
  if (hasYamlKey(primaryKey, metaFile)) {
    return parseBool(extractYamlScalar(primaryKey, metaFile));
  }
  if (hasYamlKey(legacyKey, metaFile)) {
    return parseBool(extractYamlScalar(legacyKey, metaFile));
  }
  if (presetFile && hasYamlKey(primaryKey, presetFile)) {
    return parseBool(extractYamlScalar(primaryKey, presetFile));
  }
  if (presetFile && hasYamlKey(legacyKey, presetFile)) {
    return parseBool(extractYamlScalar(legacyKey, presetFile));
  }
  return false;
}

function extractYamlScalar(keyPattern, filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return "";
  }
  const content = fs.readFileSync(filePath, "utf8").replace(/\r/g, "");
  const matcher = new RegExp("^(?:" + keyPattern + "):\\s*(.*)$");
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
  if (!fs.existsSync(chaptersDir)) {
    throw new Error("Directory chapters/ not found in " + sourceDir);
  }
  assertNoSymlinkPath(chaptersDir, "chapters");
  if (!fs.statSync(chaptersDir).isDirectory()) {
    throw new Error("Directory chapters/ not found in " + sourceDir);
  }
  const chapters = fs.readdirSync(chaptersDir)
    .filter((name) => name.endsWith(".md") && name !== "cover.md")
    .sort(naturalCompare)
    .map((name) => path.join(chaptersDir, name));
  if (chapters.length === 0) {
    throw new Error("No markdown chapter files found in chapters/");
  }
  if (docType === "journal") {
    return chapters;
  }
  const coverPath = path.join(sourceDir, "cover.md");
  return fs.existsSync(coverPath) ? [coverPath, ...chapters] : chapters;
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

function assertOutputNotSymlink(filePath) {
  try {
    if (fs.lstatSync(filePath).isSymbolicLink()) {
      throw new Error("Refusing to overwrite symbolic link output path: " + filePath);
    }
  } catch (err) {
    if (err && err.code !== "ENOENT") throw err;
  }
}

function assertTargetDirExists(targetDir) {
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    throw new Error("Document directory not found: " + targetDir);
  }
}

function copyWritableFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    const st = fs.lstatSync(dest);
    if (st.isSymbolicLink() || st.isFile()) {
      fs.unlinkSync(dest);
    }
  } catch (err) {
    if (err && err.code !== "ENOENT") throw err;
  }
  fs.copyFileSync(src, dest);
  try {
    fs.chmodSync(dest, 0o644);
  } catch (_) {
    return;
  }
}

function copyWritableTree(srcDir, destDir, rejectSymlinks) {
  if (rejectSymlinks) {
    assertNoSymlinkPath(srcDir, srcDir);
  }
  fs.mkdirSync(destDir, { recursive: true });
  try {
    fs.chmodSync(destDir, 0o755);
  } catch (_) {
    void 0;
  }
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isSymbolicLink()) {
      if (rejectSymlinks) {
        throw new Error("Refusing to stage symbolic link in workspace: " + srcPath);
      }
      const stat = fs.statSync(srcPath);
      if (stat.isDirectory()) {
        copyWritableTree(srcPath, destPath, false);
      } else if (stat.isFile()) {
        copyWritableFile(srcPath, destPath);
      }
      continue;
    }
    if (entry.isDirectory()) {
      copyWritableTree(srcPath, destPath, rejectSymlinks);
    } else if (entry.isFile()) {
      copyWritableFile(srcPath, destPath);
    }
  }
}

function copyAsset(asset, destDir, fallbackDirs, targetDir) {
  const destPath = path.join(destDir, asset);
  const resolvedTarget = targetDir ? path.resolve(targetDir) : null;
  if (asset === "presets" || asset === "locales") {
    let copiedAny = false;
    for (let i = fallbackDirs.length - 1; i >= 0; i--) {
      const base = fallbackDirs[i];
      const src = path.join(base, asset);
      if (!fs.existsSync(src)) continue;
      const isTarget = Boolean(resolvedTarget && path.resolve(base) === resolvedTarget);
      copyWritableTree(src, destPath, isTarget);
      copiedAny = true;
    }
    return copiedAny;
  }

  for (const base of fallbackDirs) {
    const src = path.join(base, asset);
    if (!fs.existsSync(src)) continue;
    const isTarget = Boolean(resolvedTarget && path.resolve(base) === resolvedTarget);
    if (isTarget) {
      assertNoSymlinkPath(src, asset);
    }
    if (fs.statSync(src).isDirectory()) {
      copyWritableTree(src, destPath, isTarget);
    } else {
      copyWritableFile(src, destPath);
    }
    return true;
  }
  return false;
}

function assertNoSymlinkPath(filePath, label) {
  if (fs.lstatSync(filePath).isSymbolicLink()) {
    throw new Error("Refusing to read symbolic link in workspace: " + (label || filePath));
  }
}

function copyTreeRejectSymlinks(srcDir, destDir) {
  copyWritableTree(srcDir, destDir, true);
}

function dimToTwips(rawVal, fallback) {
  if (!rawVal) return fallback;
  const match = String(rawVal).trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*([a-zA-Z]+)$/);
  if (!match) return fallback;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return fallback;
  const unit = match[2].toLowerCase();
  if (unit === "cm") return Math.floor(num * 566.929133858 + 0.5);
  if (unit === "mm") return Math.floor(num * 56.6929133858 + 0.5);
  if (unit === "in") return Math.floor(num * 1440 + 0.5);
  if (unit === "pt") return Math.floor(num * 20 + 0.5);
  return fallback;
}

function resolveMarginTwips(metaFile, activePresetFile) {
  let defaults = { top: 1134, right: 1417, bottom: 1701, left: 1417 };
  const mPreset = extractYamlScalar("margin_preset", metaFile) || (activePresetFile ? extractYamlScalar("margin_preset", activePresetFile) : "");
  if (mPreset === "skripsi-4433" || mPreset === "4-4-3-3") {
    defaults = { top: 2268, right: 1701, bottom: 1701, left: 2268 };
  }
  const pick = (key, fallback) => {
    const raw = extractYamlScalar(key, metaFile) || (activePresetFile ? extractYamlScalar(key, activePresetFile) : "");
    return dimToTwips(raw, fallback);
  };
  return {
    top: pick("margin_top", defaults.top),
    right: pick("margin_right", defaults.right),
    bottom: pick("margin_bottom", defaults.bottom),
    left: pick("margin_left", defaults.left)
  };
}

function findTrustedScriptPath(relPath) {
  const trustedBases = [
    PACKAGE_ROOT,
    path.join(PACKAGE_ROOT, ".agents/skills/nyerast")
  ];
  for (const base of trustedBases) {
    const candidate = path.join(base, relPath);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function cleanupTempDir(tmpDir) {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch (_) {
    return;
  }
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

function resolveLocaleFile(baseDir, rawLang) {
  const normalized = String(rawLang || "en").trim().toLowerCase().split(/[-_]/)[0] || "en";
  if (/^[a-z]{2,8}$/.test(normalized)) {
    const candidate = path.join(baseDir, "locales", "doc", normalized + ".yml");
    if (fs.existsSync(candidate)) {
      return { lang: normalized, localeFile: candidate };
    }
  }
  const fallback = path.join(baseDir, "locales", "doc", "en.yml");
  if (fs.existsSync(fallback)) {
    return { lang: "en", localeFile: fallback };
  }
  return { lang: "en", localeFile: null };
}

function resolveDocumentSettings(tmpDir) {
  const metaFile = path.join(tmpDir, "metadata.yml");
  const rawPresetName = extractYamlScalar("preset|margin_preset", metaFile);
  const normalizedPreset = rawPresetName ? rawPresetName.replace(/\.ya?ml$/i, "") : "";
  if (normalizedPreset && !isSafePresetId(normalizedPreset)) {
    throw new Error("Invalid preset name in metadata.yml: must contain only letters, digits, hyphens, or underscores.");
  }
  const presetName = normalizedPreset;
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

  let rawLang = extractYamlScalar("lang", metaFile);
  if (!rawLang && activePresetFile) {
    rawLang = extractYamlScalar("lang", activePresetFile);
  }
  const { lang, localeFile } = resolveLocaleFile(tmpDir, rawLang || "en");
  const localeArgs = localeFile ? ["--metadata-file=" + localeFile] : [];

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

  let referenceSectionTitle = extractYamlScalar("reference-section-title|reference_section_title", metaFile);
  if (!referenceSectionTitle && activePresetFile) {
    referenceSectionTitle = extractYamlScalar("reference-section-title|reference_section_title", activePresetFile);
  }
  if (!referenceSectionTitle && localeFile) {
    referenceSectionTitle = extractYamlScalar("reference_section_title", localeFile);
  }
  if (!referenceSectionTitle) {
    referenceSectionTitle = lang === "id" ? "DAFTAR PUSTAKA" : "REFERENCES";
  }

  let hasExplicitChapterPrefix = false;
  let chapterPrefixValue = "";
  if (hasYamlKey("heading_chapter_prefix", metaFile)) {
    hasExplicitChapterPrefix = true;
    chapterPrefixValue = extractYamlScalar("heading_chapter_prefix", metaFile);
  } else if (activePresetFile && hasYamlKey("heading_chapter_prefix", activePresetFile)) {
    hasExplicitChapterPrefix = true;
    chapterPrefixValue = extractYamlScalar("heading_chapter_prefix", activePresetFile);
  }

  const showListOfFigures = resolveBoolSetting("list_of_figures", "daftar_gambar", metaFile, activePresetFile);
  const showListOfTables = resolveBoolSetting("list_of_tables", "daftar_tabel", metaFile, activePresetFile);
  const margins = resolveMarginTwips(metaFile, activePresetFile);
  const outputName = resolveOutputName(tmpDir);

  return {
    presetName,
    presetArgs,
    lang,
    localeFile,
    localeArgs,
    docType,
    cslFile,
    topLevelDivision,
    referenceSectionTitle,
    hasExplicitChapterPrefix,
    chapterPrefixValue,
    showListOfFigures,
    showListOfTables,
    margins,
    outputName
  };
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
    "presets",
    "locales"
  ];
  const modeAssets = mode === "pdf"
    ? ["template.typ"]
    : ["reference.docx", "docx.lua"];

  for (const authorFile of ["cover.md", "metadata.yml", "references.bib", "logo.jpg"]) {
    const localAuthorPath = path.join(targetDir, authorFile);
    if (fs.existsSync(localAuthorPath)) {
      assertNoSymlinkPath(localAuthorPath, authorFile);
    }
  }

  for (const asset of [...sharedAssets, ...modeAssets]) {
    copyAsset(asset, tmpDir, fallbackDirs, targetDir);
  }

  const settings = resolveDocumentSettings(tmpDir);
  const sourceInputs = collectInputFiles(targetDir, settings.docType);
  const stagedInputs = [];
  for (const filePath of sourceInputs) {
    assertNoSymlinkPath(filePath, path.basename(filePath));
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

  for (const imgDirName of ["gambar", "images"]) {
    const imgSrc = path.join(targetDir, imgDirName);
    if (fs.existsSync(imgSrc)) {
      const imgDest = path.join(tmpDir, imgDirName);
      copyTreeRejectSymlinks(imgSrc, imgDest);
      if (mode === "pdf") {
        flattenPngAlpha(imgDest);
      }
    }
  }

  return { settings, stagedInputs, fallbackDirs };
}

function parseExtraCiteprocOpts() {
  const raw = (process.env.CITEPROC_OPTS || "").trim();
  if (!raw) return [];
  return raw.split(/\s+/).filter(Boolean);
}

function buildPdfArgs(stagedInputs, settings, reportPath) {
  const prefixArgs = settings.hasExplicitChapterPrefix
    ? [
        "--metadata=has_explicit_chapter_prefix=true",
        "--metadata=resolved_chapter_prefix=" + settings.chapterPrefixValue
      ]
    : [];
  return [
    ...stagedInputs,
    "--template=template.typ",
    ...settings.localeArgs,
    ...settings.presetArgs,
    "--metadata-file=metadata.yml",
    ...parseExtraCiteprocOpts(),
    "--citeproc",
    "--bibliography=references.bib",
    "--csl=" + settings.cslFile,
    "--metadata=reference-section-title=" + settings.referenceSectionTitle,
    "--metadata=resolved_list_of_figures=" + (settings.showListOfFigures ? "true" : "false"),
    "--metadata=resolved_list_of_tables=" + (settings.showListOfTables ? "true" : "false"),
    ...prefixArgs,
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
    ...settings.localeArgs,
    ...settings.presetArgs,
    "--metadata-file=metadata.yml",
    "--citeproc",
    "--bibliography=references.bib",
    "--csl=" + settings.cslFile,
    "--metadata=reference-section-title=" + settings.referenceSectionTitle,
    "--metadata=resolved_list_of_figures=" + (settings.showListOfFigures ? "true" : "false"),
    "--metadata=resolved_list_of_tables=" + (settings.showListOfTables ? "true" : "false"),
    "--top-level-division=" + settings.topLevelDivision,
    "--reference-doc=reference.docx",
    "--lua-filter=docx.lua",
    "-o",
    tmpDocxPath
  ];
}

function runCommandSync(cmd, args, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const res = spawnSync(cmd, args, {
    cwd: options.cwd,
    env: options.env || process.env,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true
  });
  if (res.error) {
    if (res.error.code === "ETIMEDOUT") {
      throw new Error(cmd + " timed out after " + timeoutMs + "ms");
    }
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
  assertTargetDirExists(targetDir);
  const outputName = resolveOutputName(targetDir);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  const reportPath = path.join(outputDir, outputName + ".pdf");
  assertOutputNotSymlink(reportPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-pdf-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs } = prepareWorkspace(targetDir, tmpDir, "pdf");
    fs.mkdirSync(outputDir, { recursive: true });
    assertOutputNotSymlink(reportPath);
    const args = buildPdfArgs(stagedInputs, settings, reportPath);
    const proc = runCommandSync("pandoc", args, { cwd: tmpDir, timeoutMs: options.timeoutMs });
    if (!options.silent) {
      console.log("PDF built successfully: " + reportPath);
    }
    return { outputPath: reportPath, outputName, stdout: proc.stdout, stderr: proc.stderr };
  } finally {
    cleanupTempDir(tmpDir);
  }
}

function buildDocx(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  assertTargetDirExists(targetDir);
  const outputName = resolveOutputName(targetDir);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  const reportPath = path.join(outputDir, outputName + ".docx");
  assertOutputNotSymlink(reportPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-docx-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs } = prepareWorkspace(targetDir, tmpDir, "docx");
    fs.mkdirSync(outputDir, { recursive: true });
    assertOutputNotSymlink(reportPath);
    const tmpDocx = path.join(tmpDir, outputName + "-tmp.docx");
    const sectDocx = path.join(tmpDir, outputName + "-sect.docx");
    const pandocProc = runCommandSync("pandoc", buildDocxArgs(stagedInputs, settings, tmpDocx), {
      cwd: tmpDir,
      timeoutMs: options.timeoutMs
    });

    const finalizeScript = findTrustedScriptPath("scripts/finalize-docx.py");
    const pagenumScript = findTrustedScriptPath("scripts/docx-pagenum.py");
    if (!finalizeScript || !pagenumScript) {
      throw new Error("DOCX post-processing scripts not found");
    }

    const pyCmd = getPythonCommand();
    const pyEnv = Object.assign({}, process.env, { PYTHONUTF8: "1" });
    const marginsArg = "--margins=" + [
      settings.margins.top,
      settings.margins.right,
      settings.margins.bottom,
      settings.margins.left
    ].join(",");
    const finalizeProc = runCommandSync(pyCmd, [finalizeScript, tmpDocx, sectDocx, marginsArg], {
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
      outputName,
      stdout: [pandocProc.stdout, finalizeProc.stdout, pagenumProc.stdout].filter(Boolean).join("\n"),
      stderr: [pandocProc.stderr, finalizeProc.stderr, pagenumProc.stderr].filter(Boolean).join("\n")
    };
  } finally {
    cleanupTempDir(tmpDir);
  }
}

async function buildPdfAsync(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  assertTargetDirExists(targetDir);
  const outputName = resolveOutputName(targetDir);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  const reportPath = path.join(outputDir, outputName + ".pdf");
  assertOutputNotSymlink(reportPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-pdf-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs } = prepareWorkspace(targetDir, tmpDir, "pdf");
    fs.mkdirSync(outputDir, { recursive: true });
    assertOutputNotSymlink(reportPath);
    const args = buildPdfArgs(stagedInputs, settings, reportPath);
    const proc = await runCommandAsync("pandoc", args, { cwd: tmpDir, timeoutMs: options.timeoutMs });
    return { outputPath: reportPath, outputName, stdout: proc.stdout, stderr: proc.stderr };
  } finally {
    cleanupTempDir(tmpDir);
  }
}

async function buildDocxAsync(targetArg, options = {}) {
  const targetDir = resolveTargetDir(targetArg, options.cwd);
  assertTargetDirExists(targetDir);
  const outputName = resolveOutputName(targetDir);
  const outputDir = options.outputDir ? path.resolve(options.outputDir) : targetDir;
  const reportPath = path.join(outputDir, outputName + ".docx");
  assertOutputNotSymlink(reportPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-docx-"));
  if (typeof options.onTempDirCreated === "function") {
    options.onTempDirCreated(tmpDir);
  }
  try {
    const { settings, stagedInputs } = prepareWorkspace(targetDir, tmpDir, "docx");
    fs.mkdirSync(outputDir, { recursive: true });
    assertOutputNotSymlink(reportPath);
    const tmpDocx = path.join(tmpDir, outputName + "-tmp.docx");
    const sectDocx = path.join(tmpDir, outputName + "-sect.docx");
    const pandocProc = await runCommandAsync("pandoc", buildDocxArgs(stagedInputs, settings, tmpDocx), {
      cwd: tmpDir,
      timeoutMs: options.timeoutMs
    });

    const finalizeScript = findTrustedScriptPath("scripts/finalize-docx.py");
    const pagenumScript = findTrustedScriptPath("scripts/docx-pagenum.py");
    if (!finalizeScript || !pagenumScript) {
      throw new Error("DOCX post-processing scripts not found");
    }

    const pyCmd = getPythonCommand();
    const pyEnv = Object.assign({}, process.env, { PYTHONUTF8: "1" });
    const marginsArg = "--margins=" + [
      settings.margins.top,
      settings.margins.right,
      settings.margins.bottom,
      settings.margins.left
    ].join(",");
    const finalizeProc = await runCommandAsync(pyCmd, [finalizeScript, tmpDocx, sectDocx, marginsArg], {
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
      outputName,
      stdout: [pandocProc.stdout, finalizeProc.stdout, pagenumProc.stdout].filter(Boolean).join("\n"),
      stderr: [pandocProc.stderr, finalizeProc.stderr, pagenumProc.stderr].filter(Boolean).join("\n")
    };
  } finally {
    cleanupTempDir(tmpDir);
  }
}

function buildAll(targetArg, options = {}) {
  const pdf = buildPdf(targetArg, options);
  const docx = buildDocx(targetArg, options);
  return { pdf, docx };
}

function buildDockerArgs(cwd, format) {
  const cmd = format === "pdf" ? "nyerast pdf" : format === "docx" ? "nyerast docx" : "nyerast build";
  return ["run", "--rm", "-v", cwd + ":/workspace", "ghcr.io/muadzhdz/nyerast", "sh", "-c", cmd];
}

function runBuildCli(format, argv = [], options = {}) {
  const targetArg = argv.find((arg) => !arg.startsWith("-")) || null;
  if (argv.includes("--docker")) {
    const cwd = path.resolve(targetArg || process.cwd());
    console.log("Building in Docker (ghcr.io/muadzhdz/nyerast)...");
    const proc = spawnSync("docker", buildDockerArgs(cwd, format), { stdio: "inherit" });
    if (proc.error) {
      console.error("Docker could not start: " + proc.error.message + ". Is Docker installed and running?");
      return 1;
    }
    return Number.isInteger(proc.status) ? proc.status : 1;
  }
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
  LEGACY_COMPAT_OUTPUTS,
  OUTPUT_LIMIT,
  appendLimited,
  isSafePresetId,
  assertTargetDirExists,
  dimToTwips,
  findTrustedScriptPath,
  getPythonCommand,
  resolveTargetDir,
  hasYamlKey,
  sanitizeOutputName,
  resolveOutputName,
  resolveBoolSetting,
  resolveLocaleFile,
  resolveDocumentSettings,
  extractYamlScalar,
  naturalCompare,
  collectInputFiles,
  prepareWorkspace,
  buildPdf,
  buildDocx,
  buildAll,
  buildPdfAsync,
  buildDocxAsync,
  runCommandSync,
  runBuildCli,
  buildDockerArgs
};
