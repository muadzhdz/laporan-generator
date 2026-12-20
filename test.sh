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
if command -v pandoc &>/dev/null; then pass "pandoc tersedia"; else fail "pandoc tidak ada"; fi
if command -v typst &>/dev/null; then pass "typst tersedia"; else fail "typst tidak ada"; fi
if command -v convert &>/dev/null; then pass "imagemagick tersedia"; else fail "imagemagick tidak ada"; fi
echo ""

if [ -d "templates/default" ]; then
  TPL_DIR="templates/default"
else
  TPL_DIR="."
fi

echo "[T2] File structure check"
for f in cover.md template.typ metadata.yml references.bib reference.docx docx.lua; do
  if [ -f "$TPL_DIR/$f" ]; then pass "$f ditemukan ($TPL_DIR)"; else fail "$f tidak ada di $TPL_DIR"; fi
done
for f in bin/nyerast.js bin/mcp-server.js lib/build.js lib/preset.js lib/clean.js lib/view.js lib/watch.js; do
  if [ -f "$f" ]; then pass "$f found (root)"; else fail "$f missing at root"; fi
done
if [ -d "$TPL_DIR/chapters" ] && ls "$TPL_DIR/chapters"/bab*.md &>/dev/null; then
  pass "Konten laporan ditemukan ($TPL_DIR/chapters/)"
else
  fail "Tidak ada konten laporan di $TPL_DIR/chapters/"
fi
echo ""

echo "[T3] Metadata check"
if grep -q '^title:' "$TPL_DIR/metadata.yml" 2>/dev/null; then pass "metadata.yml punya title"; else fail "metadata.yml tidak punya title"; fi
if grep -q '^author:' "$TPL_DIR/metadata.yml" 2>/dev/null; then pass "metadata.yml punya author"; else fail "metadata.yml tidak punya author"; fi
echo ""

echo "[T4] Template check"
if grep -q '^#set page' "$TPL_DIR/template.typ"; then pass "template punya konfigurasi halaman (#set page)"; else fail "template tanpa #set page"; fi
if grep -Fq '$body$' "$TPL_DIR/template.typ"; then pass "template punya placeholder \$body\$"; else fail "template tanpa placeholder \$body\$"; fi
if grep -Fq 'set heading(numbering' "$TPL_DIR/template.typ"; then pass "template punya penomoran heading otomatis"; else fail "template tanpa penomoran heading"; fi
echo ""

echo "[T5] .gitignore check"
if grep -Fq '*.pdf' .gitignore; then pass ".gitignore mengecualikan *.pdf"; else fail ".gitignore tidak exclude *.pdf"; fi
if ! grep -q '!Laporan.pdf' .gitignore 2>/dev/null; then pass ".gitignore tidak exception Laporan.pdf"; else fail ".gitignore masih exception Laporan.pdf"; fi
echo ""

echo "[T6] Docker check"
if [ -f Dockerfile ]; then pass "Dockerfile ada"; else fail "Dockerfile tidak ada"; fi
if [ -f docker-compose.yml ]; then pass "docker-compose.yml ada"; else fail "docker-compose.yml tidak ada"; fi
echo ""

echo "[T7] Build PDF"
if node bin/nyerast.js pdf "$TPL_DIR"; then
  pass "Build sukses"
  PDF_FILE="$TPL_DIR/Laporan.pdf"
  [ -f Laporan.pdf ] && PDF_FILE="Laporan.pdf"
  if [ -f "$PDF_FILE" ]; then
    SIZE=$(stat -c%s "$PDF_FILE" 2>/dev/null || stat -f%z "$PDF_FILE" 2>/dev/null)
    if [ "$SIZE" -gt 50000 ]; then
      pass "PDF valid ($(numfmt --to=iec "$SIZE" 2>/dev/null || echo "${SIZE}B"))"
    else
      fail "PDF terlalu kecil ($SIZE bytes)"
    fi
  else
    fail "Laporan.pdf tidak dihasilkan"
  fi
