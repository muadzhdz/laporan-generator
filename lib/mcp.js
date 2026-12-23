"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const https = require("https");
const { spawn } = require("child_process");
const { initProject } = require("./init");
const { buildPdfAsync, buildDocxAsync, resolveOutputName, appendLimited } = require("./build");

const VERSION = require("../package.json").version;
const PACKAGE_ROOT = path.join(__dirname, "..");
const USER_AGENT = "Nyerast/" + VERSION + " (https://github.com/muadzhdz/nyerast; mailto:contact@muadz.dev)";

const PROCESS_TIMEOUT_MS = 120 * 1000;
const BUILD_TIMEOUT_MS = 10 * 60 * 1000;
const HTTP_TIMEOUT_MS = 15 * 1000;
const HTTP_BODY_LIMIT = 2 * 1024 * 1024;
const BIB_META_TYPES = new Set(["comment", "preamble", "string"]);

function extractBibKeys(text) {
  return Array.from(String(text || "").matchAll(/@([a-zA-Z]+)\s*\{\s*([a-zA-Z0-9_:-]+)/g))
    .filter((m) => !BIB_META_TYPES.has(m[1].toLowerCase()))
    .map((m) => m[2]);
}

function getPresetNames() {
  return fs.readdirSync(path.join(PACKAGE_ROOT, "presets"))
    .filter((file) => file.endsWith(".yml"))
    .map((file) => file.slice(0, -4))
    .sort();
}

const PRESET_NAMES = getPresetNames();

function normalizePresetName(value) {
  const name = String(value || "").replace(/\.ya?ml$/i, "");
  if (!PRESET_NAMES.includes(name)) {
    throw new Error("Unknown preset. Choose one of: " + PRESET_NAMES.join(", "));
  }
  return name;
}

function resolveWithinDirectory(directory, value, label) {
  const root = fs.realpathSync(path.resolve(directory));
  const resolved = path.resolve(root, value);
  const relative = path.relative(root, resolved);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    throw new Error(label + " must stay inside the document directory");
  }
  let current = root;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) {
        throw new Error(label + " must not pass through symbolic links");
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return resolved;
}

function runProcess(command, args, options = {}) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let killTimer;
    const timeoutMs = options.timeoutMs || PROCESS_TIMEOUT_MS;
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env || process.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolve({ stdout, stderr, ...result });
    };

    child.stdout.on("data", (chunk) => { stdout = appendLimited(stdout, chunk); });
    child.stderr.on("data", (chunk) => { stderr = appendLimited(stderr, chunk); });
    child.once("error", (error) => finish({ status: null, error }));
    child.once("close", (code, signal) => finish({
      status: timedOut ? 124 : (code === null ? 1 : code),
      signal,
      timedOut
    }));

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
      killTimer = setTimeout(() => child.kill("SIGKILL"), 2000);
      if (killTimer.unref) killTimer.unref();
    }, timeoutMs);
    if (timer.unref) timer.unref();
  });
}

async function runPython(args, options = {}) {
  const first = process.platform === "win32" ? "python" : "python3";
  const alternate = first === "python" ? "python3" : "python";
  const result = await runProcess(first, args, options);
  if (result.error && result.error.code === "ENOENT") {
    return runProcess(alternate, args, options);
  }
  return result;
}

function requireSuccess(result, operation) {
  if (result.error) {
    throw new Error(operation + " could not start: " + result.error.message);
  }
  if (result.timedOut) {
    throw new Error(operation + " timed out");
  }
  if (result.status !== 0) {
    const details = (result.stderr || result.stdout || "").trim();
    throw new Error(operation + " failed (exit " + result.status + ")" + (details ? ": " + details.slice(-4000) : ""));
  }
  return result;
}

