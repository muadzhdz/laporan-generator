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

function listAvailablePresets() {
  const dirs = [
    path.join(__dirname, "../presets"),
    path.join(__dirname, "../.agents/skills/nyerast/resources/presets"),
    path.join(os.homedir(), ".agents/skills/nyerast/resources/presets")
  ];
  const found = new Set();
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (entry.endsWith(".yml")) {
        found.add(entry.slice(0, -4));
      }
    }
  }
  return Array.from(found).sort();
}

function readPresetField(presetName, fieldName) {
  if (!presetName || !/^[a-zA-Z0-9_-]+$/.test(presetName)) {
    return null;
  }
  const candidates = [
    path.join(__dirname, "../presets", presetName + ".yml"),
    path.join(__dirname, "../.agents/skills/nyerast/resources/presets", presetName + ".yml"),
    path.join(os.homedir(), ".agents/skills/nyerast/resources/presets", presetName + ".yml")
  ];
  const rx = new RegExp("^\\s*" + fieldName + ":\\s*[\"']?([a-zA-Z0-9_.-]+)[\"']?", "m");
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const content = fs.readFileSync(candidate, "utf8").replace(/\r/g, "");
    const match = content.match(rx);
    if (match) {
      return match[1].trim().toLowerCase();
    }
  }
  return null;
}