else
  fail "Build gagal"
fi
echo ""

echo "[T8] No box-drawing characters"
if grep -rn -E '(├|─|└|│)' "$TPL_DIR/chapters/" 2>/dev/null; then
  fail "Masih ada box-drawing characters"
else
  pass "Tidak ada box-drawing characters"
fi
echo ""

echo "[T9] No manual numbering in headings"
if grep -rn '^## [0-9]\+\.' "$TPL_DIR/chapters/" 2>/dev/null; then
  fail "Masih ada manual numbering di heading (harusnya ## Judul, bukan ## 1.1 Judul)"
else
  pass "Tidak ada manual numbering di heading level 2"
fi
if grep -rn '^### [0-9]\+\.' "$TPL_DIR/chapters/" 2>/dev/null; then
  fail "Masih ada manual numbering di heading level 3"
else
  pass "Tidak ada manual numbering di heading level 3"
fi
echo ""

echo "[T10] Metadata fields check"
if grep -q '^lecturer:' "$TPL_DIR/metadata.yml" 2>/dev/null; then
  pass "metadata.yml punya lecturer"
else
  fail "metadata.yml tidak punya lecturer"
fi
if grep -q '^course:' "$TPL_DIR/metadata.yml" 2>/dev/null; then
  pass "metadata.yml punya course"
else
  fail "metadata.yml tidak punya course"
fi
echo ""

echo "[T11] References check"
if grep -qE '^@[a-zA-Z]+{' "$TPL_DIR/references.bib" 2>/dev/null; then
  pass "references.bib memiliki struktur BibTeX valid"
else
  fail "references.bib tidak memiliki entri BibTeX valid"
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
  PDF_FILE="$TPL_DIR/Laporan.pdf"
  [ -f Laporan.pdf ] && PDF_FILE="Laporan.pdf"
  if [ -f "$PDF_FILE" ]; then
    WORDS=$(pdftotext "$PDF_FILE" - 2>/dev/null | wc -w)
    if [ "$WORDS" -gt 200 ]; then
      pass "PDF readable ($WORDS kata terdeteksi)"
    else
      fail "PDF terlalu sedikit konten atau corrupt ($WORDS kata)"
    fi
  else
    fail "Laporan.pdf tidak ditemukan untuk diaudit"
  fi