function parseDiagnosticResult(result, operation) {
  if (result.error || result.timedOut) {
    requireSuccess(result, operation);
  }
  const output = (result.stdout || "").trim();
  if ((result.status === 0 || result.status === 1) && output) {
    try {
      const parsed = JSON.parse(output);
      if (parsed && typeof parsed === "object") {
        const isOnlyError = result.status === 1 && Object.keys(parsed).length === 1 && typeof parsed.error === "string";
        if (!isOnlyError) {
          return JSON.stringify(parsed, null, 2);
        }
      }
    } catch (parseErr) {
      if (parseErr && parseErr.name !== "SyntaxError") {
        throw parseErr;
      }
    }
  }
  const ok = requireSuccess(result, operation);
  return (ok.stdout || ok.stderr || "{}").trim();
}

function httpsGet(url, options = {}, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    if (maxRedirects < 0) return reject(new Error("Too many HTTP redirects"));
    let u;
    try {
      u = new URL(url);
    } catch (error) {
      reject(error);
      return;
    }
    if (u.protocol !== "https:") {
      reject(new Error("Only HTTPS requests are allowed"));
      return;
    }
    const reqOpts = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      headers: Object.assign({
        "User-Agent": USER_AGENT
      }, options.headers || {})
    };

    const req = https.get(reqOpts, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        let redirectUrl;
        try {
          redirectUrl = new URL(res.headers.location, u).toString();
        } catch (error) {
          reject(error);
          return;
        }
        return resolve(httpsGet(redirectUrl, options, maxRedirects - 1));
      }
      let body = "";
      let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > HTTP_BODY_LIMIT) {
          req.destroy(new Error("HTTP response exceeds 2 MB limit"));
          return;
        }
        body += chunk;
      });
      res.on("end", () => {
        resolve({ statusCode: res.statusCode, headers: res.headers, body });
      });
    });
    const timeout = setTimeout(() => req.destroy(new Error("HTTPS request timed out after 15 seconds")), HTTP_TIMEOUT_MS);
    if (timeout.unref) timeout.unref();
    req.once("close", () => clearTimeout(timeout));
    req.setTimeout(HTTP_TIMEOUT_MS, () => req.destroy(new Error("HTTPS request timed out after 15 seconds")));
    req.on("error", reject);
  });
}

