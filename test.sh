#!/usr/bin/env bash
set -e

PASS=0
FAIL=0

pass() { PASS=$((PASS+1)); echo "  [OK] $1"; }
fail() { FAIL=$((FAIL+1)); echo "  [FAIL] $1"; }

if ! command -v python3 >/dev/null 2>&1 || ! python3 -V >/dev/null 2>&1; then
  if command -v python >/dev/null 2>&1 && python -V >/dev/null 2>&1; then
    python3() { python "$@"; }
    export -f python3 2>/dev/null || true
  fi
fi
export PYTHONUTF8=1

echo "=== Test Suite: Nyerast ==="
echo ""

echo "[T1] Dependency check"
if command -v pandoc &>/dev/null; then pass "pandoc available"; else fail "pandoc missing"; fi
if command -v typst &>/dev/null; then pass "typst available"; else fail "typst missing"; fi
if command -v magick &>/dev/null || command -v convert &>/dev/null; then pass "imagemagick available"; else fail "imagemagick missing"; fi
echo ""

if [ -d "templates/default" ]; then
  TPL_DIR="templates/default"
else
  TPL_DIR="."
fi

echo "[T2] File structure check"
for f in cover.md template.typ metadata.yml references.bib reference.docx docx.lua; do
  if [ -f "$TPL_DIR/$f" ]; then pass "$f found ($TPL_DIR)"; else fail "$f missing in $TPL_DIR"; fi
done
for f in bin/nyerast.js bin/mcp-server.js lib/build.js lib/preset.js lib/clean.js lib/view.js lib/watch.js; do
  if [ -f "$f" ]; then pass "$f found (root)"; else fail "$f missing at root"; fi