else
  pass "pdftotext tidak terinstall (skipped)"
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
    pass "build-docx sukses"
    DOCX_FILE="$TPL_DIR/Laporan.docx"
    [ -f Laporan.docx ] && DOCX_FILE="Laporan.docx"
    if [ -f "$DOCX_FILE" ]; then
      DOCXML=$(unzip -p "$DOCX_FILE" word/document.xml 2>/dev/null)
      STYXML=$(unzip -p "$DOCX_FILE" word/styles.xml 2>/dev/null)
      if echo "$DOCXML" | grep -q 'BAB I</w:t></w:r><w:r><w:br'; then
        pass "docx penomoran BAB I dua baris"
      else
        fail "docx BAB I bukan dua baris"
      fi
      if echo "$DOCXML" | grep -q 'BAB I PENDAHULUAN'; then
        pass "docx entri TOC BAB I PENDAHULUAN"
      else
        fail "docx tanpa entri TOC BAB I"
      fi
      if echo "$DOCXML" | grep -q 'KATA PENGANTAR' && ! echo "$DOCXML" | grep -q 'BAB I KATA PENGANTAR'; then
        pass "KATA PENGANTAR tanpa nomor bab"
      else
        fail "KATA PENGANTAR ke-numbering BAB I"
      fi
      if echo "$DOCXML" | grep -q 'w:hyperlink w:anchor'; then
        pass "docx daftar isi ber-hyperlink"
      else
        fail "docx daftar isi tanpa hyperlink"
      fi
      if echo "$DOCXML" | grep -q 'instrText'; then
        pass "docx punya field DAFTAR ISI (TOC)"
      else
        fail "docx tanpa field TOC"
      fi
      if ! echo "$DOCXML" | grep -q 'AbstractTitle'; then
        pass "docx tanpa halaman abstract"
      else
        fail "docx masih ada abstract"
      fi
      if echo "$STYXML" | grep -q 'Times New Roman'; then
        pass "docx memakai Times New Roman"
      else
        fail "docx tanpa Times New Roman"
      fi
      if echo "$DOCXML" | grep -q 'w:w="11906"'; then
        pass "docx ukuran halaman A4"
      else
        fail "docx bukan A4"
      fi
      if echo "$STYXML" | grep -q 'w:val="28"'; then
        pass "Heading1 berukuran 14pt (sz 28)"
      else
        fail "Heading1 bukan 14pt"
      fi
      if echo "$DOCXML" | grep -q 'w:drawing'; then
        pass "cover docx memuat logo"
      else
        fail "cover docx tanpa logo"
      fi
      if echo "$DOCXML" | grep -q 'w:val="CoverTitle"'; then
        pass "cover docx memakai style CoverTitle"
      else
        fail "cover docx tanpa style CoverTitle"
      fi
      if echo "$DOCXML" | grep -q 'w:val="CoverInstitution"'; then
        pass "cover docx memakai style CoverInstitution"
      else
        fail "cover docx tanpa style CoverInstitution"
      fi
      if ! echo "$DOCXML" | grep -q 'w:val="Title"'; then
        pass "title block bawaan pandoc dinonaktifkan"
      else
        fail "title block bawaan pandoc masih muncul"
      fi
      COVER_BR=$(python3 -c 'import re,sys; match=re.search(r"w:val=\"CoverTitle\".{0,500}",sys.stdin.read()); print(match.group(0).count("<w:br />") if match else 0)' <<< "$DOCXML")
      if [ "$COVER_BR" -eq 1 ]; then
        pass "judul cover docx 2 baris"
      else
        fail "judul cover docx bukan 2 baris (br=$COVER_BR)"
      fi
      if echo "$DOCXML" | grep -q 'w:anchor="kata-pengantar"'; then
        pass "TOC memuat KATA PENGANTAR"
      else
        fail "TOC tanpa KATA PENGANTAR"
      fi
      PAGEREF_N=$(echo "$DOCXML" | grep -oE 'PAGEREF [a-z0-9-]+' | wc -l)
      ZERO_N=$(echo "$DOCXML" | grep -oE 'PAGEREF [a-z0-9-]+ [^<]*</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>0</w:t>' | wc -l)
      if command -v soffice &>/dev/null; then
        if [ "$PAGEREF_N" -gt 0 ] && [ "$ZERO_N" -eq 0 ]; then
          pass "TOC memakai nomor halaman asli ($PAGEREF_N entri)"
        else
          fail "TOC masih pakai nomor halaman 0 (pagerref=$PAGEREF_N zero=$ZERO_N)"
        fi
      else
        pass "TOC nomor halaman (soffice tidak ada, memakai cache)"
      fi
      if echo "$DOCXML" | grep -q 'w:anchor="bibliography"'; then
        pass "TOC memuat DAFTAR PUSTAKA"
      else
        fail "TOC tanpa DAFTAR PUSTAKA"
      fi
      if echo "$DOCXML" | grep -q 'footerReference'; then
        pass "docx memakai footer (nomor halaman)"
      else
        fail "docx tanpa footer"
      fi
      if echo "$DOCXML" | grep -q 'w:pgNumType w:fmt="lowerRoman" w:start="1"'; then
        pass "front matter penomoran i, ii (lowerRoman)"
      else
        fail "front matter tanpa lowerRoman start 1"
      fi
      if echo "$DOCXML" | grep -q 'w:pgNumType w:fmt="decimal" w:start="1"'; then
        pass "BAB I penomoran 1, 2, 3 (decimal)"
      else
        fail "BAB I tanpa decimal start 1"
      fi
      H1BLK=$(echo "$STYXML" | sed -n '/w:styleId="Heading1"/,/<\/w:style>/p')
      H1B=$(echo "$H1BLK" | grep -oE 'w:before="360"' | wc -l)
      H1A=$(echo "$H1BLK" | grep -oE 'w:after="720"' | wc -l)
      if [ "$H1B" -eq 1 ] && [ "$H1A" -eq 1 ]; then
        pass "Heading1 spasi setelah = 2 baris (gap ke sub-bab)"
      else
        fail "Heading1 spasi setelah bukan 720 (before=$H1B after=$H1A)"
      fi
    else
      fail "Laporan.docx tidak dihasilkan"
    fi
  else
    fail "make docx gagal"
  fi