const TOOLS = [
  {
    name: "nyerast_init",
    description: "Initialize a new academic report, thesis, internship report, or scientific paper workspace with layout presets.",
    inputSchema: {
      type: "object",
      properties: {
        target_dir: {
          type: "string",
          description: "Target directory where the project will be initialized. Defaults to current directory."
        },
        preset: {
          type: "string",
          enum: PRESET_NAMES,
          description: "Preset defining margins, fonts, line spacing, and heading rules."
        },
        title: {
          type: "string",
          description: "Document title."
        },
        author_name: {
          type: "string",
          description: "Full name of the author."
        },
        author_id: {
          type: "string",
          description: "Student or author identifier."
        },
        institution: {
          type: "string",
          description: "University or institution name."
        },
        faculty: {
          type: "string",
          description: "Faculty or school name."
        },
        department: {
          type: "string",
          description: "Study program or department."
        },
        year: {
          type: "string",
          description: "Academic year (e.g. 2026)."
        },
        lang: {
          type: "string",
          enum: ["en", "id"],
          description: "Document output language (en or id)."
        },
        doc_type: {
          type: "string",
          enum: ["thesis", "journal"],
          description: "Document mode (thesis or journal)."
        },
        list_of_figures: {
          type: "boolean",
          description: "Whether to include a List of Figures. Default is false."
        },
        list_of_tables: {
          type: "boolean",
          description: "Whether to include a List of Tables. Default is false."
        },
        daftar_gambar: {
          type: "boolean",
          description: "Legacy alias for list_of_figures. Default is false."
        },
        daftar_tabel: {
          type: "boolean",
          description: "Legacy alias for list_of_tables. Default is false."
        },
        force: {
          type: "boolean",
          description: "When combined with eject_template, overwrites existing ejected template files without modifying author files."
        },
        overwrite_author_files: {
          type: "boolean",
          description: "Explicitly overwrite existing author files (metadata.yml, cover.md, chapters/, references.bib)."
        },
        eject_template: {
          type: "boolean",
          description: "When true, copies template.typ, docx.lua, reference.docx, and CSL styles into the workspace for local customization."
        }
      }
    }
  },
  {
    name: "nyerast_doctor",
    description: "Audit document health and integrity: verify system dependencies (Pandoc, Typst, Python), missing citation keys in references.bib, broken local figure paths, manual heading violations, and math notation.",
    inputSchema: {
      type: "object",
      properties: {
        target_dir: {
          type: "string",
          description: "Target directory containing the document. Defaults to current directory."
        }
      }
    }
  },
  {
    name: "nyerast_stats",
    description: "Compute comprehensive document metrics: word count, character count, estimated page count, reading duration, chapter breakdown, headings, equations, and citation counts.",
    inputSchema: {
      type: "object",
      properties: {
        target_dir: {
          type: "string",
          description: "Target directory containing the document. Defaults to current directory."
        }
      }
    }
  },
  {
    name: "nyerast_presets",
    description: "List all supported academic presets or get detailed layout specifications (margins, fonts, line spacing, heading formats) for a specific preset.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "get"],
          default: "list",
          description: "Action to perform: list all presets, or get details of a specific preset."
        },
        preset_name: {
          type: "string",
          description: "Preset ID when action is get."
        }
      }
    }
  },
  {
    name: "nyerast_citations",
    description: "Search Crossref metadata or inspect citations in references.bib. Retrieve BibTeX metadata for a DOI and append it to references.bib; verify source details and relevance independently.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["search_doi", "get_bibtex", "add_citation", "validate"],
          description: "Action: search_doi, get_bibtex, add_citation, or validate."
        },
        query: {
          type: "string",
          description: "Search query (title, author, keyword) for searching Crossref."
        },
        doi: {
          type: "string",
          description: "DOI string (e.g. 10.1145/3377811.3380327 or https://doi.org/...) to fetch BibTeX."
        },
        bibtex: {
          type: "string",
          description: "Raw BibTeX entry to append when action is add_citation."
        },
        target_dir: {
          type: "string",
          description: "Target directory of the project. Defaults to current directory."
        }
      },
      required: ["action"]
    }
  },
  {
    name: "nyerast_build",
    description: "Compile the academic document into publication-grade PDF (via Typst) and Microsoft Word DOCX with dual Roman/Arabic page numbering.",
    inputSchema: {
      type: "object",
      properties: {
        target_dir: {
          type: "string",
          description: "Document directory. Defaults to current directory."
        },
        format: {
          type: "string",
          enum: ["all", "pdf", "docx"],
          default: "all",
          description: "Target format to build: all (both PDF and DOCX), pdf, or docx."
        }
      }
    }
  },
  {
    name: "nyerast_import",
    description: "Convert an external document (.docx, .pdf, .pptx, .xlsx, .txt) into clean Markdown for use in chapters/ using MarkItDown.",
    inputSchema: {
      type: "object",
      properties: {
        source_file: {
          type: "string",
          description: "Path to the input document (.docx, .pdf, .pptx, .xlsx, .txt)."
        },
        target_file: {
          type: "string",
          description: "Optional destination Markdown path inside target_dir. If omitted, returns converted content in response."
        },
        target_dir: {
          type: "string",
          description: "Document directory. Relative source and destination paths use this directory; defaults to the current directory."
        }
      },
      required: ["source_file"]
    }
  },
  {
    name: "nyerast_audit",
    description: "Analyze writing-pattern heuristics such as sentence-length variation, lexical diversity, repeated phrases, and formulaic starters. Results are not an AI-authorship detector or proof of authorship.",
    inputSchema: {
      type: "object",
      properties: {
        target_dir: {
          type: "string",
          description: "Target directory or Markdown file to audit. Defaults to current directory."
        },
        strict: {
          type: "boolean",
          description: "When true, returns failure status if the heuristic pattern score exceeds 15."
        }
      }
    }
  },
  {
    name: "nyerast_verify_citations",
    description: "Check DOI reachability and metadata against Crossref. A resolvable DOI does not by itself confirm that a citation is accurate or relevant.",
    inputSchema: {
      type: "object",
      properties: {
        target_dir: {
          type: "string",
          description: "Target directory of the project. Defaults to current directory."
        },
        bib_file: {
          type: "string",
          description: "Path to references.bib inside target_dir. Defaults to auto-detecting references.bib."
        },
        offline: {
          type: "boolean",
          description: "When true, checks local cache without outbound network requests."
        }
      }
    }
  }
];

