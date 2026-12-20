"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");

const AUTHOR_FILES = [
  "metadata.yml",
  "cover.md",
  "references.bib",
  "logo.jpg",
  "chapters",
  "gambar"
];

const EJECT_TEMPLATE_FILES = [
  "template.typ",
  "reference.docx",
  "docx.lua",
  "apa.csl",
  "ieee.csl"
];

function copyRecursiveSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    fs.copyFileSync(src, dest);
  }
}

function readPresetLang(presetName) {
  if (!presetName || !/^[a-zA-Z0-9_-]+$/.test(presetName)) {
    return null;
  }
  const candidates = [
    path.join(__dirname, "../presets", presetName + ".yml"),
    path.join(__dirname, "../.agents/skills/nyerast/resources/presets", presetName + ".yml"),
    path.join(os.homedir(), ".agents/skills/nyerast/resources/presets", presetName + ".yml")
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const content = fs.readFileSync(candidate, "utf8").replace(/\r/g, "");
    const match = content.match(/^\s*lang:\s*["']?([a-zA-Z_-]+)["']?/m);
    if (match) {
      return match[1].trim().toLowerCase();
    }
  }
  return null;
}

function findTemplateDir() {
  const candidates = [
    path.join(__dirname, "../templates/default"),
    path.join(__dirname, "../.agents/skills/nyerast/resources"),
    path.join(__dirname, ".."),
    path.join(os.homedir(), ".agents/skills/nyerast/resources"),
    path.join(os.homedir(), ".gemini/config/skills/nyerast/resources")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "template.typ")) && fs.existsSync(path.join(candidate, "metadata.yml"))) {
      return candidate;
    }
  }
  return null;
}