else
  pass "unzip tidak terinstall (skipped)"
fi
echo ""

echo "[T17] CLI Helper and Preset Guide check"
if [ -x "bin/nyerast.js" ]; then
  pass "bin/nyerast.js is executable"
else
  fail "bin/nyerast.js is not executable"
fi
if [ ! -e "build.sh" ] && [ ! -e "laporan" ] && [ ! -e "laporan.ps1" ] && [ ! -e "Makefile" ]; then
  pass "legacy shell and PowerShell orchestrators removed"
else
  fail "legacy shell or PowerShell orchestrator still exists"
fi
if node bin/nyerast.js help | grep -q "NYERAST CLI"; then
  pass "nyerast help prints CLI guide"
else
  fail "nyerast help failed"
fi
if grep -q "doc-margin" "$TPL_DIR/template.typ"; then
  pass "template.typ mendukung preset margin"
else
  fail "template.typ tidak memiliki variabel doc-margin"
fi
if [ -f "docs/campus-guide.md" ]; then
  pass "docs/campus-guide.md tersedia"
else
  fail "docs/campus-guide.md tidak ditemukan"
fi
echo ""

echo "[T18] Preset Architecture & University Presets check"
if [ -d "presets" ]; then
  pass "Direktori presets/ tersedia"
else
  fail "Direktori presets/ tidak ditemukan"
fi
for p in standard.yml skripsi-4433.yml ui-skripsi.yml itb-ta.yml ugm-skripsi.yml its-skripsi.yml unpad-skripsi.yml ub-skripsi.yml undip-skripsi.yml unair-skripsi.yml ipb-ppki.yml telkom-ta.yml; do
  if [ -f "presets/$p" ]; then
    pass "Preset $p tersedia"
  else
    fail "Preset $p tidak ditemukan"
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
  pass "docs/preset-schema.md available"
else
  fail "docs/preset-schema.md missing"
fi
if grep -q 'presets' lib/build.js && grep -q 'presets' lib/preset.js; then
  pass "lib/build.js and lib/preset.js support dynamic preset resolution"
else
  fail "lib/build.js or lib/preset.js missing dynamic preset resolution"
fi
echo ""

echo "[T19] PDF Preset Scanner & Extractor check"
if [ -x "scripts/scan-preset.py" ]; then
  pass "scripts/scan-preset.py dapat dieksekusi"
else
  fail "scripts/scan-preset.py bukan berkas executable"