const RESOURCES = [
  {
    uri: "nyerast://presets/all",
    name: "Academic Presets Directory",
    description: "Complete list of academic format presets supported by Nyerast.",
    mimeType: "application/json"
  },
  {
    uri: "nyerast://docs/preset-guide",
    name: "Preset Usage Guide",
    description: "How to use global and regional presets and verify institutional formatting requirements.",
    mimeType: "text/markdown"
  },
  {
    uri: "nyerast://docs/preset-sources",
    name: "Preset Sources and Scope",
    description: "Source links, institutional scope, and verification status for each preset.",
    mimeType: "text/markdown"
  },
  {
    uri: "nyerast://docs/metadata-schema",
    name: "Metadata Configuration Schema",
    description: "Full YAML metadata.yml configuration schema documentation.",
    mimeType: "text/markdown"
  }
];

const PROMPTS = [
  {
    name: "academic_interview",
    description: "Interactive questionnaire for discovering a user's academic document requirements.",
    arguments: [
      {
        name: "document_type",
        description: "Type of document (thesis, report, journal, paper)",
        required: false
      }
    ]
  },
  {
    name: "academic_style_audit",
    description: "Audit checklist for academic writing style, citations, and formatting standards.",
    arguments: []
  }
];

async function handleToolCall(name, args = {}) {
  const targetDir = args.target_dir ? path.resolve(args.target_dir) : process.cwd();

  switch (name) {
    case "nyerast_init": {
      if (args.preset) normalizePresetName(args.preset);
      const res = initProject({
        targetDir,
        preset: args.preset,
        title: args.title,
        authorName: args.author_name,
        authorId: args.author_id,
        institution: args.institution,
        faculty: args.faculty,
        department: args.department,
        year: args.year,
        lang: args.lang,
        doc_type: args.doc_type,
        list_of_figures: args.list_of_figures,
        list_of_tables: args.list_of_tables,
        daftar_gambar: args.daftar_gambar,
        daftar_tabel: args.daftar_tabel,
        force: args.force,
        overwriteAuthorFiles: args.overwrite_author_files,
        ejectTemplate: args.eject_template,
        silent: true
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(res, null, 2)
          }
        ]
      };
    }

    case "nyerast_doctor": {
      const script = path.join(PACKAGE_ROOT, "scripts/report-doctor.py");
      const proc = await runPython([script, targetDir, "--json"], { cwd: targetDir, timeoutMs: PROCESS_TIMEOUT_MS });
      const text = parseDiagnosticResult(proc, "Doctor");
      return {
        content: [{ type: "text", text }]
      };
    }

    case "nyerast_stats": {
      const script = path.join(PACKAGE_ROOT, "scripts/report-stats.py");
      const proc = requireSuccess(await runPython([script, targetDir, "--json"], { cwd: targetDir, timeoutMs: PROCESS_TIMEOUT_MS }), "Stats");
      const output = proc.stdout.trim();
      try {
        const parsed = JSON.parse(output);
        return {
          content: [{ type: "text", text: JSON.stringify(parsed, null, 2) }]
        };
      } catch (_) {
        return {
          content: [{ type: "text", text: output || proc.stderr || "Stats check executed" }]
        };
      }
    }

    case "nyerast_presets": {
      const presetsDir = path.join(PACKAGE_ROOT, "presets");
      const action = args.action || "list";

      if (action === "get") {
        if (!args.preset_name) {
          throw new Error("Missing preset_name argument for action get");
        }
        const presetName = normalizePresetName(args.preset_name);
        const filePath = path.join(presetsDir, presetName + ".yml");
        if (!fs.existsSync(filePath)) {
          throw new Error("Preset '" + presetName + "' not found in " + presetsDir);
        }
        const content = fs.readFileSync(filePath, "utf8");
        return {
          content: [{ type: "text", text: content }]
        };
      }
      if (action !== "list") throw new Error("Unknown preset action: " + action);

      const presets = PRESET_NAMES.map((presetId) => {
        const f = presetId + ".yml";
        const full = path.join(presetsDir, f);
        const raw = fs.readFileSync(full, "utf8");
        const descMatch = raw.match(/^description:\s*["']?(.*?)["']?$/m);
        return {
          preset: presetId,
          filename: f,
          description: descMatch ? descMatch[1] : presetId
        };
      });

      return {
        content: [{ type: "text", text: JSON.stringify({ presets }, null, 2) }]
      };
    }

    case "nyerast_citations": {
      const action = args.action;

      if (action === "search_doi") {
        if (!args.query) throw new Error("Missing query for action search_doi");
        const queryUrl = "https://api.crossref.org/works?query=" + encodeURIComponent(args.query) + "&rows=5";
        const resp = await httpsGet(queryUrl);
        if (resp.statusCode !== 200) {
          throw new Error("Crossref API returned status " + resp.statusCode);
        }
        const data = JSON.parse(resp.body);
        const items = (data.message && data.message.items ? data.message.items : []).map((it) => {
          const authors = (it.author || []).map((a) => (a.given ? a.given + " " : "") + (a.family || "")).join(", ");
          const year = it.issued && it.issued["date-parts"] && it.issued["date-parts"][0] ? it.issued["date-parts"][0][0] : null;
          return {
            doi: it.DOI,
            title: it.title ? it.title[0] : "Untitled",
            authors: authors || "Unknown",
            year: year,
            container: it["container-title"] ? it["container-title"][0] : null,
            type: it.type
          };
        });
        return {
          content: [{ type: "text", text: JSON.stringify({ query: args.query, count: items.length, items }, null, 2) }]
        };
      }

      if (action === "get_bibtex") {
        let cleanDoi = (args.doi || "").trim();
        cleanDoi = cleanDoi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
        if (!cleanDoi) throw new Error("Missing doi parameter for action get_bibtex");
        const doiUrl = "https://doi.org/" + encodeURIComponent(cleanDoi);
        const resp = await httpsGet(doiUrl, {
          headers: {
            "Accept": "application/x-bibtex"
          }
        });
        if (resp.statusCode !== 200) {
          throw new Error("Failed to fetch BibTeX for DOI " + cleanDoi + ": HTTP " + resp.statusCode);
        }
        return {
          content: [{ type: "text", text: resp.body.trim() }]
        };
      }

      if (action === "add_citation") {
        let bibtex = (args.bibtex || "").trim();
        if (!bibtex && args.doi) {
          const cleanDoi = args.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
          const resp = await httpsGet("https://doi.org/" + encodeURIComponent(cleanDoi), {
            headers: { "Accept": "application/x-bibtex" }
          });
          if (resp.statusCode === 200) {
            bibtex = resp.body.trim();
          }
        }
        if (!bibtex) throw new Error("Missing bibtex entry or valid doi to add");
        const bibFile = resolveWithinDirectory(targetDir, "references.bib", "references.bib");
        const incomingKeys = extractBibKeys(bibtex);
        const citeKey = incomingKeys.length > 0 ? incomingKeys[0] : null;

        if (citeKey && fs.existsSync(bibFile)) {
          const existingContent = fs.readFileSync(bibFile, "utf8");
          const existingKeys = new Set(extractBibKeys(existingContent).map((k) => k.toLowerCase()));
          if (existingKeys.has(citeKey.toLowerCase())) {
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    status: "DUPLICATE",
                    message: "Citation key already exists in references.bib",
                    citeKey: citeKey,
                    markdownCitation: "[@" + citeKey + "]"
                  }, null, 2)
                }
              ]
            };
          }
        }

        if (!fs.existsSync(bibFile)) {
          fs.writeFileSync(bibFile, bibtex + "\n", "utf8");
        } else {
          fs.appendFileSync(bibFile, "\n\n" + bibtex + "\n", "utf8");
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: "SUCCESS",
                message: "Citation appended to references.bib",
                citeKey: citeKey,
                markdownCitation: citeKey ? "[@" + citeKey + "]" : null
              }, null, 2)
            }
          ]
        };
      }

      if (action === "validate") {
        let bibFile = path.join(targetDir, "references.bib");
        if (!fs.existsSync(bibFile) && fs.existsSync(path.join(targetDir, "templates/default/references.bib"))) {
          bibFile = path.join(targetDir, "templates/default/references.bib");
        }
        if (!fs.existsSync(bibFile)) {
          return {
            content: [{ type: "text", text: JSON.stringify({ valid: false, error: "references.bib not found in " + targetDir }) }]
          };
        }
        const bibContent = fs.readFileSync(bibFile, "utf8");
        const keys = extractBibKeys(bibContent);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                valid: true,
                totalEntries: keys.length,
                keys: keys
              }, null, 2)
            }
          ]
        };
      }

      throw new Error("Unknown citation action: " + action);
    }

    case "nyerast_build": {
      const format = args.format || "all";
      if (!["all", "pdf", "docx"].includes(format)) {
        throw new Error("Unknown build format: " + format);
      }
      const outputName = resolveOutputName(targetDir);
      const pdfPath = resolveWithinDirectory(targetDir, outputName + ".pdf", "output_name");
      const docxPath = resolveWithinDirectory(targetDir, outputName + ".docx", "output_name");
      const results = [];
      const buildOpts = { cwd: targetDir, timeoutMs: BUILD_TIMEOUT_MS, silent: true };

      const requestedFormats = format === "all" ? ["pdf", "docx"] : [format];
      const pdfRequested = requestedFormats.includes("pdf");
      const docxRequested = requestedFormats.includes("docx");

      let pdfFailed = false;
      let docxFailed = false;

      if (pdfRequested) {
        try {
          results.push(await buildPdfAsync(targetDir, buildOpts));
        } catch (err) {
          pdfFailed = true;
          results.push({ stdout: "", stderr: err.message });
        }
      }
      if (docxRequested) {
        try {
          results.push(await buildDocxAsync(targetDir, buildOpts));
        } catch (err) {
          docxFailed = true;
          results.push({ stdout: "", stderr: err.message });
        }
      }

      const stdout = results.map((r) => r.stdout).filter(Boolean).join("\n");
      const stderr = results.map((r) => r.stderr).filter(Boolean).join("\n");
      const pdfGenerated = pdfRequested && !pdfFailed && fs.existsSync(pdfPath);
      const docxGenerated = docxRequested && !docxFailed && fs.existsSync(docxPath);
      const formatStatus = {
        pdf: pdfRequested ? (pdfGenerated ? "built" : "failed") : "not_requested",
        docx: docxRequested ? (docxGenerated ? "built" : "failed") : "not_requested"
      };
      const outcome = computeBuildOutcome(requestedFormats, formatStatus);

      const res = {
        status: outcome.status,
        exitCode: outcome.exitCode,
        outputName,
        requestedFormats,
        formatStatus,
        pdfPath,
        docxPath,
        pdfGenerated,
        pdfSize: pdfGenerated ? fs.statSync(pdfPath).size : null,
        docxGenerated,
        docxSize: docxGenerated ? fs.statSync(docxPath).size : null,
        outputLogs: stdout ? stdout.slice(-1000) : "",
        errorLogs: stderr ? stderr.slice(-1000) : ""
      };

      const toolResponse = {
        content: [{ type: "text", text: JSON.stringify(res, null, 2) }]
      };
      if (outcome.exitCode !== 0) {
        toolResponse.isError = true;
      }
      return toolResponse;
    }

    case "nyerast_import": {
      const src = args.source_file;
      if (!src) throw new Error("source_file argument is required");
      const ingestScript = path.join(PACKAGE_ROOT, "scripts", "ingest.py");
      const cmdArgs = [ingestScript, src];
      if (args.target_file) {
        cmdArgs.push("-o", resolveWithinDirectory(targetDir, args.target_file, "target_file"));
      }
      const proc = requireSuccess(await runPython(cmdArgs, { cwd: targetDir, timeoutMs: PROCESS_TIMEOUT_MS }), "Document import");
      return {
        content: [
          {
            type: "text",
            text: args.target_file
              ? "Successfully converted '" + src + "' into '" + args.target_file + "'"
              : proc.stdout
          }
        ]
      };
    }

    case "nyerast_audit": {
      const script = path.join(PACKAGE_ROOT, "scripts", "audit-forensics.py");
      const cmdArgs = [script, targetDir, "--json"];
      if (args.strict) cmdArgs.push("--strict");
      const auditCwd = fs.existsSync(targetDir) && fs.statSync(targetDir).isDirectory()
        ? targetDir
        : path.dirname(targetDir);
      const proc = await runPython(cmdArgs, { cwd: auditCwd, timeoutMs: PROCESS_TIMEOUT_MS });
      const outputText = parseDiagnosticResult(proc, "Writing-pattern audit");
      return {
        content: [{ type: "text", text: outputText }]
      };
    }

    case "nyerast_verify_citations": {
      const script = path.join(PACKAGE_ROOT, "scripts", "verify-citations.py");
      const cmdArgs = [script, "--json"];
      if (args.bib_file) {
        const bibPath = resolveWithinDirectory(targetDir, args.bib_file, "bib_file");
        cmdArgs.push("--bib", bibPath);
      }
      if (args.offline) cmdArgs.push("--offline");
      const proc = await runPython(cmdArgs, { cwd: targetDir, timeoutMs: PROCESS_TIMEOUT_MS });
      const outputText = parseDiagnosticResult(proc, "Citation verification");
      return {
        content: [{ type: "text", text: outputText }]
      };
    }

    default:
      throw new Error("Unknown tool: " + name);
  }
}