function initProject(options = {}) {
  const targetDir = options.targetDir ? path.resolve(options.targetDir) : process.cwd();
  const silent = Boolean(options.silent);
  const ejectTemplate = Boolean(options.ejectTemplate || options.eject_template);
  const isTruthy = (val) => val === true || val === "true";

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const templateDir = options.templateDir !== undefined ? options.templateDir : findTemplateDir();
  const metaPath = path.join(targetDir, "metadata.yml");
  const workspaceExists = fs.existsSync(metaPath);

  if (workspaceExists && !options.force) {
    if (ejectTemplate) {
      if (!templateDir) {
        if (!silent) {
          console.log("[ERROR] Bundled template directory not found; cannot eject template files.");
        }
        return {
          success: false,
          ejectedOnly: true,
          targetDir,
          copiedFiles: [],
          message: "Bundled template directory not found; cannot eject template files."
        };
      }
      const ejected = [];
      for (const f of EJECT_TEMPLATE_FILES) {
        const srcFile = path.join(templateDir, f);
        const destFile = path.join(targetDir, f);
        if (fs.existsSync(srcFile) && !fs.existsSync(destFile)) {
          copyRecursiveSync(srcFile, destFile);
          ejected.push(f);
          if (!silent) console.log("  [EJECTED] " + f);
        }
      }
      return {
        success: true,
        ejectedOnly: true,
        targetDir,
        copiedFiles: ejected,
        message: "Ejected template files into existing workspace without modifying author files."
      };
    }

    if (!silent) {
      console.log("[WARN] A document workspace already exists in this directory (metadata.yml found).");
    }
    return {
      success: false,
      alreadyExists: true,
      targetDir,
      message: "A document workspace already exists in this directory (metadata.yml found)."
    };
  }

  const copiedFiles = [];
  const filesToCopy = ejectTemplate
    ? [...AUTHOR_FILES, ...EJECT_TEMPLATE_FILES]
    : [...AUTHOR_FILES];

  const resolvedLang = options.lang || readPresetLang(options.preset);
  if (templateDir) {
    if (!silent) console.log("Initializing workspace from: " + templateDir + " ...\n");
    for (const f of filesToCopy) {
      const srcFile = path.join(templateDir, f);
      const destFile = path.join(targetDir, f);
      if (fs.existsSync(srcFile) && (!fs.existsSync(destFile) || options.force)) {
        copyRecursiveSync(srcFile, destFile);
        copiedFiles.push(f);
        if (!silent) console.log("  [COPIED] " + f);
      }
    }
  } else {
    const defaultMeta = `---
title: "${options.title || "Academic Research Report"}"
subtitle: "Technical Documentation and Analysis"
lang: "${resolvedLang || "en"}"
author:
  - name: "${options.authorName || "Author Name"}"
    nim: "${options.authorId || "1234567890"}"
date: "${options.year || "2026"}"
institution: "${options.institution || "University / Institution"}"
faculty: "${options.faculty || "Faculty of Engineering"}"
department: "${options.department || "Department of Computer Science"}"
year: "${options.year || "2026"}"
preset: "${options.preset || "standard"}"
list_of_figures: ${isTruthy(options.list_of_figures !== undefined ? options.list_of_figures : options.daftar_gambar) ? "true" : "false"}
list_of_tables: ${isTruthy(options.list_of_tables !== undefined ? options.list_of_tables : options.daftar_tabel) ? "true" : "false"}
...
`;
    fs.writeFileSync(metaPath, defaultMeta, "utf8");
    copiedFiles.push("metadata.yml");

    const coverPath = path.join(targetDir, "cover.md");
    fs.writeFileSync(coverPath, "# PREFACE {-}\n\nOfficial academic document workspace.\n", "utf8");
    copiedFiles.push("cover.md");

    const chaptersDir = path.join(targetDir, "chapters");
    if (!fs.existsSync(chaptersDir)) fs.mkdirSync(chaptersDir, { recursive: true });
    const ch1 = "# Introduction\n\n## Background\nWrite your research background here.\n\n## Problem Statement\n1. First problem.\n2. Second problem.\n";
    fs.writeFileSync(path.join(chaptersDir, "chapter1-introduction.md"), ch1, "utf8");
    copiedFiles.push("chapters/chapter1-introduction.md");

    const refBibPath = path.join(targetDir, "references.bib");
    fs.writeFileSync(refBibPath, "@book{example2026,\n  title     = {Academic Writing Guide},\n  author    = {Author, Example},\n  year      = {2026},\n  publisher = {Academic Press}\n}\n", "utf8");
    copiedFiles.push("references.bib");
  }

  const escapeYamlStr = (val) => String(val)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, " ");

  if (
    fs.existsSync(metaPath) &&
    (options.title || options.preset || options.author || options.authorName || options.authorId ||
      options.institution || options.faculty || options.department || options.year || options.lang ||
      options.doc_type || options.daftar_gambar !== undefined || options.daftar_tabel !== undefined ||
      options.list_of_figures !== undefined || options.list_of_tables !== undefined)
  ) {
    try {
      let metaContent = fs.readFileSync(metaPath, "utf8");
      if (options.title) {
        metaContent = metaContent.replace(/^title:\s*".*?"/m, 'title: "' + escapeYamlStr(options.title) + '"');
      }
      if (options.preset) {
        metaContent = metaContent.replace(/^preset:\s*".*?"/m, 'preset: "' + escapeYamlStr(options.preset) + '"');
        if (options.preset.startsWith("jurnal-") && !options.doc_type) {
          options.doc_type = "journal";
        }
      }
      if (options.doc_type) {
        if (/^doc_type:\s*".*?"/m.test(metaContent)) {
          metaContent = metaContent.replace(/^doc_type:\s*".*?"/m, 'doc_type: "' + escapeYamlStr(options.doc_type) + '"');
        } else {
          metaContent = metaContent.replace(/preset:\s*".*?"/m, 'doc_type: "' + escapeYamlStr(options.doc_type) + '"\n$&');
        }
        if (options.doc_type === "journal") {
          if (!metaContent.includes('csl: "ieee.csl"')) {
            metaContent = metaContent.replace(/doc_type:\s*"journal"/m, '$&\ncsl: "ieee.csl"\ncitation_style: "ieee"');
          }
        }
      }
      if (options.institution) {
        metaContent = metaContent.replace(/^institution:\s*".*?"/m, 'institution: "' + escapeYamlStr(options.institution) + '"');
      }
      if (options.faculty) {
        metaContent = metaContent.replace(/^faculty:\s*".*?"/m, 'faculty: "' + escapeYamlStr(options.faculty) + '"');
      }
      if (options.department) {
        metaContent = metaContent.replace(/^department:\s*".*?"/m, 'department: "' + escapeYamlStr(options.department) + '"');
      }
      if (options.year) {
        metaContent = metaContent.replace(/^year:\s*".*?"/m, 'year: "' + escapeYamlStr(options.year) + '"');
      }
      const auth = options.author || options.authorName;
      if (auth) {
        metaContent = metaContent.replace(/name:\s*".*?"/, 'name: "' + escapeYamlStr(auth) + '"');
      }
      if (options.authorId) {
        metaContent = metaContent.replace(/nim:\s*".*?"/, 'nim: "' + escapeYamlStr(options.authorId) + '"');
      }
      if (resolvedLang) {
        if (/^lang:\s*".*?"/m.test(metaContent)) {
          metaContent = metaContent.replace(/^lang:\s*".*?"/m, 'lang: "' + escapeYamlStr(resolvedLang) + '"');
        } else {
          metaContent = metaContent.replace(/preset:\s*".*?"/m, 'lang: "' + escapeYamlStr(resolvedLang) + '"\n$&');
        }
      }
      if (options.list_of_figures !== undefined) {
        const val = isTruthy(options.list_of_figures) ? "true" : "false";
        if (/^list_of_figures:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_figures:\s*(true|false)/m, "list_of_figures: " + val);
        } else {
          metaContent = metaContent.replace(/preset:\s*".*?"/m, "list_of_figures: " + val + "\n$&");
        }
      }
      if (options.list_of_tables !== undefined) {
        const val = isTruthy(options.list_of_tables) ? "true" : "false";
        if (/^list_of_tables:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_tables:\s*(true|false)/m, "list_of_tables: " + val);
        } else {
          metaContent = metaContent.replace(/preset:\s*".*?"/m, "list_of_tables: " + val + "\n$&");
        }
      }
      if (options.daftar_gambar !== undefined) {
        const val = isTruthy(options.daftar_gambar) ? "true" : "false";
        if (/^daftar_gambar:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^daftar_gambar:\s*(true|false)/m, "daftar_gambar: " + val);
        } else if (options.list_of_figures === undefined && /^list_of_figures:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_figures:\s*(true|false)/m, "list_of_figures: " + val + "\ndaftar_gambar: " + val);
        } else {
          metaContent = metaContent.replace(/preset:\s*".*?"/m, "daftar_gambar: " + val + "\n$&");
        }
      }
      if (options.daftar_tabel !== undefined) {
        const val = isTruthy(options.daftar_tabel) ? "true" : "false";
        if (/^daftar_tabel:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^daftar_tabel:\s*(true|false)/m, "daftar_tabel: " + val);
        } else if (options.list_of_tables === undefined && /^list_of_tables:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_tables:\s*(true|false)/m, "list_of_tables: " + val + "\ndaftar_tabel: " + val);
        } else {
          metaContent = metaContent.replace(/preset:\s*".*?"/m, "daftar_tabel: " + val + "\n$&");
        }
      }
      fs.writeFileSync(metaPath, metaContent, "utf8");
    } catch (err) {
      console.warn("[init] Failed to customize metadata.yml: " + err.message);
    }
  }

  return {
    success: true,
    targetDir,
    copiedFiles,
    message: "Document workspace initialized successfully."
  };
}