fi
if [ -f "examples/mock-pedoman-unpad.txt" ]; then
  python3 scripts/scan-preset.py examples/mock-pedoman-unpad.txt --preset-id test-scanner-unpad --output-dir /tmp/presets-test --non-interactive >/dev/null 2>&1
  if [ -f "/tmp/presets-test/test-scanner-unpad.yml" ]; then
    pass "scan-preset.py berhasil menghasilkan file preset YAML"
    if grep -q 'margin_left: 4cm' /tmp/presets-test/test-scanner-unpad.yml && grep -q 'margin_top: 4cm' /tmp/presets-test/test-scanner-unpad.yml; then
      pass "Scanner mengekstrak margin 4-4-3-3 dengan benar"
    else
      fail "Scanner salah mengekstrak margin"
    fi
    if grep -q 'font_size: 12pt' /tmp/presets-test/test-scanner-unpad.yml; then
      pass "Scanner mengekstrak font size 12pt dengan benar"
    else
      fail "Scanner salah mengekstrak font size"
    fi
    if grep -q 'UNIVERSITAS PADJADJARAN' /tmp/presets-test/test-scanner-unpad.yml; then
      pass "Scanner mendeteksi nama institusi dengan benar"
    else
      fail "Scanner gagal mendeteksi institusi"
    fi
  else
    fail "scan-preset.py gagal membuat file preset"
  fi
else
  fail "examples/mock-pedoman-unpad.txt tidak ditemukan untuk pengujian"
fi
echo ""

echo "[T20] Preset Linter, Validator & Diff CLI check"
if [ -x "scripts/validate-preset.py" ]; then
  pass "scripts/validate-preset.py dapat dieksekusi"
else
  fail "scripts/validate-preset.py bukan berkas executable"
fi
if python3 scripts/validate-preset.py --all >/dev/null 2>&1; then
  pass "Seluruh preset bawaan lulus validasi skema (validate-preset.py)"
else
  fail "Terdapat preset bawaan yang tidak valid skemanya"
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
    pass "pre-commit hook sinkron dengan Typst (tanpa dependensi pdflatex/latex)"
  else
    fail "pre-commit hook masih memiliki referensi lama LaTeX"
  fi
else
  fail ".githooks/pre-commit tidak ditemukan"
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
  pass "Typst dan DOCX keduanya mendukung heading_chapter_num_format dinamis"
else
  fail "Dukungan heading_chapter_num_format belum lengkap di kedua engine"
fi

if grep -q "python3" flake.nix; then
  pass "flake.nix menyertakan python3 untuk ekosistem scripts/ yang mandiri"
else
  fail "flake.nix belum menyertakan python3"
fi
echo ""

echo "[T22] BAB I Spacing Fix, CLI Supercharged & Multi-Genre Protocol check"
PDF_FILE="$TPL_DIR/Laporan.pdf"
[ -f Laporan.pdf ] && PDF_FILE="Laporan.pdf"
if pdftotext "$PDF_FILE" - 2>/dev/null | grep -q "BAB I PENDAHULUAN"; then
  pass "Judul Bab I berjarak spasi sempurna ('BAB I PENDAHULUAN') di PDF"
else
  fail "Judul Bab I tidak memiliki spasi yang tepat di PDF"
fi

if ! pdftotext "$PDF_FILE" - 2>/dev/null | grep -q "BABI PENDAHULUAN"; then
  pass "Bebas dari bug teks rapat 'BABI PENDAHULUAN'"
else
  fail "Terdeteksi bug teks rapat 'BABI PENDAHULUAN'"
fi

if node bin/nyerast.js stats 2>&1 | grep -q "STATISTIK DOKUMEN"; then
  pass "nyerast stats runs and reports document metrics"
else
  fail "nyerast stats failed"
fi

if python3 scripts/report-doctor.py 2>&1 | grep -q "SEHAT"; then
  pass "report-doctor.py validates citations and figures"
else
  fail "report-doctor.py detected anomalies"
fi

if node bin/nyerast.js bundle >/dev/null 2>&1 && [ -f "dist/Laporan-Akademik-Lengkap.zip" ]; then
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
if grep -q "PROTOKOL WAWANCARA INTERAKTIF" "$PROMPT_FILE" && grep -q "Makalah / Paper Akademik" "$PROMPT_FILE"; then
  pass "docs/prompt.md memuat protokol wawancara 3 tahap dan dukungan multi-karya ilmiah"
