#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const PKG_VERSION = require("../package.json").version;
const { getPythonCommand, runBuildCli } = require("../lib/build");
const { runPreset } = require("../lib/preset");
const { runClean } = require("../lib/clean");
const { runView } = require("../lib/view");
const { runWatch } = require("../lib/watch");

const args = process.argv.slice(2);
const command = args[0] || "help";

function exitWithProcess(proc, operation) {
  if (proc.error) {
    console.error(operation + " could not start: " + proc.error.message);
    process.exit(1);
  }
  process.exit(Number.isInteger(proc.status) ? proc.status : 1);
}

function showHelp() {
  console.log(`
  ======================================================================
                    NYERAST CLI (Multi-Host AI Engine)
         Academic Document & Thesis Generator (Typst + OpenXML DOCX)
  ======================================================================
  Version: ${PKG_VERSION}

  USAGE:
    nyerast <command> [options]
    npx nyerast <command> [options]

  BUILD & PREVIEW:
    build [dir]         Compile document to both PDF (Typst) and Word (DOCX)
    pdf [dir]           Compile PDF via Typst engine
    docx [dir]          Compile Microsoft Word (.docx) with dual page numbering
    view [dir]          Open Document.pdf (or configured output_name) in the PDF viewer
    watch [dir]         Watch project files and rebuild PDF on changes
    clean [dir]         Remove generated build artifacts and temp directories

  DIAGNOSTICS & ACADEMIC QUALITY:
    doctor | check      Audit dependencies, syntax, local images, and citations
    audit | forensics   Analyze writing-pattern heuristics (not an AI detector)
    citations verify    Verify DOI reachability and metadata via Crossref API
    stats               Compute word count, chapters, equations, and page estimate
    test                Run the automated test suite

  PROJECT & PRESETS:
    init [dir]          Initialize a new academic document workspace
    import <file>       Convert external files (DOCX, PDF, PPTX, XLSX) to Markdown
    preset list         List all available academic and journal presets
    preset show <id>    Display preset margin, font, and layout configuration
    preset apply <id>   Apply a preset to local metadata.yml
    preset diff <a [b]> Compare two presets or active preset against target
    preset validate     Validate preset YAML schema definitions
    preset scan <pdf>   Extract formatting hints from a guideline PDF
    bundle              Package PDF, DOCX, and Markdown sources into a zip archive

  AI AGENT & ENVIRONMENT:
    mcp | server        Start the native Model Context Protocol (MCP) stdio server
    sync-hosts          Sync MCP server & skills to Antigravity, Claude, Codex, OpenCode, Kiro, Grok
    setup               Install system dependencies (Typst, Pandoc, ImageMagick; --docker, --nix)
    uninstall           Remove Nyerast (and legacy laporan) AI host integrations

  COMMON OPTIONS:
    --preset <id>           Select a preset during init (e.g. standard, thesis, ui-skripsi)
    --title <text>          Set manuscript title during init
    --author <name>         Set primary author name during init (--author-id for student/staff ID)
    --institution <name>    Set institution during init (--faculty, --department, --year)
    --lang <en|id>          Set document output language during init (overrides preset default)
    --doc-type <type>       Set document mode during init (thesis or journal)
    --list-of-figures       Enable List of Figures during init (alias: --daftar-gambar)
    --list-of-tables        Enable List of Tables during init (alias: --daftar-tabel)
    --eject-template        Copy template.typ, docx.lua, reference.docx, and CSL styles locally
    --force | -f            Update existing ejected template files with --eject-template
    --overwrite-author-files  Explicitly overwrite existing author files during init
    --hosts <list>          Comma-separated hosts for sync-hosts (antigravity,claude,codex,opencode,kiro,grok)
    --strict                Fail audit when heuristic writing-pattern score exceeds 15
    --json                  Emit machine-readable JSON output
    --all                   Include all Markdown files or all supported AI hosts
    --bib <file>            Use a custom BibTeX file for citation verification
    --offline               Verify citations from local DOI cache only (--cache <file>)
    -o <file>, --append     Target file and append mode for import
    --docker                Build/setup inside the published Docker image (ghcr.io/muadzhdz/nyerast)
    --nix                   Write a flake.nix into this project (setup --nix)

  EXAMPLES:
    nyerast init my-thesis --preset standard
    nyerast preset list
    nyerast preset apply itb-ta
    nyerast doctor
    nyerast build
  `);
}

function runPythonScript(scriptName, scriptArgs, label) {
  const scriptPath = path.join(__dirname, "../scripts", scriptName);
  const pyCmd = getPythonCommand();
  const proc = spawnSync(pyCmd, [scriptPath, ...scriptArgs], {
    stdio: "inherit",
    env: Object.assign({}, process.env, { PYTHONUTF8: "1" })
  });
  exitWithProcess(proc, label);
}