function start() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
  });

  function sendResponse(id, result) {
    const payload = {
      jsonrpc: "2.0",
      id: id,
      result: result
    };
    process.stdout.write(JSON.stringify(payload) + "\n");
  }

  function sendError(id, code, message, data) {
    const payload = {
      jsonrpc: "2.0",
      id: id,
      error: {
        code: code,
        message: message,
        data: data
      }
    };
    process.stdout.write(JSON.stringify(payload) + "\n");
  }

  rl.on("line", async (line) => {
    line = line.trim();
    if (!line) return;

    let req;
    try {
      req = JSON.parse(line);
    } catch (e) {
      sendError(null, -32700, "Parse error: " + e.message);
      return;
    }

    const { id, method, params } = req;

    if (!id && method && method.startsWith("notifications/")) {
      return;
    }

    try {
      switch (method) {
        case "initialize": {
          const supportedVersions = ["2024-11-05", "2025-03-26", "2025-06-18"];
          const clientVer = params && typeof params.protocolVersion === "string" ? params.protocolVersion : "";
          const negotiatedVersion = supportedVersions.includes(clientVer) ? clientVer : "2024-11-05";
          sendResponse(id, {
            protocolVersion: negotiatedVersion,
            capabilities: {
              tools: {},
              resources: {},
              prompts: {}
            },
            serverInfo: {
              name: "nyerast",
              version: VERSION
            }
          });
          break;
        }

        case "ping":
          sendResponse(id, {});
          break;

        case "tools/list":
          sendResponse(id, {
            tools: TOOLS
          });
          break;

        case "resources/list":
          sendResponse(id, {
            resources: RESOURCES
          });
          break;

        case "resources/read": {
          const uri = params && params.uri ? params.uri : "";
          if (uri === "nyerast://presets/all") {
            const presetsDir = path.join(PACKAGE_ROOT, "presets");
            let files = [];
            if (fs.existsSync(presetsDir)) {
              files = fs.readdirSync(presetsDir).filter((f) => f.endsWith(".yml")).map((f) => f.replace(".yml", ""));
            }
            sendResponse(id, {
              contents: [{ uri, mimeType: "application/json", text: JSON.stringify({ presets: files }, null, 2) }]
            });
          } else if (uri.startsWith("nyerast://presets/")) {
            const presetId = uri.replace("nyerast://presets/", "");
            let safePresetId;
            try {
              safePresetId = normalizePresetName(presetId);
            } catch (error) {
              sendError(id, -32602, error.message);
              break;
            }
            const pFile = path.join(PACKAGE_ROOT, "presets", safePresetId + ".yml");
            if (fs.existsSync(pFile)) {
              sendResponse(id, {
                contents: [{ uri, mimeType: "text/yaml", text: fs.readFileSync(pFile, "utf8") }]
              });
            } else {
              sendError(id, -32602, "Preset not found: " + presetId);
            }
          } else if (uri === "nyerast://docs/preset-guide" || uri === "nyerast://docs/campus-guide") {
            const docFile = path.join(PACKAGE_ROOT, "docs/preset-guide.md");
            sendResponse(id, {
              contents: [{ uri, mimeType: "text/markdown", text: fs.existsSync(docFile) ? fs.readFileSync(docFile, "utf8") : "" }]
            });
          } else if (uri === "nyerast://docs/preset-sources") {
            const docFile = path.join(PACKAGE_ROOT, "docs/preset-sources.md");
            sendResponse(id, {
              contents: [{ uri, mimeType: "text/markdown", text: fs.existsSync(docFile) ? fs.readFileSync(docFile, "utf8") : "" }]
            });
          } else if (uri === "nyerast://docs/metadata-schema") {
            const docFile = path.join(PACKAGE_ROOT, "docs/metadata-schema.md");
            sendResponse(id, {
              contents: [{ uri, mimeType: "text/markdown", text: fs.existsSync(docFile) ? fs.readFileSync(docFile, "utf8") : "" }]
            });
          } else {
            sendError(id, -32602, "Unknown resource URI: " + uri);
          }
          break;
        }

        case "prompts/list":
          sendResponse(id, {
            prompts: PROMPTS
          });
          break;

        case "prompts/get": {
          const promptName = params && params.name ? params.name : "";
          if (promptName === "academic_interview") {
            sendResponse(id, {
              description: "Guided interview for structuring academic documents.",
              messages: [
                {
                  role: "user",
                  content: {
                    type: "text",
                    text: "Guide me through defining the structure of this academic document (institution, faculty, document type, citation style, and required front matter such as Abstract or Approval Sheet)."
                  }
                }
              ]
            });
          } else if (promptName === "academic_style_audit") {
            sendResponse(id, {
              description: "Review academic chapters against scientific writing and citation standards.",
              messages: [
                {
                  role: "user",
                  content: {
                    type: "text",
                    text: "Audit the chapters of this manuscript for academic writing consistency, valid citations (@citekey), figure and table references, and heading hierarchy."
                  }
                }
              ]
            });
          } else {
            sendError(id, -32602, "Unknown prompt: " + promptName);
          }
          break;
        }

        case "tools/call": {
          if (!params || !params.name) {
            sendError(id, -32602, "Invalid params: missing tool name");
            return;
          }
          try {
            const toolResult = await handleToolCall(params.name, params.arguments || {});
            sendResponse(id, toolResult);
          } catch (err) {
            sendResponse(id, {
              isError: true,
              content: [
                {
                  type: "text",
                  text: "Tool execution failed: " + err.message
                }
              ]
            });
          }
          break;
        }

        default:
          sendError(id, -32601, "Method not found: " + method);
          break;
      }
    } catch (err) {
      sendError(id, -32603, "Internal error: " + err.message);
    }
  });

  process.stderr.write("Nyerast MCP Server v" + VERSION + " running on stdio\n");
}

function computeBuildOutcome(requestedFormats, formatStatus) {
  const formats = Array.isArray(requestedFormats) ? requestedFormats : [];
  const allBuilt = formats.length > 0 && formats.every((fmt) => formatStatus && formatStatus[fmt] === "built");
  return {
    status: allBuilt ? "SUCCESS" : "FAILED",
    exitCode: allBuilt ? 0 : 1
  };
}

module.exports = { start, handleToolCall, computeBuildOutcome, TOOLS, VERSION, USER_AGENT, runProcess, httpsGet };