else
  fail "docs/prompt.md belum memuat protokol wawancara interaktif multi-genre"
fi
echo ""

echo "[T23] 10/10 Enterprise Hardening & Python Test Suite check"
if python3 scripts/test_scripts.py >/dev/null 2>&1; then
  pass "Python scripts unit test suite lulus 100% (scripts/test_scripts.py)"
else
  fail "Python scripts unit test suite gagal"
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

if [ -f "docs/syntax-cheatsheet.md" ] && grep -q "Sitasi & Bibliografi" docs/syntax-cheatsheet.md; then
  pass "docs/syntax-cheatsheet.md tersedia dan memuat panduan lengkap"
else
  fail "docs/syntax-cheatsheet.md tidak ditemukan atau belum lengkap"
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
  pass "Universal dependency installers (setup-deps.sh & setup-deps.ps1) available"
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
  pass "MCP Server files (bin/mcp-server.js & lib/mcp.js) available"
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

DOCX_FILE="$TPL_DIR/Laporan.docx"
[ -f Laporan.docx ] && DOCX_FILE="Laporan.docx"
if python3 scripts/ingest.py "$DOCX_FILE" | grep -q "KATA PENGANTAR"; then
  pass "scripts/ingest.py extracts Laporan.docx content into Markdown"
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
  pass "presets/jurnal-uajy.yml ditemukan"
else
  fail "presets/jurnal-uajy.yml tidak ada"
fi
if [ -f "presets/jurnal-standar.yml" ]; then
  pass "presets/jurnal-standar.yml ditemukan"
else
  fail "presets/jurnal-standar.yml tidak ada"
fi
if python3 scripts/validate-preset.py presets/jurnal-uajy.yml presets/jurnal-standar.yml | grep -q "2 valid"; then
  pass "presets/jurnal-uajy.yml dan jurnal-standar.yml lolos validasi skema"
else
  fail "preset jurnal gagal divalidasi"
fi
if [ -f "$TPL_DIR/ieee.csl" ] || [ -f "templates/default/ieee.csl" ]; then
  pass "Berkas ieee.csl tersedia untuk sitasi format IEEE"
else
  fail "Berkas ieee.csl tidak ditemukan"
fi
echo ""

echo "[T30] JSON Schema, Shell Completions & Real Examples check"
if [ -f "docs/metadata.schema.json" ] && python3 -c "import json; json.load(open('docs/metadata.schema.json'))" >/dev/null 2>&1; then
  pass "docs/metadata.schema.json tersedia dan valid JSON Schema"
else
  fail "docs/metadata.schema.json tidak valid"
fi
if [ -f "completions/nyerast.bash" ] && [ -f "completions/nyerast.zsh" ] && [ -f "completions/nyerast.fish" ]; then
  pass "Shell completions (nyerast.bash, nyerast.zsh, nyerast.fish) complete"
else
  fail "Shell completions incomplete"
fi
if [ -x "examples/build_examples.sh" ]; then
  pass "examples/build_examples.sh dapat dieksekusi"
else
  fail "examples/build_examples.sh tidak executable"
fi
if [ -d "examples/01-Skripsi-Nasional" ] && [ -d "examples/02-Makalah-Kuliah" ] && [ -d "examples/03-Jurnal-UAJY-IEEE" ]; then
  pass "Struktur 3 contoh riil dokumen (Skripsi, Makalah, Jurnal) lengkap"
else
  fail "Contoh riil dokumen tidak lengkap"
fi
echo ""

rm -f "$TPL_DIR/Laporan.pdf" "$TPL_DIR/Laporan.docx" Laporan.pdf Laporan.docx
rm -rf dist templates/default/dist

echo "========================"
echo "Hasil: $PASS passed, $FAIL failed"
echo "========================"

[ "$FAIL" -eq 0 ] || exit 1