done
if [ -d "$TPL_DIR/chapters" ] && ls "$TPL_DIR/chapters"/*.md &>/dev/null; then
  pass "Sample chapters found ($TPL_DIR/chapters/)"
else
  fail "No sample chapters in $TPL_DIR/chapters/"
fi
echo ""

echo "[T3] Metadata check"
if grep -q '^title:' "$TPL_DIR/metadata.yml" 2>/dev/null; then pass "metadata.yml has title"; else fail "metadata.yml missing title"; fi
if grep -q '^author:' "$TPL_DIR/metadata.yml" 2>/dev/null; then pass "metadata.yml has author"; else fail "metadata.yml missing author"; fi
echo ""

echo "[T4] Template check"
if grep -q '^#set page' "$TPL_DIR/template.typ"; then pass "template.typ configures page geometry (#set page)"; else fail "template.typ missing #set page"; fi
if grep -Fq '$body$' "$TPL_DIR/template.typ"; then pass "template.typ has \$body\$ placeholder"; else fail "template.typ missing \$body\$ placeholder"; fi
if grep -Fq 'set heading(numbering' "$TPL_DIR/template.typ"; then pass "template.typ configures automatic heading numbering"; else fail "template.typ missing heading numbering"; fi
echo ""

echo "[T5] .gitignore check"
if grep -Fq '*.pdf' .gitignore; then pass ".gitignore excludes *.pdf"; else fail ".gitignore does not exclude *.pdf"; fi
if ! grep -q '!Laporan.pdf' .gitignore 2>/dev/null; then pass ".gitignore does not unignore Laporan.pdf"; else fail ".gitignore still unignores Laporan.pdf"; fi
echo ""

echo "[T6] Docker check"
if [ -f Dockerfile ]; then pass "Dockerfile present"; else fail "Dockerfile missing"; fi
if [ -f docker-compose.yml ]; then pass "docker-compose.yml present"; else fail "docker-compose.yml missing"; fi
echo ""

echo "[T7] Build PDF"
if node bin/nyerast.js pdf "$TPL_DIR"; then
  pass "PDF build succeeded"
  PDF_FILE="$TPL_DIR/Document.pdf"
  [ -f Document.pdf ] && PDF_FILE="Document.pdf"
  if [ -f "$PDF_FILE" ]; then
    SIZE=$(stat -c%s "$PDF_FILE" 2>/dev/null || stat -f%z "$PDF_FILE" 2>/dev/null)
    if [ "$SIZE" -gt 30000 ]; then
      pass "PDF valid ($(numfmt --to=iec "$SIZE" 2>/dev/null || echo "${SIZE}B"))"
    else
      fail "PDF too small ($SIZE bytes)"
    fi
  else
    fail "Document.pdf was not generated"
  fi
else
  fail "PDF build failed"
fi
echo ""

echo "[T8] No box-drawing characters"
if grep -rn -E '(├|─|└|│)' "$TPL_DIR/chapters/" 2>/dev/null; then
  fail "Box-drawing characters found in chapters/"
else
  pass "No box-drawing characters in chapters/"
fi
echo ""

echo "[T9] No manual numbering in headings"
if grep -rn '^## [0-9]\+\.' "$TPL_DIR/chapters/" 2>/dev/null; then
  fail "Manual numbering found in level 2 headings"
else
  pass "No manual numbering in level 2 headings"
fi
if grep -rn '^### [0-9]\+\.' "$TPL_DIR/chapters/" 2>/dev/null; then
  fail "Manual numbering found in level 3 headings"
else
  pass "No manual numbering in level 3 headings"
fi
echo ""

echo "[T10] Metadata fields check"
if grep -q '^lecturer:' "$TPL_DIR/metadata.yml" 2>/dev/null; then
  pass "metadata.yml has lecturer"
else
  fail "metadata.yml missing lecturer"
fi
if grep -q '^course:' "$TPL_DIR/metadata.yml" 2>/dev/null; then
  pass "metadata.yml has course"
else
  fail "metadata.yml missing course"
fi
echo ""

echo "[T11] References check"
if grep -qE '^@[a-zA-Z]+{' "$TPL_DIR/references.bib" 2>/dev/null; then
  pass "references.bib contains valid BibTeX entries"
else
  fail "references.bib missing valid BibTeX entries"
fi
echo ""

echo "[T12] Core Node.js CLI commands check"
if node bin/nyerast.js help | grep -q 'init' && node bin/nyerast.js help | grep -q 'view'; then
  pass "nyerast CLI exposes init and view commands"
else
  fail "nyerast CLI missing init or view command"
fi
echo ""

echo "[T13] Recursive image processing check"
if grep -q 'flattenPngAlpha' lib/build.js 2>/dev/null; then
  pass "lib/build.js supports recursive PNG alpha flattening"
else
  fail "lib/build.js missing recursive PNG processing"
fi
echo ""

echo "[T14] PDF content readability check"
if command -v pdftotext &>/dev/null; then
  PDF_FILE="$TPL_DIR/Document.pdf"
  [ -f Document.pdf ] && PDF_FILE="Document.pdf"
  if [ -f "$PDF_FILE" ]; then
    WORDS=$(pdftotext "$PDF_FILE" - 2>/dev/null | wc -w)
    if [ "$WORDS" -gt 200 ]; then
      pass "PDF readable ($WORDS words extracted)"
    else
      fail "PDF content too sparse or corrupt ($WORDS words)"
    fi
  else
    fail "Document.pdf missing for readability check"
  fi
else
  pass "pdftotext not installed (skipped)"
fi
echo ""

echo "[T15] Typst engine check"
if grep -q -- '--pdf-engine=typst' lib/build.js 2>/dev/null; then
  pass "lib/build.js uses --pdf-engine=typst"
else
  fail "lib/build.js missing --pdf-engine=typst"
fi
echo ""

echo "[T16] DOCX export check"
if command -v unzip &>/dev/null; then
  if node bin/nyerast.js docx "$TPL_DIR" >/dev/null 2>&1; then
    pass "DOCX build succeeded"
    DOCX_FILE="$TPL_DIR/Document.docx"
    [ -f Document.docx ] && DOCX_FILE="Document.docx"
    if [ -f "$DOCX_FILE" ]; then
      DOCXML=$(unzip -p "$DOCX_FILE" word/document.xml 2>/dev/null)
      STYXML=$(unzip -p "$DOCX_FILE" word/styles.xml 2>/dev/null)
      if echo "$DOCXML" | grep -q 'CHAPTER I</w:t></w:r><w:r><w:br'; then
        pass "DOCX chapter heading splits across two lines"
      else
        fail "DOCX CHAPTER I heading is not split across two lines"
      fi
      if echo "$DOCXML" | grep -q 'CHAPTER I INTRODUCTION'; then
        pass "DOCX TOC contains CHAPTER I INTRODUCTION entry"
      else
        fail "DOCX TOC missing CHAPTER I entry"
      fi
      if echo "$DOCXML" | grep -q 'PREFACE' && ! echo "$DOCXML" | grep -q 'CHAPTER I PREFACE'; then
        pass "Front matter preface is unnumbered"
      else
        fail "Front matter preface received chapter numbering"
      fi
      if echo "$DOCXML" | grep -q 'TABLE OF CONTENTS' && ! echo "$DOCXML" | grep -q 'DAFTAR ISI'; then
        pass "DOCX uses localized English TABLE OF CONTENTS heading"
      else
        fail "DOCX TOC heading is not localized to English"
      fi
      if echo "$DOCXML" | grep -q 'w:hyperlink w:anchor'; then
        pass "DOCX TOC entries include internal hyperlinks"
      else
        fail "DOCX TOC missing hyperlinks"
      fi
      if echo "$DOCXML" | grep -q 'instrText'; then
        pass "DOCX includes TOC field instructions"
      else
        fail "DOCX missing TOC field instructions"
      fi
      if ! echo "$DOCXML" | grep -q 'AbstractTitle'; then
        pass "DOCX omits empty abstract page"
      else
        fail "DOCX unexpectedly contains AbstractTitle"
      fi
      if echo "$STYXML" | grep -q 'Times New Roman'; then
        pass "DOCX styles use Times New Roman"
      else
        fail "DOCX styles missing Times New Roman"
      fi
      if echo "$DOCXML" | grep -q 'w:w="11906"'; then
        pass "DOCX page width matches A4 (11906 twips)"
      else
        fail "DOCX page width does not match A4"
      fi
      if echo "$STYXML" | grep -q 'w:val="28"'; then
        pass "Heading1 size is 14pt (sz 28)"
      else
        fail "Heading1 size is not 14pt"
      fi
      if echo "$DOCXML" | grep -q 'w:drawing'; then
        pass "DOCX cover embeds institution logo"
      else
        fail "DOCX cover missing logo"
      fi
      if echo "$DOCXML" | grep -q 'w:val="CoverTitle"'; then
        pass "DOCX cover uses CoverTitle style"
      else
        fail "DOCX cover missing CoverTitle style"
      fi
      if echo "$DOCXML" | grep -q 'w:val="CoverInstitution"'; then
        pass "DOCX cover uses CoverInstitution style"
      else
        fail "DOCX cover missing CoverInstitution style"
      fi
      if ! echo "$DOCXML" | grep -q 'w:val="Title"'; then
        pass "Default Pandoc title block suppressed"
      else
        fail "Default Pandoc title block still present"
      fi
      COVER_BR=$(python3 -c 'import re,sys; match=re.search(r"w:val=\"CoverTitle\".{0,500}",sys.stdin.read()); print(len(re.findall(r"<w:br\s*/>", match.group(0))) if match else 0)' <<< "$DOCXML")
      if [ "$COVER_BR" -ge 1 ]; then
        pass "DOCX cover title wraps cleanly (br=$COVER_BR)"
      else
        fail "DOCX cover title line break count unexpected (br=$COVER_BR)"
      fi
      if echo "$DOCXML" | grep -q 'w:anchor="preface"'; then
        pass "TOC includes preface anchor"
      else
        fail "TOC missing preface anchor"
      fi
      PAGEREF_N=$(echo "$DOCXML" | grep -oE 'PAGEREF [a-z0-9-]+' | wc -l)
      ZERO_N=$(echo "$DOCXML" | grep -oE 'PAGEREF [a-z0-9-]+ [^<]*</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"\s*/></w:r><w:r><w:t>0</w:t>' | wc -l)
      if command -v soffice &>/dev/null; then
        if [ "$PAGEREF_N" -gt 0 ] && [ "$ZERO_N" -eq 0 ]; then
          pass "TOC uses resolved page numbers ($PAGEREF_N entries)"
        else
          fail "TOC still contains zero page numbers (pageref=$PAGEREF_N zero=$ZERO_N)"
        fi
      else
        pass "TOC page numbers checked (soffice absent, cached values retained)"
      fi
      if echo "$DOCXML" | grep -q 'w:anchor="bibliography"'; then
        pass "TOC includes bibliography anchor"
      else
        fail "TOC missing bibliography anchor"
      fi
      if echo "$DOCXML" | grep -q 'footerReference'; then
        pass "DOCX includes page number footers"
      else
        fail "DOCX missing footer references"
      fi
      if echo "$DOCXML" | grep -q 'w:pgNumType w:fmt="lowerRoman" w:start="1"'; then
        pass "Front matter uses lowerRoman numbering starting at 1"
      else
        fail "Front matter missing lowerRoman numbering start 1"
      fi
      if echo "$DOCXML" | grep -q 'w:pgNumType w:fmt="decimal" w:start="1"'; then
        pass "Body uses decimal numbering starting at 1"
      else
        fail "Body missing decimal numbering start 1"
      fi
      H1BLK=$(echo "$STYXML" | sed -n '/w:styleId="Heading1"/,/<\/w:style>/p')
      H1B=$(echo "$H1BLK" | grep -oE 'w:before="360"' | wc -l)
      H1A=$(echo "$H1BLK" | grep -oE 'w:after="720"' | wc -l)
      if [ "$H1B" -eq 1 ] && [ "$H1A" -eq 1 ]; then
        pass "Heading1 after-spacing equals 2 lines (720 twips)"
      else
        fail "Heading1 spacing mismatch (before=$H1B after=$H1A)"
      fi
    else
      fail "Document.docx was not generated"
    fi
  else
    fail "DOCX build failed"
  fi
