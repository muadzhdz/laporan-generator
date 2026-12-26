"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { runProcess, httpsGet, TOOLS } = require("../lib/mcp");

async function runMcpTest() {
  console.log("Starting MCP Server automated test...");
  const serverPath = path.join(__dirname, "../bin/mcp-server.js");
  const proc = spawn("node", [serverPath], {
    stdio: ["pipe", "pipe", "pipe"]
  });
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-mcp-test-"));
  const testProject = path.join(tempRoot, "project");
  process.on("exit", () => {
    proc.kill();
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch (_) {}
  });

  let buffer = "";
  const responses = [];

  proc.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    const lines = buffer.split("\n");
    buffer = lines.pop(); // keep remainder
    for (const line of lines) {
      if (line.trim()) {
        try {
          responses.push(JSON.parse(line.trim()));
        } catch (e) {
          console.error("Failed to parse line:", line);
        }
      }
    }
  });

  proc.stderr.on("data", (data) => {
    process.stderr.write("  [MCP Server Log] " + data);
  });

  function send(msg) {
    proc.stdin.write(JSON.stringify(msg) + "\n");
  }

  async function waitForResponse(id, timeoutMs = 7000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const idx = responses.findIndex((r) => r.id === id);
      if (idx !== -1) {
        return responses.splice(idx, 1)[0];
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("Timeout waiting for response to id: " + id);
  }

  send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "test-client", version: "1.0.0" }
    }
  });
  const initRes = await waitForResponse(1);
  assert.strictEqual(initRes.jsonrpc, "2.0");
  assert.strictEqual(initRes.result.protocolVersion, "2025-03-26");
  assert.ok(initRes.result.serverInfo);
  const pkgVersion = JSON.parse(fs.readFileSync(path.join(__dirname, "../package.json"), "utf8")).version;
  assert.strictEqual(initRes.result.serverInfo.name, "nyerast");
  assert.strictEqual(initRes.result.serverInfo.version, pkgVersion);

  send({
    jsonrpc: "2.0",
    id: 101,
    method: "initialize",
    params: { protocolVersion: "2099-01-01", capabilities: {} }
  });
  const fallbackInitRes = await waitForResponse(101);
  assert.strictEqual(fallbackInitRes.result.protocolVersion, "2024-11-05");
  console.log("  ✔ [OK] initialize negotiates supported protocolVersion and falls back safely");

  send({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {}
  });
  const listRes = await waitForResponse(2);
  assert.ok(Array.isArray(listRes.result.tools));
  const toolNames = listRes.result.tools.map((t) => t.name);
  assert.deepStrictEqual(toolNames, TOOLS.map((tool) => tool.name));
  const initTool = listRes.result.tools.find((tool) => tool.name === "nyerast_init");
  const expectedPresets = fs.readdirSync(path.join(__dirname, "../presets"))
    .filter((file) => file.endsWith(".yml"))
    .map((file) => file.slice(0, -4))
    .sort();
  assert.deepStrictEqual(initTool.inputSchema.properties.preset.enum, expectedPresets);
  assert.ok(expectedPresets.includes("jurnal-uajy"));
  assert.ok(expectedPresets.includes("jurnal-standar"));
  console.log("  ✔ [OK] tools/list returns all " + toolNames.length + " tools and current preset schema");

  send({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "nyerast_presets",
      arguments: { action: "list" }
    }
  });
  const presetsRes = await waitForResponse(3);
  assert.ok(presetsRes.result.content);
  const parsedPresets = JSON.parse(presetsRes.result.content[0].text);
  assert.ok(Array.isArray(parsedPresets.presets));
  assert.ok(parsedPresets.presets.length >= 6);
  console.log("  ✔ [OK] nyerast_presets returned " + parsedPresets.presets.length + " presets");

  send({
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: {
      name: "nyerast_presets",
      arguments: { action: "get", preset_name: "itb-ta" }
    }
  });
  const getPresetRes = await waitForResponse(4);
  assert.ok(getPresetRes.result.content[0].text.includes("itb"));
  console.log("  ✔ [OK] nyerast_presets get itb-ta valid");

  send({
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: {
      name: "nyerast_presets",
      arguments: { action: "get", preset_name: "../../README" }
    }
  });
  const traversalRes = await waitForResponse(12);
  assert.strictEqual(traversalRes.result.isError, true);
  assert.match(traversalRes.result.content[0].text, /Unknown preset/);
  console.log("  ✔ [OK] preset lookup rejects path traversal");

  send({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: {
      name: "nyerast_stats",
      arguments: { target_dir: path.join(__dirname, "..") }
    }
  });
  const statsRes = await waitForResponse(5);
  const statsData = JSON.parse(statsRes.result.content[0].text);
  assert.ok(statsData.total_words > 0);
  console.log("  ✔ [OK] nyerast_stats returned total_words: " + statsData.total_words);

  send({
    jsonrpc: "2.0",
    id: 6,
    method: "tools/call",
    params: {
      name: "nyerast_doctor",
      arguments: { target_dir: path.join(__dirname, "..") }
    }
  });
  const doctorRes = await waitForResponse(6);
  assert.ok(doctorRes.result, JSON.stringify(doctorRes));
  assert.ok(!doctorRes.result.isError, doctorRes.result.content && doctorRes.result.content[0].text);
  const doctorData = JSON.parse(doctorRes.result.content[0].text);
  assert.ok(doctorData.status);
  assert.ok(doctorData.dependencies);
  console.log("  ✔ [OK] nyerast_doctor returned status: " + doctorData.status);

  send({
    jsonrpc: "2.0",
    id: 7,
    method: "tools/call",
    params: {
      name: "nyerast_citations",
      arguments: { action: "validate", target_dir: path.join(__dirname, "..") }
    }
  });
  const citeRes = await waitForResponse(7);
  const citeData = JSON.parse(citeRes.result.content[0].text);
  assert.strictEqual(citeData.valid, true);
  assert.ok(citeData.totalEntries > 0);
  console.log("  ✔ [OK] nyerast_citations validate returned " + citeData.totalEntries + " bib entries");

  send({
    jsonrpc: "2.0",
    id: 8,
    method: "resources/list",
    params: {}
  });
  const resList = await waitForResponse(8);
  assert.ok(Array.isArray(resList.result.resources));
  assert.ok(resList.result.resources.length >= 4);
  const resUris = resList.result.resources.map((r) => r.uri);
  assert.ok(resUris.includes("nyerast://docs/preset-guide"), "resources/list must include nyerast://docs/preset-guide");
  assert.strictEqual(resUris.includes("nyerast://docs/campus-guide"), false, "resources/list must omit legacy campus-guide");
  console.log("  ✔ [OK] resources/list returned " + resList.result.resources.length + " resources");

  send({
    jsonrpc: "2.0",
    id: 191,
    method: "resources/read",
    params: { uri: "nyerast://docs/preset-guide" }
  });
  const presetGuideRes = await waitForResponse(191);
  assert.ok(presetGuideRes.result.contents[0].text.length > 100);
  assert.match(presetGuideRes.result.contents[0].text, /Preset/i);

  send({
    jsonrpc: "2.0",
    id: 192,
    method: "resources/read",
    params: { uri: "nyerast://docs/campus-guide" }
  });
  const legacyGuideRes = await waitForResponse(192);
  assert.strictEqual(legacyGuideRes.result.contents[0].text, presetGuideRes.result.contents[0].text);
  console.log("  ✔ [OK] resources/read preset-guide and campus-guide alias return identical content");

  send({
    jsonrpc: "2.0",
    id: 9,
    method: "resources/read",
    params: { uri: "nyerast://presets/all" }
  });
  const resRead = await waitForResponse(9);
  assert.ok(resRead.result.contents);
  const presetsJson = JSON.parse(resRead.result.contents[0].text);
  assert.ok(presetsJson.presets.length >= 10);
  console.log("  ✔ [OK] resources/read nyerast://presets/all returned " + presetsJson.presets.length + " presets");

  send({
    jsonrpc: "2.0",
    id: 19,
    method: "resources/read",
    params: { uri: "nyerast://docs/preset-sources" }
  });
  const presetSourcesRes = await waitForResponse(19);
  assert.match(presetSourcesRes.result.contents[0].text, /Verification Status/i);
  assert.match(presetSourcesRes.result.contents[0].text, /ipb-ppki/);
  assert.match(presetSourcesRes.result.contents[0].text, /academic-standard/);
  console.log("  ✔ [OK] resources/read preset sources returned scope and verification status");

  send({
    jsonrpc: "2.0",
    id: 13,
    method: "resources/read",
    params: { uri: "nyerast://presets/../../README" }
  });
  const unsafeResourceRes = await waitForResponse(13);
  assert.strictEqual(unsafeResourceRes.error.code, -32602);
  console.log("  ✔ [OK] preset resources reject path traversal");

  send({
    jsonrpc: "2.0",
    id: 10,
    method: "prompts/list",
    params: {}
  });
  const promptList = await waitForResponse(10);
  assert.ok(Array.isArray(promptList.result.prompts));
  console.log("  ✔ [OK] prompts/list returned " + promptList.result.prompts.length + " prompts");

  send({
    jsonrpc: "2.0",
    id: 11,
    method: "prompts/get",
    params: { name: "academic_interview" }
  });
  const promptGet = await waitForResponse(11);
  assert.ok(promptGet.result.messages);
  console.log("  ✔ [OK] prompts/get academic_interview returned valid prompt");

  const failedProcess = await runProcess("nyerast-command-that-does-not-exist", []);
  assert.ok(failedProcess.error);
  const nonzeroProcess = await runProcess(process.execPath, ["-e", "process.exit(7)"]);
  assert.strictEqual(nonzeroProcess.status, 7);
  const timedOutProcess = await runProcess(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { timeoutMs: 100 });
  assert.strictEqual(timedOutProcess.timedOut, true);
  assert.strictEqual(timedOutProcess.status, 124);
  await assert.rejects(httpsGet("http://127.0.0.1"), /Only HTTPS requests are allowed/);
  console.log("  ✔ [OK] subprocess missing-command, exit-code, and timeout cases");

  send({
    jsonrpc: "2.0",
    id: 14,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: { target_dir: testProject, preset: "standard" }
    }
  });
  const initProjectRes = await waitForResponse(14);
  assert.strictEqual(JSON.parse(initProjectRes.result.content[0].text).success, true);
  for (const forbidden of ["scripts", "presets", "template.typ", "docx.lua", "reference.docx", "apa.csl", "ieee.csl"]) {
    assert.strictEqual(
      fs.existsSync(path.join(testProject, forbidden)),
      false,
      "Default thin nyerast_init must not copy " + forbidden
    );
  }

  send({
    jsonrpc: "2.0",
    id: 15,
    method: "tools/call",
    params: {
      name: "nyerast_build",
      arguments: { target_dir: testProject, format: "all" }
    }
  });
  const buildRes = await waitForResponse(15, 180000);
  const buildData = JSON.parse(buildRes.result.content[0].text);
  assert.strictEqual(buildData.status, "SUCCESS");
  assert.strictEqual(buildData.outputName, "Document");
  assert.deepStrictEqual(buildData.requestedFormats, ["pdf", "docx"]);
  assert.deepStrictEqual(buildData.formatStatus, { pdf: "built", docx: "built" });
  assert.strictEqual(path.basename(buildData.pdfPath), "Document.pdf");
  assert.strictEqual(path.basename(buildData.docxPath), "Document.docx");
  assert.strictEqual(buildData.pdfGenerated, true);
  assert.strictEqual(buildData.docxGenerated, true);

  send({
    jsonrpc: "2.0",
    id: 150,
    method: "tools/call",
    params: {
      name: "nyerast_build",
      arguments: { target_dir: testProject, format: "pdf" }
    }
  });
  const pdfOnlyRes = await waitForResponse(150, 120000);
  const pdfOnlyData = JSON.parse(pdfOnlyRes.result.content[0].text);
  assert.deepStrictEqual(pdfOnlyData.requestedFormats, ["pdf"]);
  assert.deepStrictEqual(pdfOnlyData.formatStatus, { pdf: "built", docx: "not_requested" });
  assert.strictEqual(pdfOnlyData.pdfGenerated, true);
  assert.strictEqual(pdfOnlyData.docxGenerated, false, "Stale unrequested DOCX must not be reported as docxGenerated: true");

  send({
    jsonrpc: "2.0",
    id: 151,
    method: "tools/call",
    params: {
      name: "nyerast_presets",
      arguments: { action: "get" }
    }
  });
  const missingPresetNameRes = await waitForResponse(151);
  assert.strictEqual(missingPresetNameRes.result.isError, true);
  assert.match(missingPresetNameRes.result.content[0].text, /Missing preset_name/i);

  const guardChapter = path.join(testProject, "chapters/chapter1-introduction.md");
  fs.writeFileSync(guardChapter, "# INTRODUCTION\n\nMCP GUARDED PROSE\n", "utf8");
  send({
    jsonrpc: "2.0",
    id: 152,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: { target_dir: testProject, force: true }
    }
  });
  const mcpForceGuardRes = await waitForResponse(152);
  assert.strictEqual(mcpForceGuardRes.result.isError, true, "nyerast_init failure must set isError: true");
  const mcpForceGuardData = JSON.parse(mcpForceGuardRes.result.content[0].text);
  assert.strictEqual(mcpForceGuardData.success, false);
  assert.ok(fs.readFileSync(guardChapter, "utf8").includes("MCP GUARDED PROSE"));

  send({
    jsonrpc: "2.0",
    id: 153,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: { target_dir: testProject, overwrite_author_files: true }
    }
  });
  const mcpOverwriteRes = await waitForResponse(153);
  const mcpOverwriteData = JSON.parse(mcpOverwriteRes.result.content[0].text);
  assert.strictEqual(mcpOverwriteData.success, true);
  assert.strictEqual(fs.readFileSync(guardChapter, "utf8").includes("MCP GUARDED PROSE"), false);

  const unsafeMcpProject = path.join(tempRoot, "unsafe-mcp-output");
  fs.mkdirSync(path.join(unsafeMcpProject, "chapters"), { recursive: true });
  fs.writeFileSync(path.join(unsafeMcpProject, "metadata.yml"), 'title: "Bad"\noutput_name: "../escape"\n', "utf8");
  fs.writeFileSync(path.join(unsafeMcpProject, "chapters/chapter1.md"), "# Intro\n", "utf8");
  send({
    jsonrpc: "2.0",
    id: 142,
    method: "tools/call",
    params: {
      name: "nyerast_build",
      arguments: { target_dir: unsafeMcpProject, format: "pdf" }
    }
  });
  const unsafeBuildRes = await waitForResponse(142);
  assert.strictEqual(unsafeBuildRes.result.isError, true);
  assert.match(unsafeBuildRes.result.content[0].text, /Invalid output_name/);
  assert.strictEqual(fs.existsSync(path.join(tempRoot, "escape.pdf")), false);

  const metaBeforeEject = fs.readFileSync(path.join(testProject, "metadata.yml"), "utf8");
  send({
    jsonrpc: "2.0",
    id: 140,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: { target_dir: testProject, eject_template: true }
    }
  });
  const ejectExistingRes = await waitForResponse(140);
  const ejectExistingData = JSON.parse(ejectExistingRes.result.content[0].text);
  assert.strictEqual(ejectExistingData.success, true);
  assert.strictEqual(ejectExistingData.ejectedOnly, true);
  assert.strictEqual(fs.readFileSync(path.join(testProject, "metadata.yml"), "utf8"), metaBeforeEject);
  for (const tplFile of ["template.typ", "docx.lua", "reference.docx", "apa.csl", "ieee.csl"]) {
    assert.strictEqual(
      fs.existsSync(path.join(testProject, tplFile)),
      true,
      "nyerast_init eject_template:true must eject " + tplFile
    );
  }

  const ejectFreshProject = path.join(tempRoot, "eject-fresh-project");
  send({
    jsonrpc: "2.0",
    id: 141,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: { target_dir: ejectFreshProject, preset: "standard", eject_template: true }
    }
  });
  const ejectFreshRes = await waitForResponse(141);
  assert.strictEqual(JSON.parse(ejectFreshRes.result.content[0].text).success, true);
  for (const expected of ["metadata.yml", "cover.md", "template.typ", "docx.lua", "reference.docx", "apa.csl", "ieee.csl"]) {
    assert.strictEqual(
      fs.existsSync(path.join(ejectFreshProject, expected)),
      true,
      "Fresh nyerast_init with eject_template:true must include " + expected
    );
  }
  console.log("  ✔ [OK] nyerast_init thin workspace and eject_template:true verified over MCP");

  send({
    jsonrpc: "2.0",
    id: 16,
    method: "tools/call",
    params: {
      name: "nyerast_import",
      arguments: {
        source_file: path.join(testProject, "Document.docx"),
        target_dir: testProject,
        target_file: "chapters/imported.md"
      }
    }
  });
  const importRes = await waitForResponse(16, 30000);
  assert.strictEqual(importRes.result.isError, undefined, JSON.stringify(importRes.result));
  assert.ok(fs.existsSync(path.join(testProject, "chapters/imported.md")));

  const outsideImport = path.join(tempRoot, "outside.md");
  const symlinkImport = path.join(testProject, "chapters/outside.md");
  try {
    fs.symlinkSync(outsideImport, symlinkImport);
    send({
      jsonrpc: "2.0",
      id: 18,
      method: "tools/call",
      params: {
        name: "nyerast_import",
        arguments: {
          source_file: path.join(testProject, "Document.docx"),
          target_dir: testProject,
          target_file: "chapters/outside.md"
        }
      }
    });
    const symlinkRes = await waitForResponse(18);
    assert.strictEqual(symlinkRes.result.isError, true);
    assert.match(symlinkRes.result.content[0].text, /symbolic links/);
    assert.strictEqual(fs.existsSync(outsideImport), false);
    console.log("  ✔ [OK] import destination rejects symlink escape");
  } catch (error) {
    if (error.code !== "EPERM" && error.code !== "EACCES" && error.code !== "ENOSYS") throw error;
    console.log("  - [SKIP] symlink protection test unsupported on this platform");
  } finally {
    try { fs.unlinkSync(symlinkImport); } catch (_) {}
  }

  send({
    jsonrpc: "2.0",
    id: 17,
    method: "tools/call",
    params: {
      name: "nyerast_audit",
      arguments: { target_dir: testProject }
    }
  });
  const auditRes = await waitForResponse(17);
  assert.ok(JSON.parse(auditRes.result.content[0].text).summary);

  send({
    jsonrpc: "2.0",
    id: 18,
    method: "tools/call",
    params: {
      name: "nyerast_verify_citations",
      arguments: { target_dir: testProject, bib_file: "references.bib", offline: true }
    }
  });
  const verifyRes = await waitForResponse(18);
  assert.ok(JSON.parse(verifyRes.result.content[0].text).total_entries >= 0);

  const outsideBib = path.join(tempRoot, "outside.bib");
  fs.writeFileSync(outsideBib, "@book{out2026,\n  title={Outside},\n  year={2026}\n}\n", "utf8");
  send({
    jsonrpc: "2.0",
    id: 19,
    method: "tools/call",
    params: {
      name: "nyerast_verify_citations",
      arguments: { target_dir: testProject, bib_file: outsideBib, offline: true }
    }
  });
  const absBibRes = await waitForResponse(19);
  assert.strictEqual(absBibRes.result.isError, true);
  assert.match(absBibRes.result.content[0].text, /must stay inside the document directory/);

  send({
    jsonrpc: "2.0",
    id: 20,
    method: "tools/call",
    params: {
      name: "nyerast_verify_citations",
      arguments: { target_dir: testProject, bib_file: "../outside.bib", offline: true }
    }
  });
  const relBibRes = await waitForResponse(20);
  assert.strictEqual(relBibRes.result.isError, true);
  assert.match(relBibRes.result.content[0].text, /must stay inside the document directory/);

  const smithBib = "@article{smith2024,\n  title={Alpha},\n  author={Smith},\n  year={2024}\n}";
  const smithABib = "@article{smith2024a,\n  title={Beta},\n  author={Smith},\n  year={2024}\n}";
  const smithUpperBib = "@article{Smith2024,\n  title={Gamma},\n  author={Smith},\n  year={2024}\n}";
  send({
    jsonrpc: "2.0",
    id: 21,
    method: "tools/call",
    params: { name: "nyerast_citations", arguments: { action: "add_citation", target_dir: testProject, bibtex: smithBib } }
  });
  assert.strictEqual(JSON.parse((await waitForResponse(21)).result.content[0].text).status, "SUCCESS");

  send({
    jsonrpc: "2.0",
    id: 22,
    method: "tools/call",
    params: { name: "nyerast_citations", arguments: { action: "add_citation", target_dir: testProject, bibtex: smithABib } }
  });
  assert.strictEqual(JSON.parse((await waitForResponse(22)).result.content[0].text).status, "SUCCESS");

  const bibBeforeDup = fs.readFileSync(path.join(testProject, "references.bib"), "utf8");
  send({
    jsonrpc: "2.0",
    id: 23,
    method: "tools/call",
    params: { name: "nyerast_citations", arguments: { action: "add_citation", target_dir: testProject, bibtex: smithUpperBib } }
  });
  const dupRes = await waitForResponse(23);
  assert.strictEqual(dupRes.result.isError, undefined);
  assert.strictEqual(JSON.parse(dupRes.result.content[0].text).status, "DUPLICATE");
  assert.strictEqual(fs.readFileSync(path.join(testProject, "references.bib"), "utf8"), bibBeforeDup);

  fs.appendFileSync(path.join(testProject, "chapters/chapter1-introduction.md"), "\nMissing citation [@missing_cite_key_403].\n", "utf8");
  send({
    jsonrpc: "2.0",
    id: 24,
    method: "tools/call",
    params: { name: "nyerast_doctor", arguments: { target_dir: testProject } }
  });
  const errDocRes = await waitForResponse(24);
  assert.strictEqual(errDocRes.result.isError, undefined, JSON.stringify(errDocRes.result));
  const errDocJson = JSON.parse(errDocRes.result.content[0].text);
  assert.strictEqual(errDocJson.status, "ERROR");
  assert.ok(errDocJson.errors_count >= 1);

  const clicheMd = path.join(testProject, "chapters/chapter1-introduction.md");
  fs.writeFileSync(
    clicheMd,
    "# Pendahuluan\n\n" +
      "Selain itu, hal ini memainkan peran krusial secara komprehensif dalam era digital. " +
      "Namun demikian, peran krusial tersebut tak terbantahkan secara signifikan dan menyeluruh. " +
      "Oleh karena itu, lanskap sistem ini secara mendalam patut dicatat tidak dapat dipungkiri. " +
      "Dengan demikian, titik balik penting ini selaras dengan peran krusial secara komprehensif.\n",
    "utf8"
  );
  send({
    jsonrpc: "2.0",
    id: 25,
    method: "tools/call",
    params: { name: "nyerast_audit", arguments: { target_dir: clicheMd, strict: true } }
  });
  const strictAuditRes = await waitForResponse(25);
  assert.strictEqual(strictAuditRes.result.isError, undefined, JSON.stringify(strictAuditRes.result));
  const strictAuditJson = JSON.parse(strictAuditRes.result.content[0].text);
  assert.strictEqual(strictAuditJson.summary.passed_strict, false);

  fs.mkdirSync(path.join(testProject, ".cache"), { recursive: true });
  fs.writeFileSync(
    path.join(testProject, ".cache/doi_cache.json"),
    JSON.stringify({ "10.9999/broken": { valid: false, status_code: 404, error: "HTTP 404" } }),
    "utf8"
  );
  fs.writeFileSync(
    path.join(testProject, "bad.bib"),
    "@article{bad2026,\n  title={Broken},\n  year={2026},\n  doi={10.9999/broken}\n}\n",
    "utf8"
  );
  send({
    jsonrpc: "2.0",
    id: 26,
    method: "tools/call",
    params: { name: "nyerast_verify_citations", arguments: { target_dir: testProject, bib_file: "bad.bib", offline: true } }
  });
  const degradedVerifyRes = await waitForResponse(26);
  assert.strictEqual(degradedVerifyRes.result.isError, undefined, JSON.stringify(degradedVerifyRes.result));
  const degradedVerifyJson = JSON.parse(degradedVerifyRes.result.content[0].text);
  assert.strictEqual(degradedVerifyJson.status, "DEGRADED");
  assert.strictEqual(degradedVerifyJson.failed_dois, 1);

  const mcpMod = require("../lib/mcp");
  const pkg = require("../package.json");
  assert.strictEqual(mcpMod.VERSION, pkg.version);
  assert.ok(!mcpMod.USER_AGENT.includes("support@example.com"));
  assert.ok(mcpMod.USER_AGENT.includes("contact@muadz.dev"));

  assert.strictEqual(mcpMod.isPrivateOrReservedIp("0:0:0:0:0:0:0:1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("0:0:0:0:0:ffff:127.0.0.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("0:0:0:0:0:ffff:7f00:1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("64:ff9b::127.0.0.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("192.0.2.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("198.51.100.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("203.0.113.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("::127.0.0.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("::ffff:0:127.0.0.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("fec0::1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("2002:7f00:0001::1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("2001:0000:4136:e378:8000:63bf:3fff:fdd2"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("93.184.216.34"), false);
  const pinnedList = await mcpMod.assertPublicHost("93.184.216.34");
  assert.deepStrictEqual(pinnedList, [{ address: "93.184.216.34", family: 4 }]);
  const normInitDir = path.join(tempRoot, "mcp-norm-preset-init");
  const normInitRes = await mcpMod.handleToolCall("nyerast_init", { target_dir: normInitDir, preset: "itb-ta.yml" });
  assert.strictEqual(normInitRes.isError, undefined, JSON.stringify(normInitRes));
  assert.ok(fs.readFileSync(path.join(normInitDir, "metadata.yml"), "utf8").includes('preset: "itb-ta"'));
  assert.deepStrictEqual(
    mcpMod.filterRedirectHeaders({ Accept: "application/x-bibtex", Authorization: "Bearer secret", Cookie: "a=b" }, false),
    { Accept: "application/x-bibtex" }
  );
  assert.strictEqual(mcpMod.encodeDoiPath("10.1145/3377811.3380327"), "10.1145/3377811.3380327");
  assert.deepStrictEqual(mcpMod.extractBibKeys("  @article{indented2026,\n  title={Hi}\n}\n"), ["indented2026"]);

  const skillText = fs.readFileSync(path.join(__dirname, "../.agents/skills/nyerast/SKILL.md"), "utf8");
  const toolByName = new Map(mcpMod.TOOLS.map((t) => [t.name, t]));
  const skillToolMatches = skillText.matchAll(/`(nyerast_[a-z_]+)\(\{([^}]*)\}\)`/g);
  for (const m of skillToolMatches) {
    const tName = m[1];
    const tool = toolByName.get(tName);
    assert.ok(tool, "SKILL.md references unknown MCP tool: " + tName);
    const props = (tool.inputSchema && tool.inputSchema.properties) || {};
    for (const rawPart of m[2].split(",")) {
      const key = rawPart.split(":")[0].trim();
      if (!key) continue;
      assert.ok(Object.prototype.hasOwnProperty.call(props, key), "SKILL.md parameter '" + key + "' missing in " + tName + " schema");
    }
  }

  assert.strictEqual(typeof mcpMod.computeBuildOutcome, "function", "lib/mcp.js must export computeBuildOutcome");
  assert.deepStrictEqual(
    mcpMod.computeBuildOutcome(["pdf", "docx"], { pdf: "built", docx: "built" }),
    { status: "SUCCESS", exitCode: 0 }
  );
  assert.deepStrictEqual(
    mcpMod.computeBuildOutcome(["pdf", "docx"], { pdf: "built", docx: "failed" }),
    { status: "FAILED", exitCode: 1 }
  );
  assert.deepStrictEqual(
    mcpMod.computeBuildOutcome(["pdf"], { pdf: "failed", docx: "not_requested" }),
    { status: "FAILED", exitCode: 1 }
  );
  assert.deepStrictEqual(
    mcpMod.computeBuildOutcome(["docx"], { pdf: "not_requested", docx: "built" }),
    { status: "SUCCESS", exitCode: 0 }
  );

  // Total failure over live MCP stdio boundary
  const brokenBuildDir = path.join(tempRoot, "broken-build-dir");
  fs.mkdirSync(brokenBuildDir, { recursive: true });
  send({
    jsonrpc: "2.0",
    id: 27,
    method: "tools/call",
    params: { name: "nyerast_build", arguments: { target_dir: brokenBuildDir, format: "all" } }
  });
  const totalFailRes = await waitForResponse(27, 60000);
  assert.strictEqual(totalFailRes.result.isError, true, "Total build failure must set isError: true");
  const totalFailPayload = JSON.parse(totalFailRes.result.content[0].text);
  assert.strictEqual(totalFailPayload.status, "FAILED");
  assert.strictEqual(totalFailPayload.exitCode, 1);
  assert.deepStrictEqual(totalFailPayload.formatStatus, { pdf: "failed", docx: "failed" });

  // Partial failure over live MCP stdio boundary (PDF succeeds, DOCX fails due to broken local docx.lua)
  const partialBuildDir = path.join(tempRoot, "partial-build-dir");
  send({
    jsonrpc: "2.0",
    id: 28,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: { target_dir: partialBuildDir, preset: "standard", eject_template: true }
    }
  });
  await waitForResponse(28);
  fs.writeFileSync(path.join(partialBuildDir, "docx.lua"), "function Pandoc() invalid lua syntax !!!\n", "utf8");
  send({
    jsonrpc: "2.0",
    id: 29,
    method: "tools/call",
    params: { name: "nyerast_build", arguments: { target_dir: partialBuildDir, format: "all" } }
  });
  const partialFailRes = await waitForResponse(29, 120000);
  assert.strictEqual(partialFailRes.result.isError, true, "Partial build failure must set isError: true");
  const partialFailPayload = JSON.parse(partialFailRes.result.content[0].text);
  assert.strictEqual(partialFailPayload.status, "FAILED");
  assert.strictEqual(partialFailPayload.exitCode, 1);
  assert.deepStrictEqual(partialFailPayload.formatStatus, { pdf: "built", docx: "failed" });
  assert.strictEqual(partialFailPayload.pdfGenerated, true);
  assert.strictEqual(partialFailPayload.docxGenerated, false);
  console.log("  ✔ [OK] MCP live stdio total-failure and partial-failure nyerast_build verified");

  const mcpSingleAuthDir = path.join(tempRoot, "mcp-single-author-m7");
  send({
    jsonrpc: "2.0",
    id: 30,
    method: "tools/call",
    params: {
      name: "nyerast_init",
      arguments: {
        target_dir: mcpSingleAuthDir,
        preset: "ui-skripsi",
        title: "MCP Author Collapse Test",
        author_name: "Dr. Ada Lovelace",
        author_id: "1843001",
        list_of_figures: true,
        list_of_tables: true
      }
    }
  });
  const mcpSingleAuthRes = await waitForResponse(30);
  assert.strictEqual(mcpSingleAuthRes.result.isError, undefined, JSON.stringify(mcpSingleAuthRes.result));
  const mcpSingleMeta = fs.readFileSync(path.join(mcpSingleAuthDir, "metadata.yml"), "utf8");
  assert.ok(mcpSingleMeta.includes('name: "Dr. Ada Lovelace"'));
  assert.ok(mcpSingleMeta.includes('nim: "1843001"'));
  assert.strictEqual(mcpSingleMeta.includes("Author Two"), false, "MCP nyerast_init author_name must collapse dummy authors");
  assert.strictEqual(mcpSingleMeta.includes("Author Three"), false);
  assert.strictEqual((mcpSingleMeta.match(/^\s*-\s*name:/gm) || []).length, 1);
  assert.ok(/list_of_figures:\s*true/.test(mcpSingleMeta), "MCP nyerast_init must support list_of_figures");
  assert.ok(/list_of_tables:\s*true/.test(mcpSingleMeta), "MCP nyerast_init must support list_of_tables");
  console.log("  ✔ [OK] MCP nyerast_init single-author collapse and list_of_figures/list_of_tables parity verified");
  console.log("  ✔ [OK] MCP init, PDF/DOCX build, import, audit, boundary, dedupe, and diagnostic JSON");

  // Security & protocol hardening tests over live MCP stdio
  send({
    jsonrpc: "2.0",
    id: 31,
    method: "tools/call",
    params: {
      name: "nyerast_import",
      arguments: { source_file: "/etc/passwd", target_dir: testProject }
    }
  });
  const importEscapeRes = await waitForResponse(31);
  assert.strictEqual(importEscapeRes.result.isError, true, "nyerast_import must reject source_file outside target_dir");
  assert.match(importEscapeRes.result.content[0].text, /must stay inside/);

  send({
    jsonrpc: "2.0",
    id: 32,
    method: "tools/call",
    params: {
      name: "nyerast_citations",
      arguments: { action: "add_citation", target_dir: testProject, bibtex: "@article{unbalanced,\n  title={Oops" }
    }
  });
  const unbalancedBibRes = await waitForResponse(32);
  assert.strictEqual(unbalancedBibRes.result.isError, true, "add_citation must reject unbalanced BibTeX");

  send({
    jsonrpc: "2.0",
    id: 33,
    method: "tools/call",
    params: {
      name: "nyerast_citations",
      arguments: { action: "get_bibtex", doi: "10.1000/../secret" }
    }
  });
  const badDoiRes = await waitForResponse(33);
  assert.strictEqual(badDoiRes.result.isError, true, "get_bibtex must reject path-traversal DOI");

  send({ jsonrpc: "2.0", id: 0, method: "ping" });
  const zeroIdRes = await waitForResponse(0);
  assert.strictEqual(zeroIdRes.id, 0, "JSON-RPC numeric id 0 must receive a response");

  send({ jsonrpc: "2.0", id: 34, method: "tools/call", params: { name: "nyerast_presets", arguments: "not-an-object" } });
  const badArgsRes = await waitForResponse(34);
  assert.ok(badArgsRes.error && badArgsRes.error.code === -32602, "Non-object arguments must return -32602");

  assert.strictEqual(mcpMod.isPrivateOrReservedIp("127.0.0.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("169.254.169.254"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("10.0.0.1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("::1"), true);
  assert.strictEqual(mcpMod.isPrivateOrReservedIp("8.8.8.8"), false);

  const realParentDir = path.join(tempRoot, "real-parent-root");
  const realChildProj = path.join(realParentDir, "proj");
  const linkParentDir = path.join(tempRoot, "link-parent-root");
  fs.mkdirSync(realChildProj, { recursive: true });
  fs.writeFileSync(path.join(realChildProj, "Document.docx"), "stub", "utf8");
  try {
    fs.symlinkSync(realParentDir, linkParentDir, process.platform === "win32" ? "junction" : "dir");
    const aliasedProj = path.join(linkParentDir, "proj");
    const aliasedFile = path.join(aliasedProj, "Document.docx");
    const resolvedAliased = mcpMod.resolveWithinDirectory(aliasedProj, aliasedFile, "source_file");
    assert.strictEqual(resolvedAliased, path.join(fs.realpathSync(realChildProj), "Document.docx"));
    assert.throws(
      () => mcpMod.resolveWithinDirectory(aliasedProj, path.join(linkParentDir, "outside.docx"), "source_file"),
      /must stay inside/
    );
  } catch (err) {
    if (!err || !["EPERM", "EACCES", "ENOSYS"].includes(err.code)) throw err;
  }

  console.log("  ✔ [OK] MCP security hardening (import confinement, SSRF IP guard, DOI validation, JSON-RPC id:0/args) verified");

  runHostSyncUninstallTests();

  proc.kill();
  console.log("\nAll MCP integration tests PASSED successfully!");
}

function runHostSyncUninstallTests() {
  const syncHosts = require("../lib/sync-hosts");
  const uninstall = require("../lib/uninstall");
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-hosts-test-"));
  const fakeCwd = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-cwd-test-"));
  const fakeEnv = Object.assign({}, process.env, { APPDATA: path.join(fakeHome, "AppData", "Roaming") });
  try {
    syncHosts.run([], { homeDir: fakeHome, cwd: fakeCwd, env: fakeEnv, skipInternalSync: true });
    assert.strictEqual(fs.existsSync(path.join(fakeHome, ".claude.json")), false);
    assert.strictEqual(fs.existsSync(path.join(fakeHome, ".kiro")), false);
    assert.strictEqual(fs.existsSync(path.join(fakeHome, ".grok")), false);
    assert.strictEqual(fs.existsSync(path.join(fakeHome, ".config/opencode/opencode.jsonc")), false);

    const opencodeDir = path.join(fakeHome, ".config/opencode");
    fs.mkdirSync(opencodeDir, { recursive: true });
    const opencodePath = path.join(opencodeDir, "opencode.jsonc");
    fs.writeFileSync(
      opencodePath,
      "{\n  // user comment\n  \"mcpServers\": {\n    \"other\": { \"command\": \"other-mcp\", },\n  },\n}\n",
      "utf8"
    );
    const npxFakeRoot = path.join(fakeHome, ".npm", "_npx", "abc123", "node_modules", "nyerast");
    fs.mkdirSync(path.join(npxFakeRoot, ".agents/skills/nyerast"), { recursive: true });
    fs.writeFileSync(path.join(npxFakeRoot, ".agents/skills/nyerast/SKILL.md"), "# Skill\n", "utf8");

    syncHosts.run([], { homeDir: fakeHome, cwd: fakeCwd, env: fakeEnv, packageRoot: npxFakeRoot, skipInternalSync: true });
    const syncedOpenCode = uninstall.parseJsonc(fs.readFileSync(opencodePath, "utf8"));
    assert.deepStrictEqual(syncedOpenCode.mcpServers.nyerast, {
      command: "npx",
      args: ["-y", "nyerast", "mcp"]
    });
    assert.deepStrictEqual(syncedOpenCode.mcpServers.other, { command: "other-mcp" });
    assert.strictEqual(fs.existsSync(path.join(fakeHome, ".claude.json")), false);

    syncHosts.run(["--hosts", "kiro"], { homeDir: fakeHome, cwd: fakeCwd, env: fakeEnv, packageRoot: npxFakeRoot, skipInternalSync: true });
    assert.strictEqual(fs.existsSync(path.join(fakeHome, ".kiro/agents/nyerast.json")), true);

    uninstall.run([], { homeDir: fakeHome, env: fakeEnv });
    const rawCleanedOpenCode = fs.readFileSync(opencodePath, "utf8");
    assert.ok(rawCleanedOpenCode.includes("// user comment"), "Uninstall must preserve JSONC comments in opencode.jsonc");
    const cleanedOpenCode = uninstall.parseJsonc(rawCleanedOpenCode);
    assert.strictEqual(cleanedOpenCode.mcpServers.nyerast, undefined);
    assert.deepStrictEqual(cleanedOpenCode.mcpServers.other, { command: "other-mcp" });

    const parsedLiteralJsonc = uninstall.parseJsonc('{\n  // c\n  "a": "{x,}",\n  "b": "[1, ]",\n}');
    assert.deepStrictEqual(parsedLiteralJsonc, { a: "{x,}", b: "[1, ]" });

    const claudeOnlyHome = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-claude-only-"));
    const claudeOnlyEnv = Object.assign({}, process.env, { APPDATA: path.join(claudeOnlyHome, "AppData", "Roaming") });
    const claudeOnlyDesktopCfg = uninstall.getClaudeDesktopConfigPath(claudeOnlyHome, process.platform, claudeOnlyEnv);
    try {
      fs.mkdirSync(path.join(claudeOnlyHome, ".claude"), { recursive: true });
      syncHosts.run([], { homeDir: claudeOnlyHome, cwd: fakeCwd, env: claudeOnlyEnv, packageRoot: npxFakeRoot, skipInternalSync: true });
      assert.strictEqual(fs.existsSync(path.join(claudeOnlyHome, ".claude.json")), true);
      assert.strictEqual(fs.existsSync(claudeOnlyDesktopCfg), false);
    } finally {
      fs.rmSync(claudeOnlyHome, { recursive: true, force: true });
    }

    for (const testPlatform of [process.platform, "darwin", "win32", "linux"]) {
      const claudeDesktopOnlyHome = fs.mkdtempSync(path.join(os.tmpdir(), "nyerast-claude-desktop-"));
      const cdEnv = Object.assign({}, process.env, { APPDATA: path.join(claudeDesktopOnlyHome, "AppData", "Roaming") });
      const cdCfgPath = uninstall.getClaudeDesktopConfigPath(claudeDesktopOnlyHome, testPlatform, cdEnv);
      try {
        fs.mkdirSync(path.dirname(cdCfgPath), { recursive: true });
        syncHosts.run([], {
          homeDir: claudeDesktopOnlyHome,
          cwd: fakeCwd,
          platform: testPlatform,
          env: cdEnv,
          packageRoot: npxFakeRoot,
          skipInternalSync: true
        });
        assert.strictEqual(fs.existsSync(cdCfgPath), true, "Claude Desktop config must be written for platform " + testPlatform);
        assert.strictEqual(fs.existsSync(path.join(claudeDesktopOnlyHome, ".claude")), false);
        assert.strictEqual(fs.existsSync(path.join(claudeDesktopOnlyHome, ".claude.json")), false);
      } finally {
        fs.rmSync(claudeDesktopOnlyHome, { recursive: true, force: true });
      }
    }

    const setup = require("../lib/setup");
    const dockerArgs = setup.buildDockerArgs("/tmp/doc");
    assert.deepStrictEqual(dockerArgs, [
      "run",
      "--rm",
      "-v",
      "/tmp/doc:/workspace",
      "ghcr.io/muadzhdz/nyerast",
      "sh",
      "-c",
      "typst --version && pandoc --version && python3 --version && node --version"
    ]);
    assert.strictEqual(dockerArgs.includes("./laporan"), false);
    console.log("  ✔ [OK] sync-hosts host detection, _npx fallback, uninstall OpenCode MCP cleanup, and setup --docker args");
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(fakeCwd, { recursive: true, force: true });
  }
}

runMcpTest().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