switch (command) {
  case "mcp":
  case "server":
    require("../lib/mcp").start();
    break;
  case "uninstall":
  case "clean-skills": {
    const res = require("../lib/uninstall").run(args.slice(1));
    if (res && Number.isInteger(res.exitCode)) process.exit(res.exitCode);
    break;
  }
  case "sync-hosts":
  case "sync-skills": {
    const res = require("../lib/sync-hosts").run(args.slice(1));
    if (res && Number.isInteger(res.exitCode)) process.exit(res.exitCode);
    break;
  }
  case "setup":
  case "install-deps": {
    const res = require("../lib/setup").run(args.slice(1));
    if (res && Number.isInteger(res.exitCode)) process.exit(res.exitCode);
    break;
  }
  case "init":
    process.exit(require("../lib/init").run(args.slice(1)));
    break;
  case "import":
  case "ingest":
    runPythonScript("ingest.py", args.slice(1), "Import");
    break;
  case "stats":
    runPythonScript("report-stats.py", args.slice(1), "Stats");
    break;
  case "audit":
  case "forensics":
    runPythonScript("audit-forensics.py", args.slice(1), "Audit");
    break;
  case "citations":
    if (args[1] === "verify") {
      runPythonScript("verify-citations.py", args.slice(2), "Citation verification");
    } else if (!args[1] || args[1] === "help" || args[1] === "--help" || args[1] === "-h") {
      console.log("Usage: nyerast citations verify [--bib path/to/references.bib] [--offline] [--cache path] [--json]");
      process.exit(0);
    } else {
      console.error("Unknown citations subcommand: " + args[1]);
      console.error("Usage: nyerast citations verify [--bib path/to/references.bib] [--offline] [--cache path] [--json]");
      process.exit(1);
    }
    break;
  case "doctor":
  case "check":
    runPythonScript("report-doctor.py", args.slice(1), "Doctor");
    break;
  case "bundle":
    runPythonScript("bundle.py", args.slice(1), "Bundle");
    break;
  case "preset": {
    const res = runPreset(args.slice(1));
    process.exit(res.exitCode);
    break;
  }
  case "build":
  case "pdf":
  case "docx": {
    const subArgs = args.slice(1);
    if (subArgs.includes("-h") || subArgs.includes("--help")) {
      console.log("Usage: nyerast " + command + " [dir] [--docker]");
      process.exit(0);
    }
    const unknownFlag = subArgs.find((a) => a.startsWith("-") && a !== "--docker");
    if (unknownFlag) {
      console.error("Unknown option for " + command + ": " + unknownFlag);
      process.exit(1);
    }
    process.exit(runBuildCli(command === "build" ? "all" : command, subArgs));
    break;
  }
  case "view": {
    const subArgs = args.slice(1);
    if (subArgs.includes("-h") || subArgs.includes("--help")) {
      console.log("Usage: nyerast view [dir]");
      process.exit(0);
    }
    const unknownFlag = subArgs.find((a) => a.startsWith("-"));
    if (unknownFlag) {
      console.error("Unknown option for view: " + unknownFlag);
      process.exit(1);
    }
    const targetArg = subArgs.find((a) => !a.startsWith("-")) || null;
    const res = runView({ targetArg });
    process.exit(res.exitCode);
    break;
  }
  case "watch": {
    const subArgs = args.slice(1);
    if (subArgs.includes("-h") || subArgs.includes("--help")) {
      console.log("Usage: nyerast watch [dir]");
      process.exit(0);
    }
    const unknownFlag = subArgs.find((a) => a.startsWith("-"));
    if (unknownFlag) {
      console.error("Unknown option for watch: " + unknownFlag);
      process.exit(1);
    }
    try {
      runWatch(subArgs);
    } catch (err) {
      console.error("Error: " + err.message);
      process.exit(1);
    }
    break;
  }
  case "clean": {
    const subArgs = args.slice(1);
    if (subArgs.includes("-h") || subArgs.includes("--help")) {
      console.log("Usage: nyerast clean [dir]");
      process.exit(0);
    }
    const unknownFlag = subArgs.find((a) => a.startsWith("-"));
    if (unknownFlag) {
      console.error("Unknown option for clean: " + unknownFlag);
      process.exit(1);
    }
    const targetArg = subArgs.find((a) => !a.startsWith("-")) || null;
    const res = runClean({ targetArg });
    process.exit(res.exitCode);
    break;
  }
  case "test": {
    const engineTestPath = path.join(__dirname, "../tests/test_engine.js");
    const mcpTestPath = path.join(__dirname, "../tests/test_mcp.js");
    if (!fs.existsSync(engineTestPath) || !fs.existsSync(mcpTestPath)) {
      console.log("Full developer test suite is only included in source checkouts.");
      console.log("Running packaged smoke checks (preset validate + doctor)...");
      const presetRes = runPreset(["validate"]);
      if (presetRes.exitCode !== 0) process.exit(presetRes.exitCode);
      const bundledTpl = path.join(__dirname, "../templates/default");
      runPythonScript("report-doctor.py", fs.existsSync(bundledTpl) ? [bundledTpl] : [], "Doctor");
      break;
    }
    const engineProc = spawnSync(process.execPath, [engineTestPath], { stdio: "inherit" });
    if (engineProc.error || engineProc.status !== 0) exitWithProcess(engineProc, "Engine tests");
    const mcpProc = spawnSync(process.execPath, [mcpTestPath], { stdio: "inherit" });
    exitWithProcess(mcpProc, "MCP tests");
    break;
  }
  case "--version":
  case "-v":
  case "version":
    console.log(PKG_VERSION);
    break;
  case "help":
  case "--help":
  case "-h":
    showHelp();
    break;
  default:
    console.error("Unknown command: " + command);
    showHelp();
    process.exit(1);
    break;
}