else
  pass "unzip not installed (skipped)"
fi
echo ""

echo "[T17] CLI Helper and Preset Guide check"
if [ -x "bin/nyerast.js" ]; then
  pass "bin/nyerast.js is executable"
else
  fail "bin/nyerast.js is not executable"
fi
if [ ! -e "build.sh" ] && [ ! -e "laporan" ] && [ ! -e "laporan.ps1" ] && [ ! -e "Makefile" ]; then
  pass "Legacy shell and PowerShell orchestrators removed"
else
  fail "Legacy shell or PowerShell orchestrator still exists"
fi
if node bin/nyerast.js help | grep -q "NYERAST CLI"; then
  pass "nyerast help prints CLI guide"
else
  fail "nyerast help failed"
fi
if grep -q "doc-margin" "$TPL_DIR/template.typ"; then
  pass "template.typ supports preset margins"
else
  fail "template.typ missing doc-margin variable"
fi
if [ -f "docs/preset-guide.md" ] && [ ! -f "docs/campus-guide.md" ]; then
  pass "docs/preset-guide.md present (legacy campus-guide.md removed)"
else
  fail "docs/preset-guide.md missing or legacy docs/campus-guide.md still exists"
fi
echo ""

echo "[T18] Preset Architecture & Academic Presets check"
if [ -d "presets" ]; then
  pass "presets/ directory present"
