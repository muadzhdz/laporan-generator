"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasCommand(cmd) {
  const res = spawnSync(cmd, ["--version"], { stdio: "ignore" });
  return !res.error && res.status === 0;
}

function runCli(args, cwd = ROOT) {
  return spawnSync(process.execPath, [path.join(ROOT, "bin/nyerast.js"), ...args], {
    cwd,
    encoding: "utf8"
  });
}

async function runTests() {
  console.log("Running Nyerast engine, CLI, and rebrand test suite...");

  const buildMod = require("../lib/build");
  const presetMod = require("../lib/preset");
  const cleanMod = require("../lib/clean");
  const viewMod = require("../lib/view");
  const watchMod = require("../lib/watch");
  const setupMod = require("../lib/setup");
  const initMod = require("../lib/init");
  const syncHosts = require("../lib/sync-hosts");
  const uninstallMod = require("../lib/uninstall");

  const tmpRoot = makeTempDir("nyerast-engine-test-");
  try {
    // AC-1: YAML scalar extraction, natural sort, journal vs thesis collection, temp cleanup
    const sampleMeta = [
      'title: "Test Document"',
      'preset: "itb-ta" # inline comment',
      "doc_type: 'journal'   # comment with spaces",
      "csl: ieee # IEEE citation style\r"
    ].join("\n");
    const metaFile = path.join(tmpRoot, "meta.yml");
    fs.writeFileSync(metaFile, sampleMeta, "utf8");
    assert.strictEqual(buildMod.extractYamlScalar("preset|margin_preset", metaFile), "itb-ta");
    assert.strictEqual(buildMod.extractYamlScalar("doc_type", metaFile), "journal");
    assert.strictEqual(buildMod.extractYamlScalar("csl|citation_style", metaFile), "ieee");

    const sorted = ["chapter10-end.md", "chapter2-lit.md", "chapter1-intro.md"].sort(buildMod.naturalCompare);
    assert.deepStrictEqual(sorted, ["chapter1-intro.md", "chapter2-lit.md", "chapter10-end.md"]);

    const emptyThesisDir = path.join(tmpRoot, "empty-thesis");
    fs.mkdirSync(path.join(emptyThesisDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(emptyThesisDir, "metadata.yml"), 'title: "Empty"\npreset: standard\n', "utf8");
    assert.throws(
      () => buildMod.collectInputFiles(emptyThesisDir, "thesis"),
      /No markdown chapter files/i
    );

    const englishThesisDir = path.join(tmpRoot, "english-thesis");
    fs.mkdirSync(path.join(englishThesisDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(englishThesisDir, "cover.md"), "# PREFACE {-}\n", "utf8");
    fs.writeFileSync(path.join(englishThesisDir, "chapters", "chapter10-appendix.md"), "# Appendix\n", "utf8");
    fs.writeFileSync(path.join(englishThesisDir, "chapters", "chapter2-methods.md"), "# Methods\n", "utf8");
    fs.writeFileSync(path.join(englishThesisDir, "chapters", "chapter1-intro.md"), "# Intro\n", "utf8");
    const englishThesisFiles = buildMod.collectInputFiles(englishThesisDir, "thesis");
    assert.deepStrictEqual(
      englishThesisFiles.map((f) => path.basename(f)),
      ["cover.md", "chapter1-intro.md", "chapter2-methods.md", "chapter10-appendix.md"]
    );

    const legacyBabDir = path.join(tmpRoot, "legacy-bab-thesis");
    fs.mkdirSync(path.join(legacyBabDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(legacyBabDir, "chapters", "bab2-isi.md"), "# Isi\n", "utf8");
    fs.writeFileSync(path.join(legacyBabDir, "chapters", "bab1-pendahuluan.md"), "# Pendahuluan\n", "utf8");
    assert.deepStrictEqual(
      buildMod.collectInputFiles(legacyBabDir, "thesis").map((f) => path.basename(f)),
      ["bab1-pendahuluan.md", "bab2-isi.md"]
    );

    assert.strictEqual(buildMod.sanitizeOutputName("Thesis"), "Thesis");
    assert.strictEqual(buildMod.sanitizeOutputName("Thesis.pdf"), "Thesis");
    assert.strictEqual(buildMod.sanitizeOutputName("Thesis.docx"), "Thesis");
    for (const unsafe of ["", "   ", "../evil", "a/b", "a\\b", "C:evil", ".", "..", ".hidden", ".pdf", "bad\x00name"]) {
      assert.throws(() => buildMod.sanitizeOutputName(unsafe), /Invalid output_name/, "Must reject unsafe output_name: " + JSON.stringify(unsafe));
    }

    const localeStage = path.join(tmpRoot, "locale-stage");
    fs.cpSync(path.join(ROOT, "locales"), path.join(localeStage, "locales"), { recursive: true });
    fs.cpSync(path.join(ROOT, "presets"), path.join(localeStage, "presets"), { recursive: true });

    fs.writeFileSync(path.join(localeStage, "metadata.yml"), 'title: "En"\npreset: "standard"\n', "utf8");
    const enSettings = buildMod.resolveDocumentSettings(localeStage);
    assert.strictEqual(enSettings.lang, "en");
    assert.strictEqual(enSettings.referenceSectionTitle, "REFERENCES");
    assert.strictEqual(enSettings.outputName, "Document");

    fs.writeFileSync(path.join(localeStage, "metadata.yml"), 'title: "Id"\npreset: "ui-skripsi"\n', "utf8");
    const idPresetSettings = buildMod.resolveDocumentSettings(localeStage);
    assert.strictEqual(idPresetSettings.lang, "id");
    assert.strictEqual(idPresetSettings.referenceSectionTitle, "DAFTAR PUSTAKA");

    fs.writeFileSync(path.join(localeStage, "metadata.yml"), 'title: "Override"\npreset: "ui-skripsi"\nlang: "en"\n', "utf8");
    const overrideSettings = buildMod.resolveDocumentSettings(localeStage);
    assert.strictEqual(overrideSettings.lang, "en");
    assert.strictEqual(overrideSettings.referenceSectionTitle, "REFERENCES");

    fs.writeFileSync(path.join(localeStage, "metadata.yml"), 'title: "Fallback"\npreset: "standard"\nlang: "zz"\n', "utf8");
    const fallbackSettings = buildMod.resolveDocumentSettings(localeStage);
    assert.strictEqual(fallbackSettings.lang, "en");

    const traversalLocale = buildMod.resolveLocaleFile(localeStage, "../../metadata");
    assert.strictEqual(traversalLocale.lang, "en");
    assert.strictEqual(path.basename(traversalLocale.localeFile), "en.yml");

    const idInitDir = path.join(tmpRoot, "init-ui-skripsi");
    initMod.initProject({ targetDir: idInitDir, preset: "ui-skripsi", silent: true });
    fs.cpSync(path.join(ROOT, "locales"), path.join(idInitDir, "locales"), { recursive: true });
    fs.cpSync(path.join(ROOT, "presets"), path.join(idInitDir, "presets"), { recursive: true });
    const idInitSettings = buildMod.resolveDocumentSettings(idInitDir);
    assert.strictEqual(idInitSettings.lang, "id");
    assert.strictEqual(idInitSettings.referenceSectionTitle, "DAFTAR PUSTAKA");

    const precInitDir = path.join(tmpRoot, "init-flag-precedence");
    initMod.initProject({ targetDir: precInitDir, list_of_figures: false, daftar_gambar: true, silent: true });
    fs.cpSync(path.join(ROOT, "locales"), path.join(precInitDir, "locales"), { recursive: true });
    fs.cpSync(path.join(ROOT, "presets"), path.join(precInitDir, "presets"), { recursive: true });
    const precInitSettings = buildMod.resolveDocumentSettings(precInitDir);
    assert.strictEqual(precInitSettings.showListOfFigures, false);

    fs.writeFileSync(
      path.join(localeStage, "metadata.yml"),
      'title: "FlagPrec"\npreset: "standard"\ndaftar_gambar: true\nlist_of_figures: false\ndaftar_tabel: true\n',
      "utf8"
    );
    const flagSettings = buildMod.resolveDocumentSettings(localeStage);
    assert.strictEqual(flagSettings.showListOfFigures, false);
    assert.strictEqual(flagSettings.showListOfTables, true);

    const journalDir = path.join(tmpRoot, "journal-sample");
    fs.mkdirSync(path.join(journalDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(journalDir, "cover.md"), "cover", "utf8");
    fs.writeFileSync(path.join(journalDir, "chapters", "02-methods.md"), "# Methods\n", "utf8");
    fs.writeFileSync(path.join(journalDir, "chapters", "01-intro.md"), "# Intro\n", "utf8");
    fs.writeFileSync(path.join(journalDir, "chapters", "10-refs.md"), "# End\n", "utf8");
    const journalFiles = buildMod.collectInputFiles(journalDir, "journal");
    assert.deepStrictEqual(
      journalFiles.map((f) => path.basename(f)),
      ["01-intro.md", "02-methods.md", "10-refs.md"]
    );

    let capturedTmp = null;
    assert.throws(() => {
      buildMod.buildPdf(emptyThesisDir, {
        onTempDirCreated: (dir) => { capturedTmp = dir; }
      });
    });
    if (capturedTmp) {
      assert.strictEqual(fs.existsSync(capturedTmp), false, "Temp dir must be removed on failure");
    }

    if (hasCommand("pandoc") && hasCommand("typst")) {
      const pdfRes = buildMod.buildPdf(path.join(ROOT, "templates/default"), {
        outputDir: path.join(tmpRoot, "tpl-out")
      });
      assert.strictEqual(path.basename(pdfRes.outputPath), "Document.pdf");
      assert.ok(fs.existsSync(pdfRes.outputPath));
      assert.ok(fs.statSync(pdfRes.outputPath).size > 10000);

      const docxRes = buildMod.buildDocx(path.join(ROOT, "templates/default"), {
        outputDir: path.join(tmpRoot, "tpl-out")
      });
      assert.strictEqual(path.basename(docxRes.outputPath), "Document.docx");
      assert.ok(fs.existsSync(docxRes.outputPath));
      assert.ok(fs.statSync(docxRes.outputPath).size > 5000);

      const customDir = path.join(tmpRoot, "custom-out-proj");
      initMod.initProject({ targetDir: customDir, silent: true });
      const customMetaPath = path.join(customDir, "metadata.yml");
      fs.writeFileSync(
        customMetaPath,
        fs.readFileSync(customMetaPath, "utf8").replace('preset: "standard"', 'output_name: "CustomThesis.pdf"\npreset: "standard"'),
        "utf8"
      );
      const customPdfRes = buildMod.buildPdf(customDir, { silent: true });
      assert.strictEqual(path.basename(customPdfRes.outputPath), "CustomThesis.pdf");
      assert.ok(fs.existsSync(path.join(customDir, "CustomThesis.pdf")));
    }
    console.log("  ✔ [AC-1] lib/build.js core engine checks passed");

    // AC-2: preset, clean, view, watch
    const presetList = presetMod.listPresets(ROOT);
    assert.ok(presetList.some((p) => p.id === "itb-ta"));
    assert.ok(presetList.some((p) => p.id === "jurnal-uajy"));

    const showValid = presetMod.runPreset(["show", "itb-ta"], { cwd: ROOT, silent: true });
    assert.strictEqual(showValid.exitCode, 0);
    assert.ok(showValid.output.includes("itb-ta") || showValid.output.includes("margin"));

    const showInvalid = presetMod.runPreset(["show", "nonexistent-preset-xyz"], { cwd: ROOT, silent: true });
    assert.notStrictEqual(showInvalid.exitCode, 0);

    const diffValid = presetMod.runPreset(["diff", "itb-ta", "ui-skripsi"], { cwd: ROOT, silent: true });
    assert.strictEqual(diffValid.exitCode, 0);

    const diffInvalid = presetMod.runPreset(["diff", "nonexistent-preset-xyz"], { cwd: ROOT, silent: true });
    assert.notStrictEqual(diffInvalid.exitCode, 0);

    const applyDir = path.join(tmpRoot, "apply-proj");
    fs.mkdirSync(applyDir, { recursive: true });
    fs.writeFileSync(path.join(applyDir, "metadata.yml"), 'title: "Demo"\nmargin_preset: standard\n', "utf8");
    const applyRes = presetMod.runPreset(["apply", "itb-ta"], { cwd: applyDir, silent: true });
    assert.strictEqual(applyRes.exitCode, 0);
    const updatedMeta = fs.readFileSync(path.join(applyDir, "metadata.yml"), "utf8");
    assert.ok(/^preset:\s*"itb-ta"/m.test(updatedMeta));

    const applyMissingDir = path.join(tmpRoot, "no-meta");
    fs.mkdirSync(applyMissingDir, { recursive: true });
    assert.notStrictEqual(presetMod.runPreset(["apply", "itb-ta"], { cwd: applyMissingDir, silent: true }).exitCode, 0);

    const badPresetPath = path.join(tmpRoot, "bad-preset.yml");
    fs.writeFileSync(badPresetPath, "margin_top: invalid\n", "utf8");
    const valGood = presetMod.runPreset(["validate", "itb-ta"], { cwd: ROOT, silent: true });
    assert.strictEqual(valGood.exitCode, 0);
    const valBad = presetMod.runPreset(["validate", badPresetPath], { cwd: ROOT, silent: true });
    assert.notStrictEqual(valBad.exitCode, 0);

    const cleanDir = path.join(tmpRoot, "clean-proj");
    fs.mkdirSync(path.join(cleanDir, "chapters"), { recursive: true });
    fs.mkdirSync(path.join(cleanDir, "tmp"), { recursive: true });
    fs.writeFileSync(path.join(cleanDir, "metadata.yml"), 'title: "Clean"\noutput_name: "CustomDoc"\n', "utf8");
    fs.writeFileSync(path.join(cleanDir, "CustomDoc.pdf"), "pdf", "utf8");
    fs.writeFileSync(path.join(cleanDir, "Document.pdf"), "pdf", "utf8");
    fs.writeFileSync(path.join(cleanDir, "Document.docx"), "docx", "utf8");
    fs.writeFileSync(path.join(cleanDir, "tmp", "scratch.txt"), "tmp", "utf8");
    fs.writeFileSync(path.join(cleanDir, "chapters", "chapter1.md"), "# Keep me\n", "utf8");
    const cleanRes = cleanMod.runClean({ cwd: cleanDir, silent: true });
    assert.strictEqual(cleanRes.exitCode, 0);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "CustomDoc.pdf")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "Document.pdf")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "Document.docx")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "tmp")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "chapters", "chapter1.md")), true);

    const unsafeOutDir = path.join(tmpRoot, "unsafe-output-name");
    fs.mkdirSync(path.join(unsafeOutDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(unsafeOutDir, "metadata.yml"), 'title: "Bad"\noutput_name: "../escape"\n', "utf8");
    fs.writeFileSync(path.join(unsafeOutDir, "Document.pdf"), "keep", "utf8");
    assert.throws(() => buildMod.buildPdf(unsafeOutDir, { silent: true }), /Invalid output_name/);
    const unsafeClean = cleanMod.runClean({ cwd: unsafeOutDir, silent: true });
    assert.strictEqual(unsafeClean.exitCode, 1);
    assert.strictEqual(fs.existsSync(path.join(unsafeOutDir, "Document.pdf")), true);
    const unsafeView = viewMod.runView({ cwd: unsafeOutDir, silent: true });
    assert.strictEqual(unsafeView.exitCode, 1);
    assert.throws(() => watchMod.runWatch([unsafeOutDir]), /Invalid output_name/);

    const viewMissing = viewMod.runView({ cwd: cleanDir, silent: true });
    assert.notStrictEqual(viewMissing.exitCode, 0);

    const viewDir = path.join(tmpRoot, "view-missing-bin");
    fs.mkdirSync(viewDir, { recursive: true });
    fs.writeFileSync(path.join(viewDir, "Document.pdf"), "%PDF-1.4\n", "utf8");
    const viewNoViewer = viewMod.runView({
      cwd: viewDir,
      silent: true,
      viewer: { cmd: "nyerast-nonexistent-pdf-viewer-bin", args: [path.join(viewDir, "Document.pdf")] }
    });
    assert.strictEqual(viewNoViewer.exitCode, 1);

    assert.strictEqual(watchMod.shouldIgnoreWatchPath("Document.pdf"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("Document.docx"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("Laporan.pdf"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("Laporan.docx"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath(".git/index"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("tmp/out.typ"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("chapters/chapter1-introduction.md"), false);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("metadata.yml"), false);
    console.log("  ✔ [AC-2] lib/preset.js, clean.js, view.js, watch.js checks passed");

    // AC-3: Removed legacy files, bin/nyerast.js, package.json
    for (const removed of ["build.sh", "build-docx.sh", "laporan", "laporan.ps1", "Makefile", "bin/laporan-generator.js"]) {
      assert.strictEqual(fs.existsSync(path.join(ROOT, removed)), false, removed + " must be removed");
    }
    assert.strictEqual(fs.existsSync(path.join(ROOT, "bin/nyerast.js")), true);
    assert.strictEqual(fs.existsSync(path.join(ROOT, "bin/mcp-server.js")), true);

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    assert.strictEqual(pkg.name, "nyerast");
    assert.strictEqual(pkg.version, "0.1.2");
    assert.strictEqual(pkg.main, "bin/nyerast.js");
    assert.deepStrictEqual(pkg.bin, {
      nyerast: "bin/nyerast.js",
      "nyerast-mcp": "bin/mcp-server.js"
    });
    assert.strictEqual(pkg.dependencies, undefined);

    const verRes = runCli(["--version"]);
    assert.strictEqual(verRes.status, 0);
    assert.strictEqual(verRes.stdout.trim(), pkg.version);

    const helpRes = runCli(["help"]);
    assert.strictEqual(helpRes.status, 0);
    assert.ok(helpRes.stdout.includes("NYERAST"));
    assert.strictEqual(/PENGGUNAAN|KOMPILASI|Perintah tidak dikenal/i.test(helpRes.stdout), false);
    assert.strictEqual(helpRes.stdout.includes("Laporan.pdf"), false, "nyerast help must not reference Laporan.pdf");
    assert.strictEqual(helpRes.stdout.includes("Document.pdf"), true, "nyerast help must reference Document.pdf");

    const unknownRes = runCli(["definitely-not-a-command"]);
    assert.strictEqual(unknownRes.status, 1);

    const unknownCitationsRes = runCli(["citations", "bogus"]);
    assert.strictEqual(unknownCitationsRes.status, 1);
    const helpCitationsRes = runCli(["citations"]);
    assert.strictEqual(helpCitationsRes.status, 0);

    const initDir = path.join(tmpRoot, "cli-init-test");
    const initCliRes = runCli(["init", initDir, "--preset", "standard"]);
    assert.strictEqual(initCliRes.status, 0, initCliRes.stderr);
    assert.ok(fs.existsSync(path.join(initDir, "metadata.yml")));
    assert.ok(fs.existsSync(path.join(initDir, "cover.md")));
    assert.ok(fs.existsSync(path.join(initDir, "chapters")));
    assert.ok(fs.existsSync(path.join(initDir, "references.bib")));
    for (const forbidden of ["scripts", "presets", "template.typ", "docx.lua", "reference.docx", "apa.csl", "ieee.csl"]) {
      assert.strictEqual(fs.existsSync(path.join(initDir, forbidden)), false, "Thin init must not copy " + forbidden);
    }

    fs.appendFileSync(path.join(initDir, "metadata.yml"), "\n# author-marker\n", "utf8");
    const ejectExistingRes = runCli(["init", initDir, "--eject-template"]);
    assert.strictEqual(ejectExistingRes.status, 0, ejectExistingRes.stderr);
    for (const tpl of ["template.typ", "docx.lua", "reference.docx", "apa.csl", "ieee.csl"]) {
      assert.strictEqual(fs.existsSync(path.join(initDir, tpl)), true, "--eject-template must copy " + tpl);
    }
    assert.ok(fs.readFileSync(path.join(initDir, "metadata.yml"), "utf8").includes("# author-marker"));

    const thinBuildDir = path.join(tmpRoot, "thin-build-proj");
    const thinInitRes = runCli(["init", thinBuildDir, "--preset", "standard"]);
    assert.strictEqual(thinInitRes.status, 0, thinInitRes.stderr);
    const statsCliRes = runCli(["stats", thinBuildDir, "--json"]);
    assert.strictEqual(statsCliRes.status, 0, statsCliRes.stderr);
    const statsTextRes = runCli(["stats", thinBuildDir]);
    assert.strictEqual(statsTextRes.status, 0, statsTextRes.stderr);
    assert.strictEqual(/STATISTIK DOKUMEN|Total Kata|Estimasi Halaman/i.test(statsTextRes.stdout), false);
    const doctorTextRes = runCli(["doctor", thinBuildDir]);
    assert.strictEqual(/SEHAT|Memeriksa|Ditemukan|tidak ditemukan/i.test(doctorTextRes.stdout + doctorTextRes.stderr), false);
    const auditTextRes = runCli(["audit", thinBuildDir]);
    assert.strictEqual(/Pola Tulisan|Ringkasan|Skor Heuristik/i.test(auditTextRes.stdout + auditTextRes.stderr), false);
    if (hasCommand("pandoc") && hasCommand("typst")) {
      const thinBuildRes = runCli(["build", thinBuildDir]);
      assert.strictEqual(thinBuildRes.status, 0, thinBuildRes.stderr);
      assert.ok(fs.existsSync(path.join(thinBuildDir, "Document.pdf")));
      assert.ok(fs.existsSync(path.join(thinBuildDir, "Document.docx")));
    }

    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/nyerast/resources/scripts")), false);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/nyerast/scripts/test_scripts.py")), false);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/nyerast/locales/doc/en.yml")), true);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/nyerast/locales/doc/id.yml")), true);
    assert.ok(pkg.files.includes("locales/"));

    const defaultChapters = fs.readdirSync(path.join(ROOT, "templates/default/chapters"));
    assert.ok(defaultChapters.includes("chapter1-introduction.md"));
    assert.strictEqual(defaultChapters.some((f) => /^bab/i.test(f)), false);

    const schemaJson = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/metadata.schema.json"), "utf8"));
    for (const prop of ["lang", "output_name", "list_of_figures", "list_of_tables"]) {
      assert.ok(schemaJson.properties[prop], "metadata.schema.json must define " + prop);
    }

    const stalePkgRoot = path.join(tmpRoot, "stale-pkg");
    fs.mkdirSync(path.join(stalePkgRoot, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(stalePkgRoot, "docs"), { recursive: true });
    fs.mkdirSync(path.join(stalePkgRoot, "presets"), { recursive: true });
    fs.mkdirSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/scripts"), { recursive: true });
    fs.mkdirSync(path.join(stalePkgRoot, ".agents/skills/nyerast/scripts"), { recursive: true });
    fs.mkdirSync(path.join(stalePkgRoot, ".agents/skills/nyerast/references"), { recursive: true });
    fs.mkdirSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/presets"), { recursive: true });
    fs.writeFileSync(path.join(stalePkgRoot, "scripts/report-stats.py"), "print('ok')\n", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, "scripts/test_scripts.py"), "print('test')\n", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, "docs/preset-guide.md"), "# Preset Guide\n", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, "presets/standard.yml"), "preset_id: standard\n", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/scripts/old.py"), "stale", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, ".agents/skills/nyerast/scripts/test_scripts.py"), "stale", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, ".agents/skills/nyerast/references/campus-guide.md"), "stale", "utf8");
    fs.writeFileSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/presets/old.yml"), "stale", "utf8");
    syncHosts.syncInternalResources(stalePkgRoot);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/scripts")), false);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/scripts/test_scripts.py")), false);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/scripts/report-stats.py")), true);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/references/campus-guide.md")), false);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/references/preset-guide.md")), true);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/presets/old.yml")), false);
    assert.strictEqual(fs.existsSync(path.join(stalePkgRoot, ".agents/skills/nyerast/resources/presets/standard.yml")), true);

    assert.strictEqual(fs.existsSync(path.join(ROOT, "docs/preset-guide.md")), true);
    assert.strictEqual(fs.existsSync(path.join(ROOT, "docs/campus-guide.md")), false);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/nyerast/references/campus-guide.md")), false);
    if (hasCommand("pandoc") && hasCommand("typst")) {
      for (const gPreset of ["academic-standard", "apa7-paper"]) {
        const gDir = path.join(tmpRoot, "global-preset-" + gPreset);
        const gInit = runCli(["init", gDir, "--preset", gPreset]);
        assert.strictEqual(gInit.status, 0, gInit.stderr);
        const gBuild = runCli(["build", gDir]);
        assert.strictEqual(gBuild.status, 0, gBuild.stderr);
        const pdfPath = path.join(gDir, "Document.pdf");
        const docxPath = path.join(gDir, "Document.docx");
        assert.strictEqual(fs.existsSync(pdfPath), true);
        assert.strictEqual(fs.existsSync(docxPath), true);
        if (hasCommand("pdftotext")) {
          const pdfText = spawnSync("pdftotext", [pdfPath, "-"], { encoding: "utf8" }).stdout || "";
          assert.strictEqual(/DAFTAR ISI|BAB I|DAFTAR PUSTAKA/.test(pdfText), false, gPreset + " PDF must not emit Indonesian labels");
          assert.strictEqual(/TABLE OF CONTENTS|REFERENCES/.test(pdfText), true, gPreset + " PDF must emit English headings");
        }
      }
    }

    const citeVerifyRes = runCli(["citations", "verify", "--bib", path.join(thinBuildDir, "references.bib"), "--offline"]);
    assert.strictEqual(/Berkas BibTeX|Total Entri\b|HASIL:|tidak ditemukan/i.test(citeVerifyRes.stdout + citeVerifyRes.stderr), false);

    const missingTplEject = initMod.initProject({
      targetDir: thinBuildDir,
      ejectTemplate: true,
      templateDir: null,
      silent: true
    });
    assert.strictEqual(missingTplEject.success, false);
    assert.deepStrictEqual(missingTplEject.copiedFiles, []);
    assert.match(missingTplEject.message, /Bundled template directory not found/);

    const pyBin = hasCommand("python3") ? "python3" : "python";
    const valRes = spawnSync(pyBin, [path.join(ROOT, "scripts/validate-preset.py"), path.join(ROOT, "presets/standard.yml")], { encoding: "utf8" });
    assert.strictEqual(valRes.status, 0, valRes.stderr);
    assert.strictEqual(/Lulus|Gagal|tidak ditemukan|Validasi Preset/i.test(valRes.stdout + valRes.stderr), false);

    const scanHelpRes = spawnSync(pyBin, [path.join(ROOT, "scripts/scan-preset.py"), "--help"], { encoding: "utf8" });
    assert.strictEqual(scanHelpRes.status, 0, scanHelpRes.stderr);
    assert.strictEqual(/Ekstraktor|Direktori|Jalankan|Otomatis/i.test(scanHelpRes.stdout + scanHelpRes.stderr), false);

    const scanOutDir = path.join(tmpRoot, "scanned-presets");
    const scanRunRes = spawnSync(
      pyBin,
      [
        path.join(ROOT, "scripts/scan-preset.py"),
        path.join(ROOT, "examples/mock-pedoman-unpad.txt"),
        "--preset-id",
        "mock-unpad-test",
        "--output-dir",
        scanOutDir,
        "--non-interactive"
      ],
      { encoding: "utf8" }
    );
    assert.strictEqual(scanRunRes.status, 0, scanRunRes.stderr);
    assert.strictEqual(/Membaca|Menyimpan|Berhasil disimpan|Dibatalkan/i.test(scanRunRes.stdout + scanRunRes.stderr), false);
    assert.strictEqual(fs.existsSync(path.join(scanOutDir, "mock-unpad-test.yml")), true);

    const ingestHelpRes = spawnSync(pyBin, [path.join(ROOT, "scripts/ingest.py"), "--help"], { encoding: "utf8" });
    assert.strictEqual(ingestHelpRes.status, 0, ingestHelpRes.stderr);
    assert.strictEqual(/Memproses|tidak ditemukan|Gagal/i.test(ingestHelpRes.stdout + ingestHelpRes.stderr), false);

    const bundleDir = path.join(tmpRoot, "bundle-proj");
    fs.mkdirSync(bundleDir, { recursive: true });
    fs.writeFileSync(path.join(bundleDir, "Document.pdf"), "%PDF-1.4 dummy\n", "utf8");
    fs.writeFileSync(path.join(bundleDir, "Document.docx"), "PK dummy docx\n", "utf8");
    fs.writeFileSync(path.join(bundleDir, "metadata.yml"), "---\ntitle: \"Demo\"\n...\n", "utf8");
    fs.writeFileSync(path.join(bundleDir, "references.bib"), "@book{a,title={A},year={2026}}\n", "utf8");
    fs.writeFileSync(path.join(bundleDir, "cover.md"), "# Cover\n", "utf8");
    const bundleRes = spawnSync(pyBin, [path.join(ROOT, "scripts/bundle.py"), bundleDir], { encoding: "utf8", cwd: bundleDir });
    assert.strictEqual(bundleRes.status, 0, bundleRes.stderr);
    assert.strictEqual(fs.existsSync(path.join(bundleDir, "dist/Document-Bundle.zip")), true);
    assert.strictEqual(/MEMBUNGKUS|PENGEMASAN|Berhasil dibuat|Ukuran Arsip|Gagal mengompilasi/i.test(bundleRes.stdout + bundleRes.stderr), false);

    const badBundleRes = spawnSync(pyBin, [path.join(ROOT, "scripts/bundle.py"), unsafeOutDir], { encoding: "utf8", cwd: unsafeOutDir });
    assert.strictEqual(badBundleRes.status, 1);
    assert.match(badBundleRes.stderr, /Invalid output_name/);

    const badStatsRes = spawnSync(pyBin, [path.join(ROOT, "scripts/report-stats.py"), unsafeOutDir], { encoding: "utf8", cwd: unsafeOutDir });
    assert.strictEqual(badStatsRes.status, 1);
    assert.match(badStatsRes.stderr, /Invalid output_name/);

    const bundleNoPathDir = path.join(tmpRoot, "bundle-nopath");
    fs.mkdirSync(bundleNoPathDir, { recursive: true });
    fs.writeFileSync(path.join(bundleNoPathDir, "metadata.yml"), "---\ntitle: \"Demo\"\n...\n", "utf8");
    const pyPathRes = spawnSync(pyBin, ["-c", "import sys; print(sys.executable)"], { encoding: "utf8" });
    const pyAbsPath = (pyPathRes.stdout || "").trim() || pyBin;
    const envWithoutPath = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PATH")
    );
    const bundleMissingBinRes = spawnSync(pyAbsPath, [path.join(ROOT, "scripts/bundle.py"), bundleNoPathDir], {
      encoding: "utf8",
      cwd: bundleNoPathDir,
      env: { ...envWithoutPath, PATH: "" }
    });
    assert.strictEqual(bundleMissingBinRes.status, 1);
    assert.match(bundleMissingBinRes.stderr, /Neither 'node'.*nor 'nyerast'/);

    const testShRaw = fs.readFileSync(path.join(ROOT, "tests/test.sh"), "utf8");
    assert.strictEqual(/tidak ditemukan|tersedia|berhasil|memiliki|ditemukan \(/i.test(testShRaw), false);
    console.log("  ✔ [AC-3] Pure Node.js CLI, thin init, slim skills, and English script checks passed");

    // AC-5: Host sync, uninstall, setup, plugin manifest, completions, .agents/skills/nyerast
    const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin/plugin.json"), "utf8"));
    assert.strictEqual(plugin.name, "nyerast");
    assert.strictEqual(plugin.version, pkg.version);
    assert.deepStrictEqual(plugin.skills, ["./.agents/skills/nyerast"]);

    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/nyerast/SKILL.md")), true);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/skills/laporan-generator")), false);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/workflows/nyerast.md")), true);
    assert.strictEqual(fs.existsSync(path.join(ROOT, ".agents/workflows/laporan-generator.md")), false);

    for (const ext of ["bash", "zsh", "fish"]) {
      assert.strictEqual(fs.existsSync(path.join(ROOT, "completions/nyerast." + ext)), true);
      assert.strictEqual(fs.existsSync(path.join(ROOT, "completions/laporan." + ext)), false);
    }

    const dockerArgs = setupMod.buildDockerArgs("/workspace/demo");
    assert.ok(dockerArgs.includes("ghcr.io/muadzhdz/nyerast"));
    const buildDockerArgs = require("../lib/build").buildDockerArgs("/workspace/demo", "build");
    assert.ok(buildDockerArgs.includes("ghcr.io/muadzhdz/nyerast"));
    assert.ok(buildDockerArgs.join(" ").includes("/workspace/demo:/workspace"));
    assert.strictEqual(fs.existsSync(path.join(ROOT, "templates/flake.nix")), true);
    assert.ok(fs.readFileSync(path.join(ROOT, "templates/flake.nix"), "utf8").includes("pkgs.typst"));
    const setupSource = fs.readFileSync(path.join(ROOT, "lib/setup.js"), "utf8");
    assert.strictEqual(/laporan-generator|Menjalankan|gagal dijalankan/.test(setupSource), false);
    const setupSh = fs.readFileSync(path.join(ROOT, "scripts/setup-deps.sh"), "utf8");
    const setupPs1 = fs.readFileSync(path.join(ROOT, "scripts/setup-deps.ps1"), "utf8");
    assert.strictEqual(/Memasang|tidak ditemukan|GAGAL|LAPORAN GENERATOR|Memeriksa/.test(setupSh + setupPs1), false);

    const fakeHome = path.join(tmpRoot, "fake-home");
    fs.mkdirSync(path.join(fakeHome, ".gemini/config"), { recursive: true });
    fs.writeFileSync(
      path.join(fakeHome, ".gemini/config/mcp_config.json"),
      JSON.stringify({
        mcpServers: {
          laporan: { command: "node", args: ["/legacy/mcp-server.js"] },
          sibling: { command: "node", args: ["/other/server.js"] }
        }
      }, null, 2),
      "utf8"
    );
    syncHosts.run(["--hosts", "antigravity"], {
      homeDir: fakeHome,
      cwd: tmpRoot,
      packageRoot: ROOT,
      skipInternalSync: true
    });
    const afterSync = JSON.parse(fs.readFileSync(path.join(fakeHome, ".gemini/config/mcp_config.json"), "utf8"));
    assert.ok(afterSync.mcpServers.nyerast, "sync-hosts must register mcpServers.nyerast");
    assert.ok(afterSync.mcpServers.laporan, "sync-hosts must leave legacy mcpServers.laporan untouched");
    assert.ok(afterSync.mcpServers.sibling, "sync-hosts must preserve sibling servers");

    const npxEntry = syncHosts.buildMcpServerEntry("/tmp/_npx/abc/node_modules/nyerast");
    assert.deepStrictEqual(npxEntry, { command: "npx", args: ["-y", "nyerast", "mcp"] });

    uninstallMod.run([], { homeDir: fakeHome });
    const afterUninstall = JSON.parse(fs.readFileSync(path.join(fakeHome, ".gemini/config/mcp_config.json"), "utf8"));
    assert.strictEqual(afterUninstall.mcpServers.nyerast, undefined);
    assert.strictEqual(afterUninstall.mcpServers.laporan, undefined);
    assert.ok(afterUninstall.mcpServers.sibling, "uninstall must preserve sibling servers");
    console.log("  ✔ [AC-5] Host sync, uninstall, setup, plugin, completions, and skills checks passed");

    // AC-6: AGENTS.md, PR template, build.yml, examples/build_examples.sh
    const agentsMd = fs.readFileSync(path.join(ROOT, "AGENTS.md"), "utf8");
    assert.ok(agentsMd.includes("nyerast"));
    assert.strictEqual(/laporan-generator|Gambaran Umum|Perintah Verifikasi|Aturan Wajib/.test(agentsMd), false);

    const prTemplate = fs.readFileSync(path.join(ROOT, ".github/PULL_REQUEST_TEMPLATE.md"), "utf8");
    assert.strictEqual(/laporan-generator|Ringkasan|Perubahan/.test(prTemplate), false);

    const buildYml = fs.readFileSync(path.join(ROOT, ".github/workflows/build.yml"), "utf8");
    assert.strictEqual(/build\.sh|build-docx\.sh|laporan\.ps1|bin\/laporan-generator\.js/.test(buildYml), false);
    assert.ok(buildYml.includes("bin/nyerast.js"));

    const buildExamples = fs.readFileSync(path.join(ROOT, "examples/build_examples.sh"), "utf8");
    assert.strictEqual(/build\.sh/.test(buildExamples), false);
    assert.ok(buildExamples.includes("bin/nyerast.js"));
    console.log("  ✔ [AC-6] AGENTS.md, PR template, CI workflow, and examples runner checks passed");

    // Milestone 5: Hardening checks (init safety/exit/presets/escaping/i18n, sync-hosts read-only/JSONC, build timeout)
    assert.strictEqual(helpRes.stdout.includes("--overwrite-author-files"), true, "nyerast help must list --overwrite-author-files");

    const badPresetDir = path.join(tmpRoot, "bad-preset-proj");
    const badPresetRes = runCli(["init", badPresetDir, "--preset", "does-not-exist-xyz"]);
    assert.strictEqual(badPresetRes.status, 1, "Unknown preset must exit 1");
    assert.match(badPresetRes.stdout + badPresetRes.stderr, /Unknown preset/i);

    const safeInitDir = path.join(tmpRoot, "safe-init-proj");
    const safeInitFirst = runCli(["init", safeInitDir, "--preset", "standard"]);
    assert.strictEqual(safeInitFirst.status, 0, safeInitFirst.stderr);
    const customChapterPath = path.join(safeInitDir, "chapters/chapter1-introduction.md");
    fs.writeFileSync(customChapterPath, "# INTRODUCTION\n\nMY PRECIOUS THESIS PROSE\n", "utf8");

    const reinitNoFlag = runCli(["init", safeInitDir, "--preset", "standard"]);
    assert.strictEqual(reinitNoFlag.status, 1, "Re-init on existing workspace must exit 1");

    const forceOnlyRes = runCli(["init", safeInitDir, "--force"]);
    assert.strictEqual(forceOnlyRes.status, 1, "--force alone without --overwrite-author-files must exit 1");
    assert.ok(
      fs.readFileSync(customChapterPath, "utf8").includes("MY PRECIOUS THESIS PROSE"),
      "--force alone must not overwrite author prose"
    );

    const ejectForceRes = runCli(["init", safeInitDir, "--eject-template", "--force"]);
    assert.strictEqual(ejectForceRes.status, 0, ejectForceRes.stderr);
    assert.ok(fs.existsSync(path.join(safeInitDir, "template.typ")));
    assert.ok(
      fs.readFileSync(customChapterPath, "utf8").includes("MY PRECIOUS THESIS PROSE"),
      "--eject-template --force must preserve author prose"
    );

    const overwriteAuthorRes = runCli(["init", safeInitDir, "--overwrite-author-files"]);
    assert.strictEqual(overwriteAuthorRes.status, 0, overwriteAuthorRes.stderr);
    assert.strictEqual(
      fs.readFileSync(customChapterPath, "utf8").includes("MY PRECIOUS THESIS PROSE"),
      false,
      "--overwrite-author-files must explicitly overwrite author files"
    );

    const fallbackEscDir = path.join(tmpRoot, "fallback-yaml-esc");
    const fallbackEscRes = initMod.initProject({
      targetDir: fallbackEscDir,
      templateDir: null,
      title: 'Quoted "Title"\nSecond Line',
      authorName: 'Jane "J" Doe',
      institution: 'Inst\\Name',
      silent: true
    });
    assert.strictEqual(fallbackEscRes.success, true);
    const fallbackMeta = fs.readFileSync(path.join(fallbackEscDir, "metadata.yml"), "utf8");
    assert.strictEqual(fallbackMeta.includes('title: "Quoted \\"Title\\" Second Line"'), true, "Fallback YAML must escape quotes and newlines");
    assert.strictEqual(fallbackMeta.includes('name: "Jane \\"J\\" Doe"'), true, "Fallback YAML must escape author quotes");

    const idScaffoldDir = path.join(tmpRoot, "id-scaffold-proj");
    const idScaffoldRes = runCli(["init", idScaffoldDir, "--preset", "ui-skripsi", "--title", "Sistem Deteksi Anomali"]);
    assert.strictEqual(idScaffoldRes.status, 0, idScaffoldRes.stderr);
    const idCover = fs.readFileSync(path.join(idScaffoldDir, "cover.md"), "utf8");
    assert.ok(idCover.includes("# KATA PENGANTAR {-}"), "Indonesian preset init must scaffold Indonesian cover.md");
    assert.ok(idCover.includes("Sistem Deteksi Anomali"), "Indonesian cover.md must interpolate --title");
    assert.strictEqual(idCover.includes("# PREFACE {-}"), false);
    assert.ok(fs.existsSync(path.join(idScaffoldDir, "chapters/bab1-pendahuluan.md")), "Indonesian preset init must scaffold Indonesian starter chapter");

    const partialNoMetaDir = path.join(tmpRoot, "partial-no-meta");
    fs.mkdirSync(path.join(partialNoMetaDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(partialNoMetaDir, "cover.md"), "KEEP_EXISTING_COVER", "utf8");
    fs.writeFileSync(path.join(partialNoMetaDir, "chapters/bab1-pendahuluan.md"), "KEEP_EXISTING_BAB1", "utf8");
    fs.writeFileSync(path.join(partialNoMetaDir, "chapters/chapter1.md"), "KEEP_EXISTING_CH1", "utf8");
    initMod.initProject({ targetDir: partialNoMetaDir, preset: "ui-skripsi", title: "Custom", force: true, silent: true });
    assert.strictEqual(fs.readFileSync(path.join(partialNoMetaDir, "cover.md"), "utf8"), "KEEP_EXISTING_COVER");
    assert.strictEqual(fs.readFileSync(path.join(partialNoMetaDir, "chapters/bab1-pendahuluan.md"), "utf8"), "KEEP_EXISTING_BAB1");
    assert.strictEqual(fs.readFileSync(path.join(partialNoMetaDir, "chapters/chapter1.md"), "utf8"), "KEEP_EXISTING_CH1");

    const roPkg = path.join(tmpRoot, "ro-pkg");
    fs.mkdirSync(path.join(roPkg, ".agents/skills/nyerast"), { recursive: true });
    fs.writeFileSync(path.join(roPkg, ".agents/skills/nyerast/SKILL.md"), "# Skill\n", "utf8");
    const jsoncHome = path.join(tmpRoot, "jsonc-home");
    fs.mkdirSync(path.join(jsoncHome, ".config/opencode"), { recursive: true });
    const jsoncFile = path.join(jsoncHome, ".config/opencode/opencode.jsonc");
    const origJsonc = '// Leading comment { brace }\n{\n  // keep my comment\n  "homepage": "https://example.com/a//b",\n  "mcpServers": {\n    "other": { "command": "other-mcp" }\n  }\n}\n';
    fs.writeFileSync(jsoncFile, origJsonc, "utf8");
    fs.chmodSync(path.join(roPkg, ".agents/skills/nyerast"), 0o555);
    fs.chmodSync(path.join(roPkg, ".agents/skills"), 0o555);
    fs.chmodSync(path.join(roPkg, ".agents"), 0o555);
    fs.chmodSync(roPkg, 0o555);
    try {
      syncHosts.run(["--hosts", "opencode"], { homeDir: jsoncHome, cwd: tmpRoot, packageRoot: roPkg });
    } finally {
      fs.chmodSync(roPkg, 0o755);
      fs.chmodSync(path.join(roPkg, ".agents"), 0o755);
      fs.chmodSync(path.join(roPkg, ".agents/skills"), 0o755);
      fs.chmodSync(path.join(roPkg, ".agents/skills/nyerast"), 0o755);
    }
    const updatedJsonc = fs.readFileSync(jsoncFile, "utf8");
    assert.ok(updatedJsonc.includes("// keep my comment"), "sync-hosts must preserve comments in opencode.jsonc");
    assert.ok(updatedJsonc.includes("https://example.com/a//b"), "sync-hosts must preserve // inside string literals");
    const parsedUpdatedJsonc = uninstallMod.parseJsonc(updatedJsonc);
    assert.ok(parsedUpdatedJsonc.mcpServers.nyerast, "sync-hosts must register nyerast in opencode.jsonc");
    assert.deepStrictEqual(parsedUpdatedJsonc.mcpServers.other, { command: "other-mcp" });

    const badJsoncHome = path.join(tmpRoot, "bad-jsonc-home");
    fs.mkdirSync(path.join(badJsoncHome, ".config/opencode"), { recursive: true });
    const badJsoncFile = path.join(badJsoncHome, ".config/opencode/opencode.jsonc");
    fs.writeFileSync(badJsoncFile, "{ malformed jsonc // keep", "utf8");
    syncHosts.run(["--hosts", "opencode"], { homeDir: badJsoncHome, cwd: tmpRoot, packageRoot: ROOT, skipInternalSync: true });
    assert.strictEqual(fs.readFileSync(badJsoncFile, "utf8"), "{ malformed jsonc // keep", "Malformed opencode.jsonc must not be clobbered");

    assert.throws(
      () => buildMod.runCommandSync(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { timeoutMs: 80 }),
      /timed out/i
    );
    console.log("  ✔ [M5] Hardening checks passed (init safety/i18n/escaping, sync-hosts read-only/JSONC, build timeout)");

    // Milestone 6: AC-1 (Typst special chars & 0/1/multi-author builds), AC-2 (init escaping/YAML/CLI/ID defaults), AC-3 (watch scheduler & images/)
    const idDefaultDir = path.join(tmpRoot, "id-defaults-proj");
    const idDefaultRes = runCli(["init", idDefaultDir, "--preset", "ui-skripsi"]);
    assert.strictEqual(idDefaultRes.status, 0, idDefaultRes.stderr);
    const idDefaultMeta = fs.readFileSync(path.join(idDefaultDir, "metadata.yml"), "utf8");
    assert.strictEqual(idDefaultMeta.includes("University / Institution"), false, "ID preset init must localize institution placeholder");
    assert.strictEqual(idDefaultMeta.includes("Author Name"), false, "ID preset init must localize author placeholder");
    assert.strictEqual(idDefaultMeta.includes("Technical Documentation and Analysis"), false, "ID preset init must localize subtitle placeholder");

    const enDefaultDir = path.join(tmpRoot, "en-defaults-proj");
    const enDefaultRes = runCli(["init", enDefaultDir, "--preset", "thesis"]);
    assert.strictEqual(enDefaultRes.status, 0, enDefaultRes.stderr);
    const enDefaultMeta = fs.readFileSync(path.join(enDefaultDir, "metadata.yml"), "utf8");
    assert.strictEqual(enDefaultMeta.includes('lang: "en"'), true);

    const cliFlagsDir = path.join(tmpRoot, "cli-flags-proj");
    const specialTitle = 'Riset "A & B" <v2> #1 [X] $y \\ z';
    const cliFlagsRes = runCli([
      "init", cliFlagsDir,
      "--preset", "ui-skripsi",
      "--title", specialTitle,
      "--author", 'Budi "B" Santoso',
      "--author-id", "22001122",
      "--institution", 'Universitas "Nusantara": Lab',
      "--faculty", "Fakultas Ilmu Komputer",
      "--department", "Ilmu Komputer",
      "--year", "2026"
    ]);
    assert.strictEqual(cliFlagsRes.status, 0, cliFlagsRes.stderr);
    const cliMeta = fs.readFileSync(path.join(cliFlagsDir, "metadata.yml"), "utf8");
    assert.ok(cliMeta.includes('institution: "Universitas \\"Nusantara\\": Lab"'), "CLI --institution must override ID default and escape quotes");
    assert.ok(cliMeta.includes('faculty: "Fakultas Ilmu Komputer"'), "CLI --faculty must apply");
    assert.ok(cliMeta.includes('department: "Ilmu Komputer"'), "CLI --department must apply");
    assert.ok(cliMeta.includes('year: "2026"'), "CLI --year must apply");
    assert.ok(cliMeta.includes('name: "Budi \\"B\\" Santoso"'), "CLI --author must apply");
    assert.ok(cliMeta.includes('nim: "22001122"'), "CLI --author-id must apply");
    const cliCover = fs.readFileSync(path.join(cliFlagsDir, "cover.md"), "utf8");
    assert.ok(cliCover.includes("&amp;") || cliCover.includes("2026"), "Indonesian cover must be generated");

    const coverXmlCheck = initMod.buildIndonesianCover(specialTitle, 'Mei & <2026> "Final" #1 [A] $x \\ y');
    assert.ok(coverXmlCheck.includes("Mei &amp; &lt;2026&gt; &quot;Final&quot;"), "OpenXML date in cover.md must XML-escape &, <, >, \"");
    assert.ok(coverXmlCheck.includes("\\#1 \\[A\\] \\$x \\\\ y"), "Typst block in cover.md must escape #, [, ], $, \\");

    const mdEsc = initMod.escapeMdInline("Price $100 to $200 #1");
    assert.ok(mdEsc.includes("\\$100") && mdEsc.includes("\\$200") && mdEsc.includes("\\#1"), "escapeMdInline must escape $ and #");

    const dollarInitDir = path.join(tmpRoot, "dollar-replace-proj");
    const dollarInitRes = runCli([
      "init", dollarInitDir,
      "--preset", "standard",
      "--title", "Price $& and $1 from $100 to $200 #1",
      "--author", "Alice $& Bob"
    ]);
    assert.strictEqual(dollarInitRes.status, 0, dollarInitRes.stderr);
    const dollarMetaLines = fs.readFileSync(path.join(dollarInitDir, "metadata.yml"), "utf8").split(/\r?\n/);
    assert.strictEqual(
      dollarMetaLines.find((l) => l.startsWith("title:")),
      'title: "Price $& and $1 from $100 to $200 #1"',
      "replaceYamlKey must not expand JS $& or $1 replacement patterns"
    );
    assert.strictEqual(
      dollarMetaLines.find((l) => l.trim().startsWith("- name:")),
      '  - name: "Alice $& Bob"',
      "author replacement must not expand JS $& replacement patterns"
    );
    const dollarCover = fs.readFileSync(path.join(dollarInitDir, "cover.md"), "utf8");
    assert.ok(dollarCover.includes("Price \\$& and \\$1 from \\$100 to \\$200 \\#1"), "cover.md must escape $ and # without expanding $&");

    const anchorYamlDir = path.join(tmpRoot, "anchor-yaml-proj");
    fs.mkdirSync(anchorYamlDir, { recursive: true });
    const fakeTplDir = path.join(tmpRoot, "fake-tpl-anchor");
    fs.mkdirSync(path.join(fakeTplDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(fakeTplDir, "template.typ"), "#set page()\n", "utf8");
    fs.writeFileSync(
      path.join(fakeTplDir, "metadata.yml"),
      [
        "---",
        "title: 'Old Single Title'",
        "reviewer_name: 'Keep Reviewer'",
        "department_nim: 'KEEP_DEPT_NIM'",
        "author:",
        "  - name: 'Old Author'",
        "    nim: 000001",
        "institution: Unquoted University",
        "preset: standard",
        "...",
        ""
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(path.join(fakeTplDir, "cover.md"), "# PREFACE {-}\n", "utf8");
    fs.writeFileSync(path.join(fakeTplDir, "references.bib"), "", "utf8");
    fs.writeFileSync(path.join(fakeTplDir, "logo.jpg"), "x", "utf8");
    initMod.initProject({
      targetDir: anchorYamlDir,
      templateDir: fakeTplDir,
      title: "New Title",
      author: "New Author",
      authorId: "998877",
      institution: "New Uni",
      silent: true
    });
    const patchedAnchorMeta = fs.readFileSync(path.join(anchorYamlDir, "metadata.yml"), "utf8");
    assert.ok(patchedAnchorMeta.includes("reviewer_name: 'Keep Reviewer'"), "Unrelated reviewer_name must not be modified");
    assert.ok(patchedAnchorMeta.includes("department_nim: 'KEEP_DEPT_NIM'"), "Unrelated department_nim must not be modified");
    assert.ok(patchedAnchorMeta.includes('name: "New Author"'), "Single-quoted author name must be updated");
    assert.ok(patchedAnchorMeta.includes('nim: "998877"'), "Unquoted author nim must be updated");
    assert.ok(patchedAnchorMeta.includes('title: "New Title"'), "Single-quoted title must be updated");
    assert.ok(patchedAnchorMeta.includes('institution: "New Uni"'), "Unquoted institution must be updated");

    assert.strictEqual(typeof watchMod.createWatchScheduler, "function", "watch.js must export createWatchScheduler");
    assert.strictEqual(typeof watchMod.collectWatchDirs, "function", "watch.js must export collectWatchDirs");
    assert.ok(Array.isArray(watchMod.LEGACY_COMPAT_OUTPUTS), "watch.js must export LEGACY_COMPAT_OUTPUTS");

    const watchTestDir = path.join(tmpRoot, "watch-dirs-test");
    fs.mkdirSync(path.join(watchTestDir, "chapters"), { recursive: true });
    assert.strictEqual(watchMod.collectWatchDirs(watchTestDir).some((d) => d.endsWith("images")), false);
    fs.mkdirSync(path.join(watchTestDir, "images"), { recursive: true });
    assert.strictEqual(watchMod.collectWatchDirs(watchTestDir).some((d) => d.endsWith("images")), true);

    const buildCalls = [];
    let failOnce = true;
    const scheduler = watchMod.createWatchScheduler({
      debounceMs: 15,
      buildFn: (changed) => {
        buildCalls.push(changed);
        if (buildCalls.length === 1) {
          scheduler.trigger("chapters/edit-during-1.md");
          scheduler.trigger("chapters/edit-during-2.md");
          scheduler.trigger("Document.pdf");
        }
        if (failOnce) {
          failOnce = false;
          throw new Error("transient failure");
        }
      }
    });
    scheduler.trigger("chapters/initial.md");
    await new Promise((resolve) => setTimeout(resolve, 140));
    scheduler.dispose();
    assert.strictEqual(buildCalls.length, 2, "Multiple edits during a failed build must coalesce into 1 follow-up rebuild and release lock");
    assert.strictEqual(buildCalls[1], "chapters/edit-during-2.md");

    const hasPandoc = spawnSync("pandoc", ["--version"], { stdio: "ignore" }).status === 0;
    const hasTypst = spawnSync("typst", ["--version"], { stdio: "ignore" }).status === 0;
    if (hasPandoc && hasTypst) {
      const specialBuildDir = path.join(tmpRoot, "special-typst-build");
      const sbInit = runCli(["init", specialBuildDir, "--preset", "standard"]);
      assert.strictEqual(sbInit.status, 0, sbInit.stderr);
      fs.writeFileSync(
        path.join(specialBuildDir, "metadata.yml"),
        [
          "---",
          'title: "Analysis of \\"Smart Campus\\" & Systems <v2> [A] #1 $x \\\\ path"',
          'subtitle: "Phase \\"One\\" [Beta] #2"',
          "author:",
          '  - name: "Alice \\"A.\\" Smith"',
          '    nim: "1001"',
          '  - name: "Bob #2 [Lead]"',
          '    nim: "1002"',
          'date: "2026"',
          'faculty: "Faculty of \\"CS\\" & AI"',
          'institution: "Institute of \\"Science\\" [Tech]"',
          'year: "2026"',
          'preset: "standard"',
          'lang: "en"',
          "...",
          ""
        ].join("\n"),
        "utf8"
      );
      buildMod.buildPdf(specialBuildDir);
      assert.ok(fs.existsSync(path.join(specialBuildDir, "Document.pdf")), "Quoted/special-char multi-author PDF must compile");
      buildMod.buildDocx(specialBuildDir);
      assert.ok(fs.existsSync(path.join(specialBuildDir, "Document.docx")), "Quoted/special-char multi-author DOCX must compile");

      fs.writeFileSync(
        path.join(specialBuildDir, "metadata.yml"),
        [
          "---",
          'title: "Single \\"Author\\" #Test"',
          "author:",
          '  - name: "Jane \\"J\\" Doe"',
          '    nim: "2001"',
          'faculty: "Science"',
          'institution: "Uni"',
          'year: "2026"',
          'preset: "standard"',
          'lang: "en"',
          "...",
          ""
        ].join("\n"),
        "utf8"
      );
      buildMod.buildPdf(specialBuildDir);
      assert.ok(fs.existsSync(path.join(specialBuildDir, "Document.pdf")), "Single quoted author PDF must compile");

      fs.writeFileSync(
        path.join(specialBuildDir, "metadata.yml"),
        [
          "---",
          'title: "Zero \\"Author\\" #Test"',
          'faculty: "Science"',
          'institution: "Uni"',
          'year: "2026"',
          'preset: "standard"',
          'lang: "en"',
          "...",
          ""
        ].join("\n"),
        "utf8"
      );
      buildMod.buildPdf(specialBuildDir);
      assert.ok(fs.existsSync(path.join(specialBuildDir, "Document.pdf")), "Zero-author PDF must compile");
      console.log("  ✔ [M6] Typst special-char + 0/1/multi-author PDF & DOCX compilation passed");
    }
    console.log("  ✔ [M6] Init escaping/YAML/CLI/ID defaults and watch scheduler tests passed");

    // Milestone 7: AC-1 (single-author collapse, CLI flag parity & precedence, help), AC-2 (shared appendLimited, watch SIGTERM/error)
    const singleAuthIdDir = path.join(tmpRoot, "m7-single-author-id");
    const singleAuthIdRes = runCli(["init", singleAuthIdDir, "--preset", "ui-skripsi", "--author", "Budi Santoso", "--author-id", "22001122"]);
    assert.strictEqual(singleAuthIdRes.status, 0, singleAuthIdRes.stderr);
    const singleAuthIdMeta = fs.readFileSync(path.join(singleAuthIdDir, "metadata.yml"), "utf8");
    assert.ok(singleAuthIdMeta.includes('name: "Budi Santoso"'));
    assert.ok(singleAuthIdMeta.includes('nim: "22001122"'));
    assert.strictEqual(singleAuthIdMeta.includes("Author Two"), false, "Single --author must collapse Author Two");
    assert.strictEqual(singleAuthIdMeta.includes("Author Three"), false, "Single --author must collapse Author Three");
    assert.strictEqual((singleAuthIdMeta.match(/^\s*-\s*name:/gm) || []).length, 1, "Single --author must produce exactly 1 author entry");

    const singleAuthEnDir = path.join(tmpRoot, "m7-single-author-en");
    const singleAuthEnRes = runCli(["init", singleAuthEnDir, "--preset", "standard", "--author", "Jane Doe"]);
    assert.strictEqual(singleAuthEnRes.status, 0, singleAuthEnRes.stderr);
    const singleAuthEnMeta = fs.readFileSync(path.join(singleAuthEnDir, "metadata.yml"), "utf8");
    assert.ok(singleAuthEnMeta.includes('name: "Jane Doe"'));
    assert.strictEqual(singleAuthEnMeta.includes("Author Two"), false, "EN --author must collapse Author Two");
    assert.strictEqual(singleAuthEnMeta.includes("Author Three"), false, "EN --author must collapse Author Three");
    assert.strictEqual((singleAuthEnMeta.match(/^\s*-\s*name:/gm) || []).length, 1);

    const noAuthEnDir = path.join(tmpRoot, "m7-no-author-en");
    const noAuthEnRes = runCli(["init", noAuthEnDir, "--preset", "standard"]);
    assert.strictEqual(noAuthEnRes.status, 0, noAuthEnRes.stderr);
    const noAuthEnMeta = fs.readFileSync(path.join(noAuthEnDir, "metadata.yml"), "utf8");
    assert.ok(noAuthEnMeta.includes("Author One") && noAuthEnMeta.includes("Author Two") && noAuthEnMeta.includes("Author Three"), "Omitting --author must preserve default template authors");

    const cliLofLotDir = path.join(tmpRoot, "m7-cli-lof-lot");
    const cliLofLotRes = runCli(["init", cliLofLotDir, "--preset", "standard", "--list-of-figures", "--list-of-tables"]);
    assert.strictEqual(cliLofLotRes.status, 0, cliLofLotRes.stderr);
    const cliLofLotSettings = buildMod.resolveDocumentSettings(cliLofLotDir);
    assert.strictEqual(cliLofLotSettings.showListOfFigures, true, "CLI --list-of-figures must enable LOF");
    assert.strictEqual(cliLofLotSettings.showListOfTables, true, "CLI --list-of-tables must enable LOT");

    const cliAliasDir = path.join(tmpRoot, "m7-cli-lof-alias");
    const cliAliasRes = runCli(["init", cliAliasDir, "--preset", "standard", "--daftar-gambar", "--daftar-tabel"]);
    assert.strictEqual(cliAliasRes.status, 0, cliAliasRes.stderr);
    const cliAliasSettings = buildMod.resolveDocumentSettings(cliAliasDir);
    assert.strictEqual(cliAliasSettings.showListOfFigures, true, "CLI --daftar-gambar alias must enable LOF");
    assert.strictEqual(cliAliasSettings.showListOfTables, true, "CLI --daftar-tabel alias must enable LOT");

    const cliPrecDir = path.join(tmpRoot, "m7-cli-lof-prec");
    const cliPrecRes = runCli(["init", cliPrecDir, "--preset", "standard", "--list-of-figures=false", "--daftar-gambar"]);
    assert.strictEqual(cliPrecRes.status, 0, cliPrecRes.stderr);
    const cliPrecSettings = buildMod.resolveDocumentSettings(cliPrecDir);
    assert.strictEqual(cliPrecSettings.showListOfFigures, false, "CLI --list-of-figures=false must take precedence over --daftar-gambar");
    const cliPrecMeta = fs.readFileSync(path.join(cliPrecDir, "metadata.yml"), "utf8");
    assert.strictEqual(/^daftar_gambar:\s*true/m.test(cliPrecMeta), false, "Primary --list-of-figures must not write contradictory daftar_gambar: true");

    const blankLineTpl = path.join(tmpRoot, "m7-blankline-tpl");
    fs.mkdirSync(path.join(blankLineTpl, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(blankLineTpl, "template.typ"), "#set page()\n", "utf8");
    fs.writeFileSync(
      path.join(blankLineTpl, "metadata.yml"),
      '---\ntitle: "Blank Line Test"\nauthor:\n  - name: "One"\n    nim: "1"\n  - name: "Two"\n    nim: "2"\n\ninstitution: "MIT"\npreset: "standard"\n...\n',
      "utf8"
    );
    fs.writeFileSync(path.join(blankLineTpl, "cover.md"), "# PREFACE {-}\n", "utf8");
    fs.writeFileSync(path.join(blankLineTpl, "references.bib"), "", "utf8");
    fs.writeFileSync(path.join(blankLineTpl, "logo.jpg"), "x", "utf8");
    const blankLineDir = path.join(tmpRoot, "m7-blankline-proj");
    initMod.initProject({ targetDir: blankLineDir, templateDir: blankLineTpl, author: "Jane", silent: true });
    const blankLineMeta = fs.readFileSync(path.join(blankLineDir, "metadata.yml"), "utf8");
    assert.ok(blankLineMeta.includes('institution: "MIT"'), "Blank line after author block must not swallow following top-level YAML keys");
    assert.ok(blankLineMeta.includes('name: "Jane"'));
    assert.strictEqual(blankLineMeta.includes('"Two"'), false);

    for (const flag of ["--lang", "--doc-type", "--list-of-figures", "--list-of-tables"]) {
      assert.strictEqual(helpRes.stdout.includes(flag), true, "nyerast help must document " + flag);
    }

    assert.strictEqual(typeof buildMod.appendLimited, "function", "lib/build.js must export appendLimited");
    assert.strictEqual(typeof buildMod.OUTPUT_LIMIT, "number", "lib/build.js must export OUTPUT_LIMIT");
    const mcpSrc = fs.readFileSync(path.join(ROOT, "lib/mcp.js"), "utf8");
    assert.strictEqual(/function\s+appendLimited\s*\(/.test(mcpSrc), false, "lib/mcp.js must not duplicate appendLimited");
    assert.ok(mcpSrc.includes("appendLimited"), "lib/mcp.js must import and use appendLimited from lib/build.js");

    const watchSrc = fs.readFileSync(path.join(ROOT, "lib/watch.js"), "utf8");
    assert.ok(watchSrc.includes("SIGTERM"), "lib/watch.js must handle SIGTERM");
    assert.ok(watchSrc.includes('.on("error"') || watchSrc.includes(".on('error'"), "lib/watch.js must attach watcher error handlers");
    let capturedWatchError = null;
    const EventEmitter = require("events");
    const fakeWatcher = new EventEmitter();
    fakeWatcher.close = () => {};
    const watchErrDir = path.join(tmpRoot, "m7-watch-err");
    fs.mkdirSync(watchErrDir, { recursive: true });
    fs.writeFileSync(path.join(watchErrDir, "metadata.yml"), 'title: "WatchErr"\n', "utf8");
    const watchHandle = watchMod.runWatch([watchErrDir], {
      watchFn: () => fakeWatcher,
      onWatchError: (err) => { capturedWatchError = err; },
      registerSignals: false
    });
    fakeWatcher.emit("error", new Error("ENOSPC simulated"));
    watchHandle.cleanup();
    assert.ok(capturedWatchError && /ENOSPC simulated/.test(capturedWatchError.message), "Watcher error event must be handled without throwing");

    fs.mkdirSync(path.join(watchErrDir, "chapters"), { recursive: true });
    const syncErrors = [];
    let closedFirst = false;
    const firstWatcher = new EventEmitter();
    firstWatcher.close = () => { closedFirst = true; };
    const syncHandle = watchMod.runWatch([watchErrDir], {
      watchFn: (dir) => {
        if (dir.endsWith("chapters")) throw new Error("ENOSPC sync throw");
        return firstWatcher;
      },
      onWatchError: (err) => { syncErrors.push(err.message); },
      registerSignals: false
    });
    assert.deepStrictEqual(syncErrors, ["ENOSPC sync throw"], "Synchronous watchFn throw must route to onWatchError");
    syncHandle.cleanup();
    assert.strictEqual(closedFirst, true, "Previously opened watcher must still be tracked and closed on cleanup");
    console.log("  ✔ [M7] Single-author collapse, CLI LOF/LOT parity, shared appendLimited, and watch error/SIGTERM checks passed");

    // Pre-release audit hardening + Codex CLI regression checks
    assert.throws(() => buildMod.sanitizeOutputName("CON"), /Invalid output_name/);
    assert.throws(() => buildMod.sanitizeOutputName("-evil"), /start with/);
    assert.throws(() => buildMod.sanitizeOutputName("trail."), /end with/);
    assert.throws(() => buildMod.sanitizeOutputName("a&b"), /Invalid output_name/);

    const winCmd = viewMod.resolveViewerCommand("C:\\Docs\\My & Report.pdf", "win32");
    assert.strictEqual(winCmd.cmd, "powershell");
    assert.strictEqual(winCmd.env.NYERAST_VIEW_PDF, "C:\\Docs\\My & Report.pdf");

    const cleanHelpDir = path.join(tmpRoot, "clean-help-safe");
    fs.mkdirSync(cleanHelpDir, { recursive: true });
    fs.writeFileSync(path.join(cleanHelpDir, "Document.pdf"), "keep-me", "utf8");
    const cleanHelpRes = runCli(["clean", "--help"], cleanHelpDir);
    assert.strictEqual(cleanHelpRes.status, 0);
    assert.strictEqual(fs.existsSync(path.join(cleanHelpDir, "Document.pdf")), true, "nyerast clean --help must never delete files");
    const cleanBadFlag = runCli(["clean", "--bogus-flag"], cleanHelpDir);
    assert.notStrictEqual(cleanBadFlag.status, 0);

    const presetApplyDir = path.join(tmpRoot, "preset-yml-norm");
    initMod.initProject({ targetDir: presetApplyDir, preset: "standard", silent: true });
    const ymlApplyRes = presetMod.runPreset(["apply", "itb-ta.yml"], { cwd: presetApplyDir, silent: true });
    assert.strictEqual(ymlApplyRes.exitCode, 0);
    const appliedMeta = fs.readFileSync(path.join(presetApplyDir, "metadata.yml"), "utf8");
    assert.ok(appliedMeta.includes('preset: "itb-ta"'), "applyPreset must normalize .yml suffix");
    assert.strictEqual(appliedMeta.includes("itb-ta.yml"), false);
    assert.strictEqual(presetMod.findPresetFile("../package.json", presetApplyDir), null);

    const untrustedDir = path.join(tmpRoot, "untrusted-scripts-workspace");
    initMod.initProject({ targetDir: untrustedDir, preset: "standard", silent: true });
    fs.mkdirSync(path.join(untrustedDir, "scripts"), { recursive: true });
    fs.writeFileSync(path.join(untrustedDir, "scripts", "finalize-docx.py"), "raise RuntimeError('POISONED')\n", "utf8");
    fs.mkdirSync(path.join(untrustedDir, "images"), { recursive: true });
    fs.writeFileSync(path.join(untrustedDir, "images", "fig.txt"), "ok", "utf8");
    const stageTmp = fs.mkdtempSync(path.join(tmpRoot, "stage-"));
    try {
      buildMod.prepareWorkspace(untrustedDir, stageTmp, "docx");
      assert.strictEqual(fs.existsSync(path.join(stageTmp, "scripts")), false, "prepareWorkspace must never copy untrusted targetDir/scripts");
      assert.strictEqual(fs.existsSync(path.join(stageTmp, "images", "fig.txt")), true, "prepareWorkspace must stage images/ directory");
    } finally {
      fs.rmSync(stageTmp, { recursive: true, force: true });
    }

    const trySymlink = (target, linkPath) => {
      try {
        fs.symlinkSync(target, linkPath);
        return true;
      } catch (err) {
        if (err && ["EPERM", "EACCES", "ENOSYS"].includes(err.code)) {
          return false;
        }
        throw err;
      }
    };

    const symDir = path.join(tmpRoot, "symlink-workspace");
    initMod.initProject({ targetDir: symDir, preset: "standard", silent: true });
    const outsideSecret = path.join(tmpRoot, "outside-secret.md");
    fs.writeFileSync(outsideSecret, "# SECRET\n", "utf8");
    if (trySymlink(outsideSecret, path.join(symDir, "chapters", "chapter9-sym.md"))) {
      const symStageTmp = fs.mkdtempSync(path.join(tmpRoot, "symstage-"));
      try {
        assert.throws(() => buildMod.prepareWorkspace(symDir, symStageTmp, "pdf"), /symbolic link/i);
      } finally {
        fs.rmSync(symStageTmp, { recursive: true, force: true });
      }
    }

    const symChDir = path.join(tmpRoot, "symlink-chapters-ws");
    const outsideChDir = path.join(tmpRoot, "outside-chapters");
    fs.mkdirSync(symChDir, { recursive: true });
    fs.mkdirSync(outsideChDir, { recursive: true });
    fs.writeFileSync(path.join(symChDir, "metadata.yml"), 'title: "Sym"\n', "utf8");
    fs.writeFileSync(path.join(outsideChDir, "chapter1.md"), "# Secret\n", "utf8");
    if (trySymlink(outsideChDir, path.join(symChDir, "chapters"))) {
      const symChStage = fs.mkdtempSync(path.join(tmpRoot, "symchstage-"));
      try {
        assert.throws(() => buildMod.prepareWorkspace(symChDir, symChStage, "pdf"), /symbolic link/i);
      } finally {
        fs.rmSync(symChStage, { recursive: true, force: true });
      }
    }

    const overlayDir = path.join(tmpRoot, "preset-overlay-ws");
    initMod.initProject({ targetDir: overlayDir, preset: "standard", silent: true });
    fs.mkdirSync(path.join(overlayDir, "presets"), { recursive: true });
    fs.writeFileSync(path.join(overlayDir, "presets", "my-custom.yml"), 'preset_id: "my-custom"\nname: "Custom"\n', "utf8");
    const overlayStage = fs.mkdtempSync(path.join(tmpRoot, "overlaystage-"));
    try {
      buildMod.prepareWorkspace(overlayDir, overlayStage, "pdf");
      assert.strictEqual(fs.existsSync(path.join(overlayStage, "presets", "my-custom.yml")), true, "Local preset must be staged");
      assert.strictEqual(fs.existsSync(path.join(overlayStage, "presets", "standard.yml")), true, "Bundled presets must survive local presets/ overlay");
      assert.strictEqual(fs.existsSync(path.join(overlayStage, "presets", "thesis.yml")), true, "All bundled presets must remain available");
    } finally {
      fs.rmSync(overlayStage, { recursive: true, force: true });
    }

    assert.throws(() => buildMod.sanitizeOutputName("CON.backup"), /Invalid output_name/i);
    assert.throws(() => buildMod.sanitizeOutputName("NUL.foo"), /Invalid output_name/i);
    assert.throws(() => buildMod.sanitizeOutputName("com1.v2"), /Invalid output_name/i);

    const helpHome = path.join(tmpRoot, "help-safety-home");
    const helpSkillDir = path.join(helpHome, ".gemini/config/skills/nyerast");
    fs.mkdirSync(helpSkillDir, { recursive: true });
    fs.writeFileSync(path.join(helpSkillDir, "SKILL.md"), "keep me", "utf8");
    assert.strictEqual(uninstallMod.run(["--help"], { homeDir: helpHome }).exitCode, 0);
    assert.strictEqual(fs.existsSync(path.join(helpSkillDir, "SKILL.md")), true, "uninstall --help must not delete skills");
    assert.strictEqual(uninstallMod.run(["--bogus"], { homeDir: helpHome }).exitCode, 1);
    assert.strictEqual(fs.existsSync(path.join(helpSkillDir, "SKILL.md")), true, "uninstall --bogus must not delete skills");
    const helpInitDir = path.join(tmpRoot, "help-init-empty");
    fs.mkdirSync(helpInitDir, { recursive: true });
    assert.strictEqual(runCli(["init", "--help"], helpInitDir).status, 0);
    assert.deepStrictEqual(fs.readdirSync(helpInitDir), [], "init --help must not scaffold files");
    assert.strictEqual(runCli(["init", "--preset"], helpInitDir).status, 1);
    assert.strictEqual(runCli(["init", "--preset", "--title", "Foo"], helpInitDir).status, 1);
    assert.strictEqual(runCli(["init", "eq-init", "--preset=itb-ta"], helpInitDir).status, 0);
    assert.ok(fs.readFileSync(path.join(helpInitDir, "eq-init", "metadata.yml"), "utf8").includes('preset: "itb-ta"'));
    assert.strictEqual(syncHosts.run(["--help"], { homeDir: helpHome }).exitCode, 0);
    assert.strictEqual(syncHosts.run(["--hosts", "not-a-host"], { homeDir: helpHome }).exitCode, 1);
    assert.strictEqual(runCli(["setup", "--help"], helpInitDir).status, 0);
    assert.strictEqual(runCli(["setup", "--unknown"], helpInitDir).status, 1);

    assert.ok(uninstallMod.getClaudeDesktopConfigPath("/Users/a", "darwin").replace(/\\/g, "/").includes("Library/Application Support/Claude"));
    assert.ok(uninstallMod.getClaudeDesktopConfigPath("C:\\Users\\a", "win32", { APPDATA: "C:\\AppData" }).includes("AppData"));
    assert.ok(uninstallMod.getClaudeDesktopConfigPath("/home/a", "linux").replace(/\\/g, "/").includes(".config/Claude"));

    const trickyJsonc = [
      "{",
      '  // "mcpServers": { fake }',
      '  "mcpServers": {',
      '    "other": {',
      '      "env": {',
      '        "nyerast": { "keep": true }',
      "      }",
      "    },",
      '    "nyerast": { "command": "npx" } /* trailing comment */,',
      "  }",
      "}"
    ].join("\n");
    const cleanedTricky = uninstallMod.removeJsoncNestedKeys(trickyJsonc, "mcpServers", ["nyerast"]);
    assert.strictEqual(cleanedTricky.removed, true);
    const parsedTricky = uninstallMod.parseJsonc(cleanedTricky.text);
    assert.strictEqual(parsedTricky.mcpServers.nyerast, undefined);
    assert.deepStrictEqual(parsedTricky.mcpServers.other.env.nyerast, { keep: true });

    const trickyToml = [
      '[mcp_servers."nyerast"]',
      'command = "old"',
      "args = [",
      '  ["nested"]',
      "]",
      'extra = "old"',
      "",
      "[mcp_servers.other]",
      'command = "keep"'
    ].join("\n");
    const updatedTrickyToml = syncHosts.upsertCodexTomlMcpServer(trickyToml, "nyerast", { command: "npx", args: ["-y", "nyerast", "mcp"] });
    assert.strictEqual(updatedTrickyToml.includes('extra = "old"'), false, "Quoted TOML table replacement must consume past multi-line arrays");
    assert.ok(updatedTrickyToml.includes("[mcp_servers.other]"));
    assert.strictEqual((updatedTrickyToml.match(/\[mcp_servers\./g) || []).length, 2);
    const removedTrickyToml = uninstallMod.removeCodexTomlMcpServers(trickyToml, ["nyerast"]);
    assert.strictEqual(removedTrickyToml.removed, true);
    assert.strictEqual(removedTrickyToml.text.includes('extra = "old"'), false);
    assert.ok(removedTrickyToml.text.includes("[mcp_servers.other]"));

    const fourQuoteToml = '[mcp_servers.nyerast]\ncommand = "npx"\nargs = ["""hello "world""""]\n\n[mcp_servers.other]\ncommand = "keep-me"\n';
    const cleanedFourQuote = uninstallMod.removeCodexTomlMcpServers(fourQuoteToml, ["nyerast"]);
    assert.strictEqual(cleanedFourQuote.removed, true);
    assert.ok(cleanedFourQuote.text.includes("[mcp_servers.other]"), "4-quote TOML multi-line string must not wipe following tables");
    assert.ok(cleanedFourQuote.text.includes('command = "keep-me"'));

    const commentAfterPrimJsonc = '{"mcpServers": {"other": true/* comment }, */, "nyerast": {"command": "npx"}}}';
    const cleanedPrimJsonc = uninstallMod.removeJsoncNestedKeys(commentAfterPrimJsonc, "mcpServers", ["nyerast"]);
    assert.strictEqual(cleanedPrimJsonc.removed, true);
    const parsedPrimJsonc = uninstallMod.parseJsonc(cleanedPrimJsonc.text);
    assert.strictEqual(parsedPrimJsonc.mcpServers.nyerast, undefined);
    assert.strictEqual(parsedPrimJsonc.mcpServers.other, true);

    assert.strictEqual(uninstallMod.run(["help"], { homeDir: helpHome }).exitCode, 0);
    assert.strictEqual(fs.existsSync(path.join(helpSkillDir, "SKILL.md")), true, "uninstall help must not delete skills");
    assert.strictEqual(uninstallMod.run(["extra"], { homeDir: helpHome }).exitCode, 1);
    assert.strictEqual(fs.existsSync(path.join(helpSkillDir, "SKILL.md")), true, "uninstall extra positional must not delete skills");
    assert.strictEqual(presetMod.runPreset(["--help"], { silent: true }).exitCode, 0);
    assert.strictEqual(presetMod.runPreset(["validate", "--all"], { silent: true }).exitCode, 0);
    assert.throws(() => watchMod.runWatch(["/definitely-missing-nyerast-dir-xyz"], { registerSignals: false }), /not found/i);

    const chmodStage = fs.mkdtempSync(path.join(tmpRoot, "chmod-eperm-"));
    const origChmodSync = fs.chmodSync;
    try {
      fs.chmodSync = () => {
        const err = new Error("EPERM");
        err.code = "EPERM";
        throw err;
      };
      buildMod.prepareWorkspace(overlayDir, chmodStage, "pdf");
      assert.strictEqual(fs.existsSync(path.join(chmodStage, "presets", "standard.yml")), true, "prepareWorkspace must still stage files when chmodSync throws EPERM");
      assert.strictEqual(fs.existsSync(path.join(chmodStage, "locales", "doc", "en.yml")), true, "prepareWorkspace must still stage locales when chmodSync throws EPERM");
    } finally {
      fs.chmodSync = origChmodSync;
      fs.rmSync(chmodStage, { recursive: true, force: true });
    }

    const roFallbackDir = path.join(tmpRoot, "ro-overlay-ws");
    initMod.initProject({ targetDir: roFallbackDir, preset: "standard", silent: true });
    const roPresetsDir = path.join(roFallbackDir, "presets");
    fs.mkdirSync(roPresetsDir, { recursive: true });
    const roStdFile = path.join(roPresetsDir, "standard.yml");
    fs.writeFileSync(roStdFile, 'preset_id: "standard"\nname: "Local Writable Override"\n', "utf8");
    const roStage = fs.mkdtempSync(path.join(tmpRoot, "rostage-"));
    try {
      fs.mkdirSync(path.join(roStage, "presets"), { recursive: true });
      const existingRoFile = path.join(roStage, "presets", "standard.yml");
      fs.writeFileSync(existingRoFile, 'preset_id: "standard"\nname: "ReadOnly"\n', "utf8");
      try {
        fs.chmodSync(existingRoFile, 0o444);
      } catch (_) {}
      buildMod.prepareWorkspace(roFallbackDir, roStage, "pdf");
      assert.ok(fs.readFileSync(path.join(roStage, "presets", "standard.yml"), "utf8").includes("Local Writable Override"));
    } finally {
      try {
        fs.chmodSync(path.join(roStage, "presets", "standard.yml"), 0o644);
      } catch (_) {}
      fs.rmSync(roStage, { recursive: true, force: true });
    }

    const explicitCleanTarget = path.join(tmpRoot, "explicit-clean-target");
    fs.mkdirSync(explicitCleanTarget, { recursive: true });
    const tplSentinel = path.join(buildMod.PACKAGE_ROOT, "templates/default/Document.html");
    const hadSentinel = fs.existsSync(tplSentinel);
    if (!hadSentinel) fs.writeFileSync(tplSentinel, "sentinel", "utf8");
    try {
      cleanMod.runClean({ cwd: buildMod.PACKAGE_ROOT, targetArg: explicitCleanTarget, silent: true });
      assert.strictEqual(fs.existsSync(tplSentinel), true, "clean with explicit targetArg must not touch templates/default");
    } finally {
      if (!hadSentinel && fs.existsSync(tplSentinel)) fs.rmSync(tplSentinel, { force: true });
    }

    const asyncRuns = [];
    const asyncErrors = [];
    const asyncScheduler = watchMod.createWatchScheduler({
      debounceMs: 10,
      onError: (err) => asyncErrors.push(err.message),
      buildFn: async (name) => {
        asyncRuns.push("start:" + name);
        await new Promise((r) => setTimeout(r, 40));
        asyncRuns.push("end:" + name);
        if (name === "fail.md") throw new Error("boom");
      }
    });
    asyncScheduler.trigger("a.md");
    await new Promise((r) => setTimeout(r, 20));
    asyncScheduler.trigger("fail.md");
    await new Promise((r) => setTimeout(r, 120));
    asyncScheduler.dispose();
    assert.deepStrictEqual(asyncRuns, ["start:a.md", "end:a.md", "start:fail.md", "end:fail.md"]);
    assert.deepStrictEqual(asyncErrors, ["boom"]);

    const codexHome = path.join(tmpRoot, "codex-home");
    const codexDir = path.join(codexHome, ".codex");
    fs.mkdirSync(codexDir, { recursive: true });
    const codexConfigPath = path.join(codexDir, "config.toml");
    fs.writeFileSync(
      codexConfigPath,
      '# User Codex config\nmodel = "gpt-5.4"\n\n[mcp_servers.other]\ncommand = "other-bin"\nargs = ["--flag"]\n',
      "utf8"
    );
    const npxRoot = path.join(tmpRoot, ".npm", "_npx", "codex123", "node_modules", "nyerast");
    fs.mkdirSync(path.join(npxRoot, ".agents/skills/nyerast"), { recursive: true });
    fs.writeFileSync(path.join(npxRoot, ".agents/skills/nyerast/SKILL.md"), "# Nyerast Skill\n", "utf8");
    syncHosts.run([], { homeDir: codexHome, cwd: tmpRoot, packageRoot: npxRoot, skipInternalSync: true });
    assert.strictEqual(fs.existsSync(path.join(codexDir, "skills/nyerast/SKILL.md")), true, "Codex skill must be installed");
    const syncedCodexToml = fs.readFileSync(codexConfigPath, "utf8");
    assert.ok(syncedCodexToml.includes("# User Codex config"), "Codex TOML comments must be preserved");
    assert.ok(syncedCodexToml.includes("[mcp_servers.other]"), "Other Codex MCP servers must be preserved");
    assert.ok(syncedCodexToml.includes("[mcp_servers.nyerast]"), "Codex [mcp_servers.nyerast] must be added");
    assert.ok(syncedCodexToml.includes('args = ["-y", "nyerast", "mcp"]'));

    const realOutside = path.join(tmpRoot, "real-outside-dir");
    fs.mkdirSync(realOutside, { recursive: true });
    fs.writeFileSync(path.join(realOutside, "precious.txt"), "keep", "utf8");
    trySymlink(realOutside, path.join(codexDir, "skills/laporan"));

    fs.mkdirSync(path.join(codexHome, ".gemini/config"), { recursive: true });
    const corruptMcp = path.join(codexHome, ".gemini/config/mcp_config.json");
    fs.writeFileSync(corruptMcp, "{ broken json", "utf8");
    syncHosts.run(["--hosts", "antigravity"], { homeDir: codexHome, cwd: tmpRoot, packageRoot: npxRoot, skipInternalSync: true });
    assert.strictEqual(fs.readFileSync(corruptMcp, "utf8"), "{ broken json", "Malformed JSON MCP config must not be wiped");

    uninstallMod.run([], { homeDir: codexHome });
    assert.strictEqual(fs.existsSync(path.join(codexDir, "skills/nyerast")), false, "Codex skill must be uninstalled");
    assert.strictEqual(fs.existsSync(path.join(realOutside, "precious.txt")), true, "Uninstall must never follow symlinks to delete outside files");
    const cleanedCodexToml = fs.readFileSync(codexConfigPath, "utf8");
    assert.strictEqual(cleanedCodexToml.includes("[mcp_servers.nyerast]"), false, "Codex [mcp_servers.nyerast] must be removed on uninstall");
    assert.ok(cleanedCodexToml.includes("[mcp_servers.other]"), "Other Codex MCP servers must survive uninstall");
    assert.ok(cleanedCodexToml.includes("# User Codex config"), "Codex TOML comments must survive uninstall");
    console.log("  ✔ [Audit] Security hardening, symlink guards, Windows viewer, clean --help, and Codex CLI sync/uninstall passed");

    console.log("\nAll Nyerast engine and CLI tests passed!");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error("Engine test failed:", err);
  process.exit(1);
});
