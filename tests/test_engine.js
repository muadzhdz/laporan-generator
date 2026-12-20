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

    const sorted = ["bab10-end.md", "bab2-lit.md", "bab1-intro.md"].sort(buildMod.naturalCompare);
    assert.deepStrictEqual(sorted, ["bab1-intro.md", "bab2-lit.md", "bab10-end.md"]);

    const emptyThesisDir = path.join(tmpRoot, "empty-thesis");
    fs.mkdirSync(path.join(emptyThesisDir, "chapters"), { recursive: true });
    fs.writeFileSync(path.join(emptyThesisDir, "metadata.yml"), 'title: "Empty"\npreset: standard\n', "utf8");
    fs.writeFileSync(path.join(emptyThesisDir, "chapters", "notes.md"), "# Notes\n", "utf8");
    assert.throws(
      () => buildMod.collectInputFiles(emptyThesisDir, "thesis"),
      /bab\*\.md/i
    );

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
      assert.ok(fs.existsSync(pdfRes.outputPath));
      assert.ok(fs.statSync(pdfRes.outputPath).size > 10000);

      const docxRes = buildMod.buildDocx(path.join(ROOT, "templates/default"), {
        outputDir: path.join(tmpRoot, "tpl-out")
      });
      assert.ok(fs.existsSync(docxRes.outputPath));
      assert.ok(fs.statSync(docxRes.outputPath).size > 5000);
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
    fs.writeFileSync(path.join(cleanDir, "Laporan.pdf"), "pdf", "utf8");
    fs.writeFileSync(path.join(cleanDir, "Laporan.docx"), "docx", "utf8");
    fs.writeFileSync(path.join(cleanDir, "tmp", "scratch.txt"), "tmp", "utf8");
    fs.writeFileSync(path.join(cleanDir, "chapters", "bab1.md"), "# Keep me\n", "utf8");
    const cleanRes = cleanMod.runClean({ cwd: cleanDir, silent: true });
    assert.strictEqual(cleanRes.exitCode, 0);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "Laporan.pdf")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "Laporan.docx")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "tmp")), false);
    assert.strictEqual(fs.existsSync(path.join(cleanDir, "chapters", "bab1.md")), true);

    const viewMissing = viewMod.runView({ cwd: cleanDir, silent: true });
    assert.notStrictEqual(viewMissing.exitCode, 0);

    const viewDir = path.join(tmpRoot, "view-missing-bin");
    fs.mkdirSync(viewDir, { recursive: true });
    fs.writeFileSync(path.join(viewDir, "Laporan.pdf"), "%PDF-1.4\n", "utf8");
    const viewNoViewer = viewMod.runView({
      cwd: viewDir,
      silent: true,
      viewer: { cmd: "nyerast-nonexistent-pdf-viewer-bin", args: [path.join(viewDir, "Laporan.pdf")] }
    });
    assert.strictEqual(viewNoViewer.exitCode, 1);

    assert.strictEqual(watchMod.shouldIgnoreWatchPath("Laporan.pdf"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("Laporan.docx"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath(".git/index"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("tmp/out.typ"), true);
    assert.strictEqual(watchMod.shouldIgnoreWatchPath("chapters/bab1.md"), false);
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
    assert.strictEqual(pkg.version, "0.1.0");
    assert.strictEqual(pkg.main, "bin/nyerast.js");
    assert.deepStrictEqual(pkg.bin, {
      nyerast: "bin/nyerast.js",
      "nyerast-mcp": "bin/mcp-server.js"
    });
    assert.strictEqual(pkg.dependencies, undefined);

    const verRes = runCli(["--version"]);
    assert.strictEqual(verRes.status, 0);
    assert.strictEqual(verRes.stdout.trim(), "0.1.0");

    const helpRes = runCli(["help"]);
    assert.strictEqual(helpRes.status, 0);
    assert.ok(helpRes.stdout.includes("NYERAST"));
    assert.strictEqual(/PENGGUNAAN|KOMPILASI|Perintah tidak dikenal/i.test(helpRes.stdout), false);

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
    assert.ok(fs.existsSync(path.join(initDir, "chapters")));

    const statsCliRes = runCli(["stats", initDir, "--json"]);
    assert.strictEqual(statsCliRes.status, 0, statsCliRes.stderr);
    console.log("  ✔ [AC-3] Pure Node.js CLI and package.json checks passed");

    // AC-5: Host sync, uninstall, setup, plugin manifest, completions, .agents/skills/nyerast
    const plugin = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin/plugin.json"), "utf8"));
    assert.strictEqual(plugin.name, "nyerast");
    assert.strictEqual(plugin.version, "0.1.0");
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
    assert.ok(dockerArgs.includes("muadzhdz/nyerast"));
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

    console.log("\nAll Nyerast engine and CLI tests passed!");
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error("Engine test failed:", err);
  process.exit(1);
});