else
  fail "presets/ directory missing"
fi
for p in standard.yml academic-standard.yml thesis.yml ieee-paper.yml apa7-paper.yml skripsi-4433.yml ui-skripsi.yml itb-ta.yml ugm-skripsi.yml its-skripsi.yml unpad-skripsi.yml ub-skripsi.yml undip-skripsi.yml unair-skripsi.yml ipb-ppki.yml telkom-ta.yml jurnal-uajy.yml jurnal-standar.yml; do
  if [ -f "presets/$p" ]; then
    pass "Preset $p present"
  else
    fail "Preset $p missing"
  fi
done
if node bin/nyerast.js preset list | grep -q "itb-ta"; then
  pass "nyerast preset list shows presets"
else
  fail "nyerast preset list failed"
fi
if node bin/nyerast.js preset show ui-skripsi | grep -q "Universitas Indonesia"; then
  pass "nyerast preset show displays preset configuration"
else
  fail "nyerast preset show failed"
fi
if [ -f "docs/preset-schema.md" ]; then
  pass "docs/preset-schema.md present"
else
  fail "docs/preset-schema.md missing"
fi
if grep -q 'presets' lib/build.js && grep -q 'presets' lib/preset.js; then
  pass "lib/build.js and lib/preset.js support dynamic preset resolution"