function run(argv = []) {
  const options = {};
  let targetName = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--preset" && argv[i + 1]) {
      options.preset = argv[++i];
    } else if (arg === "--title" && argv[i + 1]) {
      options.title = argv[++i];
    } else if (arg === "--author" && argv[i + 1]) {
      options.author = argv[++i];
    } else if (arg === "--doc-type" && argv[i + 1]) {
      options.doc_type = argv[++i];
    } else if (arg === "--eject-template") {
      options.ejectTemplate = true;
    } else if (arg === "--force" || arg === "-f") {
      options.force = true;
    } else if (!arg.startsWith("-") && !targetName) {
      targetName = arg;
    }
  }

  const targetDir = targetName ? path.resolve(process.cwd(), targetName) : process.cwd();
  options.targetDir = targetDir;

  console.log("\n==========================================================");
  console.log("   NYERAST - ACADEMIC WORKSPACE INITIALIZATION");
  console.log("==========================================================\n");

  const res = initProject(options);
  if (res.success) {
    console.log("\n" + res.message);
    if (targetName) {
      console.log("Directory: " + targetDir);
      console.log("Next steps:");
      console.log("  cd " + targetName);
      console.log("  nyerast doctor");
      console.log("  nyerast build\n");
    } else {
      console.log('Run "nyerast build" or "npx nyerast build" to compile PDF and DOCX.\n');
    }
  }
}

module.exports = { run, initProject, AUTHOR_FILES, EJECT_TEMPLATE_FILES };