function readPresetLang(presetName) {
  return readPresetField(presetName, "lang");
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

function escapeXml(val) {
  return String(val)
    .replace(/\r?\n/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeTypstContent(val) {
  return String(val)
    .replace(/\r?\n/g, " ")
    .replace(/([\\#\[\]$*_<>`@])/g, "\\$1");
}

function escapeMdInline(val) {
  return String(val)
    .replace(/\r?\n/g, " ")
    .replace(/([\\*_`\[\]<>$#])/g, "\\$1");
}

function replaceYamlKey(content, key, escapedValue, insertAfterKey) {
  const scalar = '(?:"(?:\\\\.|[^"\\\\])*"|\'(?:[^\']|\'\')*\'|[^\\r\\n#]+?)';
  const rx = new RegExp("^(" + key + ":\\s*)" + scalar + "(\\s*(?:#.*)?)$", "m");
  if (rx.test(content)) {
    return content.replace(rx, (_m, p1, p2) => p1 + '"' + escapedValue + '"' + p2);
  }
  if (insertAfterKey) {
    const anchorRx = new RegExp("^(" + insertAfterKey + ":[^\\r\\n]*)$", "m");
    if (anchorRx.test(content)) {
      return content.replace(anchorRx, (_m, p1) => p1 + "\n" + key + ': "' + escapedValue + '"');
    }
  }
  return content;
}

function buildIndonesianCover(title, dateStr) {
  const safeTitle = title || "Laporan Akademik dan Penelitian";
  const safeDate = dateStr || "2026";
  const mdTitle = escapeMdInline(safeTitle);
  const typstDate = escapeTypstContent(safeDate);
  const xmlDate = escapeXml(safeDate);
  return [
    "# KATA PENGANTAR {-}",
    "",
    'Puji syukur ke hadirat Tuhan Yang Maha Esa atas terselesaikannya penyusunan dokumen berjudul **"' + mdTitle + '"**.',
    "",
    "Dokumen ini disusun menggunakan pipeline Nyerast berbasis Markdown modular, Pandoc, Typst, dan OpenXML untuk menghasilkan keluaran PDF serta DOCX yang konsisten.",
    "",
    "Ucapan terima kasih disampaikan kepada dosen pembimbing, rekan sejawat, serta pihak institusi yang telah memberikan dukungan dan masukan selama penyusunan naskah ini.",
    "",
    "```{=typst}",
    "#v(0.8cm)",
    "#align(right)[",
    "  " + typstDate,
    "",
    "  #v(1cm)",
    "  Penulis",
    "]",
    "#pagebreak()",
    "#outline(",
    '  title: [#align(center)[#text(size: 14pt, weight: "bold")[#toc-title]]],',
    "  depth: 3,",
    ")",
    "#context {",
    "  if opt-list-of-figures {",
    "    let imgs = query(figure.where(kind: image))",
    "    if imgs.len() > 0 {",
    "      pagebreak()",
    "      outline(",
    '        title: align(center)[#text(size: 14pt, weight: "bold")[#lof-title]],',
    "        target: figure.where(kind: image),",
    "      )",
    "    }",
    "  }",
    "  if opt-list-of-tables {",
    "    let tbls = query(figure.where(kind: table))",
    "    if tbls.len() > 0 {",
    "      pagebreak()",
    "      outline(",
    '        title: align(center)[#text(size: 14pt, weight: "bold")[#lot-title]],',
    "        target: figure.where(kind: table),",
    "      )",
    "    }",
    "  }",
    "}",
    "#pagebreak()",
    '#set page(numbering: "1")',
    "#counter(page).update(1)",
    "```",
    "",
    "```{=openxml}",
    '<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="454"/></w:pPr><w:r><w:t>' + xmlDate + "</w:t></w:r></w:p>",
    '<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="567"/></w:pPr><w:r><w:t>Penulis</w:t></w:r></w:p>',
    "```",
    ""
  ].join("\n");
}

function buildIndonesianStarterChapter() {
  return [
    "# PENDAHULUAN",
    "",
    "## Latar Belakang",
    "",
    "Tuliskan latar belakang masalah, konteks penelitian, dan bukti pendukung utama di sini [@knuth1984texbook].",
    "",
    "## Rumusan Masalah",
    "",
    "1. Bagaimana rancangan sistem atau metode penelitian menyelesaikan permasalahan utama?",
    "2. Sejauh mana evaluasi empiris memvalidasi kinerja rancangan yang diusulkan?",
    "",
    "## Tujuan",
    "",
    "Menyusun analisis, perancangan, dan evaluasi terukur berdasarkan data serta literatur yang terverifikasi.",
    ""
  ].join("\n");
}

function initProject(options = {}) {
  const opts = Object.assign({}, options);
  options = opts;
  const targetDir = opts.targetDir ? path.resolve(opts.targetDir) : process.cwd();
  const silent = Boolean(options.silent);
  const ejectTemplate = Boolean(options.ejectTemplate || options.eject_template);
  const overwriteAuthorFiles = Boolean(options.overwriteAuthorFiles || options.overwrite_author_files);
  const isTruthy = (val) => val === true || val === "true";
  const escapeYamlStr = (val) => String(val)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, " ");

  if (options.preset) {
    const validPresets = listAvailablePresets();
    if (validPresets.length > 0 && !validPresets.includes(options.preset)) {
      const msg = "Unknown preset '" + options.preset + "'. Available presets: " + validPresets.join(", ");
      if (!silent) {
        console.error("[ERROR] " + msg);
      }
      return {
        success: false,
        exitCode: 1,
        targetDir,
        copiedFiles: [],
        message: msg
      };
    }
  }

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const templateDir = options.templateDir !== undefined ? options.templateDir : findTemplateDir();
  const metaPath = path.join(targetDir, "metadata.yml");
  const workspaceExists = fs.existsSync(metaPath);

  if (workspaceExists && !overwriteAuthorFiles) {
    if (ejectTemplate) {
      if (!templateDir) {
        if (!silent) {
          console.error("[ERROR] Bundled template directory not found; cannot eject template files.");
        }
        return {
          success: false,
          exitCode: 1,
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
        if (fs.existsSync(srcFile) && (!fs.existsSync(destFile) || options.force)) {
          copyRecursiveSync(srcFile, destFile);
          ejected.push(f);
          if (!silent) console.log("  [EJECTED] " + f);
        }
      }
      return {
        success: true,
        exitCode: 0,
        ejectedOnly: true,
        targetDir,
        copiedFiles: ejected,
        message: "Ejected template files into existing workspace without modifying author files."
      };
    }

    const msg = options.force
      ? "Refusing to overwrite existing author files with --force alone. Pass --overwrite-author-files to replace author files, or --eject-template --force to update layout templates only."
      : "A document workspace already exists in this directory (metadata.yml found). Pass --overwrite-author-files to replace author files, or --eject-template to copy layout templates.";
    if (!silent) {
      console.error("[ERROR] " + msg);
    }
    return {
      success: false,
      exitCode: 1,
      alreadyExists: true,
      targetDir,
      copiedFiles: [],
      message: msg
    };
  }

  const copiedFiles = [];
  const filesToCopy = ejectTemplate
    ? [...AUTHOR_FILES, ...EJECT_TEMPLATE_FILES]
    : [...AUTHOR_FILES];
  const hadCover = fs.existsSync(path.join(targetDir, "cover.md"));
  const hadChapters = fs.existsSync(path.join(targetDir, "chapters"));

  const rawLang = options.lang !== undefined ? options.lang : readPresetLang(options.preset);
  const resolvedLang = rawLang ? String(rawLang).trim().toLowerCase() : null;
  if (templateDir) {
    if (!silent) console.log("Initializing workspace from: " + templateDir + " ...\n");
    for (const f of filesToCopy) {
      const srcFile = path.join(templateDir, f);
      const destFile = path.join(targetDir, f);
      const isAuthorFile = AUTHOR_FILES.includes(f);
      const allowOverwrite = isAuthorFile ? overwriteAuthorFiles : Boolean(options.force || overwriteAuthorFiles);
      if (fs.existsSync(srcFile) && (!fs.existsSync(destFile) || allowOverwrite)) {
        copyRecursiveSync(srcFile, destFile);
        copiedFiles.push(f);
        if (!silent) console.log("  [COPIED] " + f);
      }
    }
  } else {
    const defaultMeta = `---
title: "${escapeYamlStr(options.title || "Academic Research Report")}"
subtitle: "Technical Documentation and Analysis"
lang: "${escapeYamlStr(resolvedLang || "en")}"
author:
  - name: "${escapeYamlStr(options.authorName || "Author Name")}"
    nim: "${escapeYamlStr(options.authorId || "1234567890")}"
date: "${escapeYamlStr(options.year || "2026")}"
institution: "${escapeYamlStr(options.institution || "University / Institution")}"
faculty: "${escapeYamlStr(options.faculty || "Faculty of Engineering")}"
department: "${escapeYamlStr(options.department || "Department of Computer Science")}"
year: "${escapeYamlStr(options.year || "2026")}"
preset: "${escapeYamlStr(options.preset || "standard")}"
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

  if (resolvedLang === "id") {
    if (!hadCover || overwriteAuthorFiles) {
      const coverPath = path.join(targetDir, "cover.md");
      fs.writeFileSync(coverPath, buildIndonesianCover(options.title, options.date || options.year || "2026"), "utf8");
    }
    if (!hadChapters || overwriteAuthorFiles) {
      const chaptersDir = path.join(targetDir, "chapters");
      if (fs.existsSync(chaptersDir)) {
        for (const existing of fs.readdirSync(chaptersDir)) {
          if (/^chapter\d+.*\.md$/i.test(existing)) {
            fs.rmSync(path.join(chaptersDir, existing), { force: true });
          }
        }
      } else {
        fs.mkdirSync(chaptersDir, { recursive: true });
      }
      fs.writeFileSync(path.join(chaptersDir, "bab1-pendahuluan.md"), buildIndonesianStarterChapter(), "utf8");
    }
  } else if (options.title && (!hadCover || overwriteAuthorFiles)) {
    const coverPath = path.join(targetDir, "cover.md");
    if (fs.existsSync(coverPath)) {
      const coverContent = fs.readFileSync(coverPath, "utf8");
      const updatedCover = coverContent.replace(
        /\*\*"[^"]*"\*\*/,
        () => '**"' + escapeMdInline(options.title) + '"**'
      );
      if (updatedCover !== coverContent) {
        fs.writeFileSync(coverPath, updatedCover, "utf8");
      }
    }
  }

  const shouldCustomizeMeta = Boolean(
    resolvedLang === "id" ||
    options.title || options.preset || options.author || options.authorName || options.authorId ||
    options.institution || options.faculty || options.department || options.year || options.lang ||
    options.doc_type || options.daftar_gambar !== undefined || options.daftar_tabel !== undefined ||
    options.list_of_figures !== undefined || options.list_of_tables !== undefined
  );

  if (fs.existsSync(metaPath) && shouldCustomizeMeta) {
    try {
      let metaContent = fs.readFileSync(metaPath, "utf8");
      const yamlScalar = '(?:"(?:\\\\.|[^"\\\\])*"|\'(?:[^\']|\'\')*\'|[^\\r\\n#]+?)';
      const authorNameRx = new RegExp("^(\\s*-\\s*name:\\s*)" + yamlScalar + "(\\s*(?:#.*)?)$", "m");
      const authorNimRx = new RegExp("^(\\s*nim:\\s*)" + yamlScalar + "(\\s*(?:#.*)?)$", "m");
      const presetLineRx = /^preset:\s*[^\r\n]*$/m;

      if (resolvedLang === "id") {
        if (!options.title) {
          metaContent = replaceYamlKey(metaContent, "title", escapeYamlStr("Laporan Akademik dan Penelitian"));
        }
        metaContent = replaceYamlKey(metaContent, "subtitle", escapeYamlStr("Dokumentasi Teknis dan Analisis Sistem"));
        if (!options.institution) {
          metaContent = replaceYamlKey(metaContent, "institution", escapeYamlStr("Nama Perguruan Tinggi / Institusi"));
        }
        if (!options.faculty) {
          metaContent = replaceYamlKey(metaContent, "faculty", escapeYamlStr("Fakultas Teknik dan Ilmu Komputer"));
        }
        metaContent = replaceYamlKey(metaContent, "course", escapeYamlStr("Proyek Penelitian dan Rekayasa"));
        metaContent = replaceYamlKey(metaContent, "lecturer", escapeYamlStr("Dr. Nama Pembimbing, M.T."));
        metaContent = replaceYamlKey(metaContent, "date", escapeYamlStr("Agustus 2026"));
        if (!options.author && !options.authorName) {
          metaContent = metaContent.replace(
            /^author:\r?\n(?:[ \t]*-[ \t]*name:[^\r\n]*\r?\n(?:[ \t]*nim:[^\r\n]*\r?\n)?)+/m,
            () => 'author:\n  - name: "Nama Penulis"\n    nim: "1234567890"\n'
          );
        }
      }

      if (options.title) {
        metaContent = replaceYamlKey(metaContent, "title", escapeYamlStr(options.title));
      }
      if (options.preset) {
        metaContent = replaceYamlKey(metaContent, "preset", escapeYamlStr(options.preset));
        if (!options.doc_type && (options.preset.startsWith("jurnal-") || readPresetField(options.preset, "doc_type") === "journal")) {
          options.doc_type = "journal";
        }
      }
      if (options.doc_type) {
        if (/^doc_type:/m.test(metaContent)) {
          metaContent = replaceYamlKey(metaContent, "doc_type", escapeYamlStr(options.doc_type));
        } else {
          const escapedDocType = escapeYamlStr(options.doc_type);
          metaContent = metaContent.replace(presetLineRx, (match) => 'doc_type: "' + escapedDocType + '"\n' + match);
        }
        if (options.doc_type === "journal" && readPresetField(options.preset, "citation_style") !== "apa") {
          if (!/^csl:/m.test(metaContent)) {
            metaContent = metaContent.replace(/^doc_type:\s*"journal"/m, (match) => match + '\ncsl: "ieee.csl"\ncitation_style: "ieee"');
          }
        }
      }
      if (options.institution) {
        metaContent = replaceYamlKey(metaContent, "institution", escapeYamlStr(options.institution), "course");
      }
      if (options.faculty) {
        metaContent = replaceYamlKey(metaContent, "faculty", escapeYamlStr(options.faculty), "institution");
      }
      if (options.department) {
        metaContent = replaceYamlKey(metaContent, "department", escapeYamlStr(options.department), "faculty");
      }
      if (options.year) {
        metaContent = replaceYamlKey(metaContent, "year", escapeYamlStr(options.year), "faculty");
      }
      const auth = options.author || options.authorName;
      const authorBlockRx = /^author:\r?\n(?:[ \t]*-[ \t]*name:[^\r\n]*\r?\n(?:[ \t]+(?![ \t]*-)[^\r\n]*\r?\n)*)+/m;
      if (auth) {
        const existingBlockMatch = metaContent.match(authorBlockRx);
        let resolvedId = options.authorId;
        if (!resolvedId && existingBlockMatch) {
          const nimInBlock = existingBlockMatch[0].match(/^\s*nim:\s*["']?([^"'\r\n#]+?)["']?\s*(?:#.*)?$/m);
          if (nimInBlock) {
            resolvedId = nimInBlock[1].trim();
          }
        }
        const escapedAuth = escapeYamlStr(auth);
        const escapedId = escapeYamlStr(resolvedId || "1234567890");
        const singleAuthorBlock = 'author:\n  - name: "' + escapedAuth + '"\n    nim: "' + escapedId + '"\n';
        if (authorBlockRx.test(metaContent)) {
          metaContent = metaContent.replace(authorBlockRx, () => singleAuthorBlock);
        } else {
          metaContent = metaContent.replace(authorNameRx, (_m, p1, p2) => p1 + '"' + escapedAuth + '"' + p2);
          if (options.authorId) {
            metaContent = metaContent.replace(authorNimRx, (_m, p1, p2) => p1 + '"' + escapedId + '"' + p2);
          }
        }
      } else if (options.authorId) {
        const escapedId = escapeYamlStr(options.authorId);
        metaContent = metaContent.replace(authorNimRx, (_m, p1, p2) => p1 + '"' + escapedId + '"' + p2);
      }
      if (resolvedLang) {
        if (/^lang:/m.test(metaContent)) {
          metaContent = replaceYamlKey(metaContent, "lang", escapeYamlStr(resolvedLang));
        } else {
          const escapedLang = escapeYamlStr(resolvedLang);
          metaContent = metaContent.replace(presetLineRx, (match) => 'lang: "' + escapedLang + '"\n' + match);
        }
      }
      if (options.list_of_figures !== undefined) {
        const val = isTruthy(options.list_of_figures) ? "true" : "false";
        if (/^list_of_figures:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_figures:\s*(true|false)/m, () => "list_of_figures: " + val);
        } else {
          metaContent = metaContent.replace(presetLineRx, (match) => "list_of_figures: " + val + "\n" + match);
        }
      }
      if (options.list_of_tables !== undefined) {
        const val = isTruthy(options.list_of_tables) ? "true" : "false";
        if (/^list_of_tables:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_tables:\s*(true|false)/m, () => "list_of_tables: " + val);
        } else {
          metaContent = metaContent.replace(presetLineRx, (match) => "list_of_tables: " + val + "\n" + match);
        }
      }
      if (options.daftar_gambar !== undefined && options.list_of_figures === undefined) {
        const val = isTruthy(options.daftar_gambar) ? "true" : "false";
        if (/^daftar_gambar:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^daftar_gambar:\s*(true|false)/m, () => "daftar_gambar: " + val);
        } else if (/^list_of_figures:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_figures:\s*(true|false)/m, () => "list_of_figures: " + val + "\ndaftar_gambar: " + val);
        } else {
          metaContent = metaContent.replace(presetLineRx, (match) => "daftar_gambar: " + val + "\n" + match);
        }
      }
      if (options.daftar_tabel !== undefined && options.list_of_tables === undefined) {
        const val = isTruthy(options.daftar_tabel) ? "true" : "false";
        if (/^daftar_tabel:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^daftar_tabel:\s*(true|false)/m, () => "daftar_tabel: " + val);
        } else if (/^list_of_tables:\s*(true|false)/m.test(metaContent)) {
          metaContent = metaContent.replace(/^list_of_tables:\s*(true|false)/m, () => "list_of_tables: " + val + "\ndaftar_tabel: " + val);
        } else {
          metaContent = metaContent.replace(presetLineRx, (match) => "daftar_tabel: " + val + "\n" + match);
        }
      }
      fs.writeFileSync(metaPath, metaContent, "utf8");
    } catch (err) {
      const msg = "Failed to customize metadata.yml: " + err.message;
      if (!silent) {
        console.error("[ERROR] " + msg);
      }
      return {
        success: false,
        exitCode: 1,
        targetDir,
        copiedFiles,
        message: msg
      };
    }
  }

  return {
    success: true,
    exitCode: 0,
    targetDir,
    copiedFiles,
    message: "Document workspace initialized successfully."
  };
}

function showInitHelp() {
  console.log([
    "Usage: nyerast init [dir] [options]",
    "",
    "Options:",
    "  --preset <id>                Select a formatting preset",
    "  --title <text>               Set manuscript title",
    "  --author <name>              Set primary author name",
    "  --author-id <id>             Set author/student identifier",
    "  --institution <name>         Set institution name",
    "  --faculty <name>             Set faculty or school name",
    "  --department <name>          Set department or study program",
    "  --year <year>                Set academic year",
    "  --lang <en|id>               Set document language",
    "  --doc-type <thesis|journal>  Set document layout mode",
    "  --list-of-figures            Enable List of Figures (alias: --daftar-gambar)",
    "  --list-of-tables             Enable List of Tables (alias: --daftar-tabel)",
    "  --eject-template             Copy template.typ, docx.lua, reference.docx, and CSL styles",
    "  --force, -f                  Overwrite existing ejected template files with --eject-template",
    "  --overwrite-author-files     Explicitly overwrite existing author files"
  ].join("\n"));
}

function run(argv = []) {
  const options = {};
  let targetName = null;
  const valueFlags = {
    "--preset": "preset",
    "--title": "title",
    "--author": "author",
    "--author-id": "authorId",
    "--institution": "institution",
    "--faculty": "faculty",
    "--department": "department",
    "--year": "year",
    "--lang": "lang",
    "--doc-type": "doc_type"
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      showInitHelp();
      return 0;
    }
    const eqIdx = arg.indexOf("=");
    const flagName = eqIdx !== -1 ? arg.slice(0, eqIdx) : arg;
    const inlineVal = eqIdx !== -1 ? arg.slice(eqIdx + 1) : null;

    if (Object.prototype.hasOwnProperty.call(valueFlags, flagName)) {
      let val;
      if (inlineVal !== null) {
        val = inlineVal;
      } else {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("-")) {
          console.error("[ERROR] Missing value for " + flagName);
          return 1;
        }
        val = next;
        i++;
      }
      if (!val.trim()) {
        console.error("[ERROR] Empty value for " + flagName);
        return 1;
      }
      options[valueFlags[flagName]] = val;
    } else if (flagName === "--list-of-figures") {
      options.list_of_figures = inlineVal !== null ? inlineVal.toLowerCase() === "true" : true;
    } else if (arg === "--no-list-of-figures") {
      options.list_of_figures = false;
    } else if (flagName === "--list-of-tables") {
      options.list_of_tables = inlineVal !== null ? inlineVal.toLowerCase() === "true" : true;
    } else if (arg === "--no-list-of-tables") {
      options.list_of_tables = false;
    } else if (flagName === "--daftar-gambar") {
      options.daftar_gambar = inlineVal !== null ? inlineVal.toLowerCase() === "true" : true;
    } else if (arg === "--no-daftar-gambar") {
      options.daftar_gambar = false;
    } else if (flagName === "--daftar-tabel") {
      options.daftar_tabel = inlineVal !== null ? inlineVal.toLowerCase() === "true" : true;
    } else if (arg === "--no-daftar-tabel") {
      options.daftar_tabel = false;
    } else if (arg === "--eject-template") {
      options.ejectTemplate = true;
    } else if (arg === "--overwrite-author-files") {
      options.overwriteAuthorFiles = true;
    } else if (arg === "--force" || arg === "-f") {
      options.force = true;
    } else if (arg.startsWith("-")) {
      console.error("[ERROR] Unknown option for init: " + arg);
      return 1;
    } else if (!targetName) {
      targetName = arg;
    } else {
      console.error("[ERROR] Unexpected positional argument for init: " + arg);
      return 1;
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
    return 0;
  }
  return res.exitCode || 1;
}

module.exports = {
  run,
  initProject,
  listAvailablePresets,
  buildIndonesianCover,
  escapeXml,
  escapeTypstContent,
  escapeMdInline,
  AUTHOR_FILES,
  EJECT_TEMPLATE_FILES
};