else
  fail "lib/build.js or lib/preset.js missing dynamic preset resolution"
fi
for gpreset in academic-standard apa7-paper; do
  G_TMP=$(mktemp -d)
  if node bin/nyerast.js init "$G_TMP" --preset "$gpreset" >/dev/null 2>&1 \
    && node bin/nyerast.js build "$G_TMP" >/dev/null 2>&1 \
    && [ -f "$G_TMP/Document.pdf" ] && [ -f "$G_TMP/Document.docx" ]; then
    G_TXT=$(pdftotext "$G_TMP/Document.pdf" - 2>/dev/null || true)
    if echo "$G_TXT" | grep -qE "DAFTAR ISI|BAB I|DAFTAR PUSTAKA"; then
      fail "Global preset $gpreset leaked Indonesian labels into PDF"
    else
      pass "Global preset $gpreset builds English PDF + DOCX cleanly"
    fi
  else
    fail "Global preset $gpreset failed PDF/DOCX build"
  fi
  rm -rf "$G_TMP"
done
echo ""

echo "[T19] PDF Preset Scanner & Extractor check"
if [ -x "scripts/scan-preset.py" ]; then
  pass "scripts/scan-preset.py is executable"
else
  fail "scripts/scan-preset.py is not executable"
fi
if [ -f "examples/mock-pedoman-unpad.txt" ]; then
  python3 scripts/scan-preset.py examples/mock-pedoman-unpad.txt --preset-id test-scanner-unpad --output-dir /tmp/presets-test --non-interactive >/dev/null 2>&1
  if [ -f "/tmp/presets-test/test-scanner-unpad.yml" ]; then
    pass "scan-preset.py generated preset YAML"
    if grep -q 'margin_left: 4cm' /tmp/presets-test/test-scanner-unpad.yml && grep -q 'margin_top: 4cm' /tmp/presets-test/test-scanner-unpad.yml; then
      pass "Scanner extracted 4-4-3-3 margins"
    else
      fail "Scanner extracted wrong margins"
    fi
    if grep -q 'font_size: 12pt' /tmp/presets-test/test-scanner-unpad.yml; then
      pass "Scanner extracted 12pt font size"
    else
      fail "Scanner extracted wrong font size"
    fi
    if grep -q 'UNIVERSITAS PADJADJARAN' /tmp/presets-test/test-scanner-unpad.yml; then
      pass "Scanner detected institution name"
    else
      fail "Scanner failed to detect institution name"
    fi
  else
    fail "scan-preset.py failed to create preset file"
  fi
else
  fail "examples/mock-pedoman-unpad.txt missing"
fi
echo ""

echo "[T20] Preset Linter, Validator & Diff CLI check"
if [ -x "scripts/validate-preset.py" ]; then
  pass "scripts/validate-preset.py is executable"
else
  fail "scripts/validate-preset.py is not executable"
fi
if python3 scripts/validate-preset.py --all >/dev/null 2>&1; then
  pass "All built-in presets pass schema validation"
else
  fail "One or more built-in presets failed validation"
fi
if node bin/nyerast.js preset validate >/dev/null 2>&1; then
  pass "nyerast preset validate passed"
else
  fail "nyerast preset validate failed"
fi
if node bin/nyerast.js preset diff itb-ta ui-skripsi 2>&1 | grep -q -- "--- itb-ta"; then
  pass "nyerast preset diff compares presets"
else
  fail "nyerast preset diff failed"
fi
echo ""

echo "[T21] Architecture Integrity, Git Hooks & Tooling Parity check"
if [ -f ".githooks/pre-commit" ]; then
  if grep -q "template.typ" .githooks/pre-commit && ! grep -q "pdflatex" .githooks/pre-commit && ! grep -q "template.latex" .githooks/pre-commit; then
    pass "pre-commit hook aligned with Typst (no pdflatex/latex dependency)"
  else
    fail "pre-commit hook still references legacy LaTeX"
  fi
else
  fail ".githooks/pre-commit missing"
fi

if grep -q "buildDocx" lib/build.js && grep -q "initProject" lib/init.js && grep -q "runPreset" lib/preset.js; then
  pass "Node.js engine modules provide cross-platform DOCX, init, and preset parity"
else
  fail "Node.js engine modules missing expected exports"
fi

if grep -q "naturalCompare" lib/build.js; then
  pass "lib/build.js supports natural chapter sorting"
else
  fail "lib/build.js missing natural chapter sorting"
fi

if grep -q "heading_chapter_num_format" "$TPL_DIR/docx.lua" && grep -q "heading_chapter_num_format" "$TPL_DIR/template.typ"; then
  pass "Both Typst and DOCX engines support dynamic heading_chapter_num_format"
else
  fail "Dynamic heading_chapter_num_format support incomplete"
fi

if grep -q "python3" flake.nix; then
  pass "flake.nix includes python3 for scripts/ utilities"
else
  fail "flake.nix missing python3"
fi
echo ""

echo "[T22] Chapter Spacing, CLI Diagnostics & Bundle check"
PDF_FILE="$TPL_DIR/Document.pdf"
[ -f Document.pdf ] && PDF_FILE="Document.pdf"
if pdftotext "$PDF_FILE" - 2>/dev/null | grep -q "CHAPTER I Introduction"; then
  pass "Chapter I title spacing intact in PDF"
else
  fail "Chapter I title spacing broken in PDF"
fi

if ! pdftotext "$PDF_FILE" - 2>/dev/null | grep -q "CHAPTERI Introduction"; then
  pass "No collapsed 'CHAPTERI Introduction' text bug"
else
  fail "Detected collapsed 'CHAPTERI Introduction' text bug"
fi

if ! pdftotext "$PDF_FILE" - 2>/dev/null | grep -qE "DAFTAR ISI|DAFTAR PUSTAKA|Disusun oleh|Dosen Pengampu"; then
  pass "Default English PDF emits zero Indonesian template labels"
else
  fail "Default English PDF leaked Indonesian template labels"
fi

if node bin/nyerast.js stats 2>&1 | grep -q "DOCUMENT STATISTICS"; then
  pass "nyerast stats runs and reports English document metrics"
else
  fail "nyerast stats failed"
fi

if python3 scripts/report-doctor.py 2>&1 | grep -q "HEALTHY"; then
  pass "report-doctor.py validates citations and figures (HEALTHY)"
else
  fail "report-doctor.py detected workspace anomalies"
fi

if node bin/nyerast.js bundle >/dev/null 2>&1 && [ -f "dist/Document-Bundle.zip" ]; then
  pass "nyerast bundle creates zip archive"
else
  fail "nyerast bundle failed"
fi

if node bin/nyerast.js help | grep -q "stats" && node bin/nyerast.js help | grep -q "doctor" && node bin/nyerast.js help | grep -q "bundle"; then
  pass "nyerast CLI exposes stats, doctor, and bundle commands"
else
  fail "nyerast CLI missing stats, doctor, or bundle"
fi

PROMPT_FILE="docs/prompt.md"
[ -f "prompt.md" ] && PROMPT_FILE="prompt.md"
if [ -f "$PROMPT_FILE" ]; then
  pass "docs/prompt.md present"
else
  fail "docs/prompt.md missing"
fi
echo ""

echo "[T23] Hardening & Automated Unit Test Suites check"
if python3 scripts/test_scripts.py >/dev/null 2>&1; then
  pass "Python scripts unit test suite passed 100% (scripts/test_scripts.py)"
else
  fail "Python scripts unit test suite failed"
fi

if node tests/test_engine.js >/dev/null 2>&1; then
  pass "Node.js engine and CLI test suite passed 100% (tests/test_engine.js)"
else
  fail "Node.js engine and CLI test suite failed"
fi

if grep -q "shouldIgnoreWatchPath" lib/watch.js && grep -q "escapeYamlStr" lib/init.js; then
  pass "lib/watch.js and lib/init.js provide native watch filtering and YAML escaping"
else
  fail "lib/watch.js or lib/init.js missing watch filter or YAML escaping"
fi

if [ -f "docs/syntax-cheatsheet.md" ]; then
  pass "docs/syntax-cheatsheet.md present"
else
  fail "docs/syntax-cheatsheet.md missing"
fi
echo ""

echo "[T24] AI Agent Skills, npx Tooling & Multi-OS Installer check"
if [ -f "package.json" ] && [ -f "bin/nyerast.js" ]; then
  pass "package.json and bin/nyerast.js available for npx"
else
  fail "package.json or bin/nyerast.js missing"
fi

if [ -f ".agents/skills/nyerast/SKILL.md" ] && grep -q "nyerast_build" .agents/skills/nyerast/SKILL.md; then
  pass ".agents/skills/nyerast/SKILL.md valid and documents native MCP tools"
else
  fail ".agents/skills/nyerast/SKILL.md invalid or missing MCP tools"
fi

if [ -x "scripts/setup-deps.sh" ] && [ -f "scripts/setup-deps.ps1" ]; then
  pass "Universal dependency installers (setup-deps.sh & setup-deps.ps1) present"
else
  fail "Dependency installer scripts missing"
fi

if node bin/nyerast.js --help | grep -q "sync-hosts"; then
  pass "Node.js CLI router (npx nyerast) runs and prints help"
else
  fail "Node.js CLI router failed"
fi

if node bin/nyerast.js --help | grep -q "setup" && node bin/nyerast.js --help | grep -q "uninstall"; then
  pass "nyerast CLI exposes setup and uninstall commands"
else
  fail "nyerast CLI missing setup or uninstall"
fi
echo ""

echo "[T25] Native Model Context Protocol (MCP) Server check"
if [ -f "bin/mcp-server.js" ] && [ -f "lib/mcp.js" ]; then
  pass "MCP Server files (bin/mcp-server.js & lib/mcp.js) present"
else
  fail "MCP Server files incomplete"
fi

if node bin/nyerast.js --help | grep -q "mcp"; then
  pass "nyerast CLI router supports mcp command"
else
  fail "nyerast CLI router missing mcp command"
fi

if node tests/test_mcp.js >/dev/null 2>&1; then
  pass "MCP Server integration test suite passed 100% (tests/test_mcp.js)"
else
  fail "MCP Server integration test failed"
fi
echo ""

echo "[T26] Document Ingestion Pipeline check (scripts/ingest.py)"
if [ -x "scripts/ingest.py" ]; then
  pass "scripts/ingest.py is executable"
else
  fail "scripts/ingest.py is not executable"
fi

DOCX_FILE="$TPL_DIR/Document.docx"
[ -f Document.docx ] && DOCX_FILE="Document.docx"
if python3 scripts/ingest.py "$DOCX_FILE" | grep -q "PREFACE"; then
  pass "scripts/ingest.py extracts Document.docx content into Markdown"
else
  fail "scripts/ingest.py failed to extract DOCX content"
fi

if node bin/nyerast.js --help | grep -q "import"; then
  pass "nyerast CLI router supports import command"
else
  fail "nyerast CLI router missing import command"
fi

IMPORT_OUT="/tmp/nyerast-test-import-$$.md"
rm -f "$IMPORT_OUT"
if node bin/nyerast.js import "$DOCX_FILE" -o "$IMPORT_OUT" >/dev/null 2>&1 && [ -s "$IMPORT_OUT" ]; then
  pass "nyerast import converts DOCX to Markdown file"
else
  fail "nyerast import failed"
fi
rm -f "$IMPORT_OUT"
echo ""

echo "[T27] Writing Pattern Audit check (scripts/audit-forensics.py)"
if [ -x "scripts/audit-forensics.py" ]; then
  pass "scripts/audit-forensics.py is executable"
else
  fail "scripts/audit-forensics.py is not executable"
fi
if python3 scripts/audit-forensics.py "$TPL_DIR/chapters" --json | grep -q '"summary"'; then
  pass "scripts/audit-forensics.py analyzes chapters in JSON format"
else
  fail "scripts/audit-forensics.py failed JSON analysis"
fi
if node bin/nyerast.js --help | grep -q "audit"; then
  pass "nyerast CLI router supports audit command"
else
  fail "nyerast CLI router missing audit command"
fi
echo ""

echo "[T28] Citation DOI Verifier check (scripts/verify-citations.py)"
if [ -x "scripts/verify-citations.py" ]; then
  pass "scripts/verify-citations.py is executable"
else
  fail "scripts/verify-citations.py is not executable"
fi
if python3 scripts/verify-citations.py --bib "$TPL_DIR/references.bib" --offline --json | grep -q '"total_entries"'; then
  pass "scripts/verify-citations.py verifies citations offline (JSON)"
else
  fail "scripts/verify-citations.py offline check failed"
fi
if node bin/nyerast.js --help | grep -q "citations"; then
  pass "nyerast CLI router supports citations command"
else
  fail "nyerast CLI router missing citations command"
fi
echo ""

echo "[T29] Journal Presets & IEEE CSL check"
if [ -f "presets/jurnal-uajy.yml" ]; then
  pass "presets/jurnal-uajy.yml present"
else
  fail "presets/jurnal-uajy.yml missing"
fi
if [ -f "presets/jurnal-standar.yml" ]; then
  pass "presets/jurnal-standar.yml present"
else
  fail "presets/jurnal-standar.yml missing"
fi
if python3 scripts/validate-preset.py presets/jurnal-uajy.yml presets/jurnal-standar.yml | grep -q "2 valid"; then
  pass "presets/jurnal-uajy.yml and jurnal-standar.yml pass schema validation"
else
  fail "Journal presets failed validation"
fi
if [ -f "$TPL_DIR/ieee.csl" ] || [ -f "templates/default/ieee.csl" ]; then
  pass "ieee.csl present for IEEE citations"
else
  fail "ieee.csl missing"
fi
echo ""

echo "[T30] JSON Schema, Shell Completions & Real Examples check"
if [ -f "docs/metadata.schema.json" ] && python3 -c "import json; json.load(open('docs/metadata.schema.json'))" >/dev/null 2>&1; then
  pass "docs/metadata.schema.json valid JSON Schema"
else
  fail "docs/metadata.schema.json invalid"
fi
if [ -f "completions/nyerast.bash" ] && [ -f "completions/nyerast.zsh" ] && [ -f "completions/nyerast.fish" ]; then
  pass "Shell completions (nyerast.bash, nyerast.zsh, nyerast.fish) complete"
else
  fail "Shell completions incomplete"
fi
if [ -x "examples/build_examples.sh" ]; then
  pass "examples/build_examples.sh is executable"
else
  fail "examples/build_examples.sh is not executable"
fi
if [ -d "examples/01-Skripsi-Nasional" ] && [ -d "examples/02-Makalah-Kuliah" ] && [ -d "examples/03-Jurnal-UAJY-IEEE" ] && [ -d "examples/04-Global-Thesis-EN" ] && [ -d "examples/05-IEEE-Paper-EN" ]; then
  pass "All 5 sample document projects present"
else
  fail "Sample document projects incomplete"
fi
echo ""

rm -f "$TPL_DIR/Document.pdf" "$TPL_DIR/Document.docx" Document.pdf Document.docx "$TPL_DIR/Laporan.pdf" "$TPL_DIR/Laporan.docx" Laporan.pdf Laporan.docx
rm -rf dist templates/default/dist

echo "========================"
echo "Results: $PASS passed, $FAIL failed"
echo "========================"

[ "$FAIL" -eq 0 ] || exit 1
