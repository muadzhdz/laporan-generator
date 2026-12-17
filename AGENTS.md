# AGENTS.md — Laporan Generator

## Gambaran Umum
`laporan-generator` adalah CLI terdistribusi npm dan server **Model Context Protocol (MCP)** native untuk menyusun dokumen akademik Indonesia (skripsi, tugas akhir, laporan, dan artikel jurnal) dari Markdown ke **PDF (Typst)** serta **DOCX (Pandoc + OpenXML)**.

## Progressive Disclosure & AI Engineering Loop (AEL)
Baca dokumen seperlunya untuk menghemat token dan menjaga satu sumber kebenaran (*Single Source of Truth*):
- **`AGENTS.md` *(berkas ini)*** — peta cepat repositori, perintah verifikasi utama, dan aturan wajib.
- **`.ai-engineering-loop/` (AEL v4.4.2)** — konteks hidup kanonik dan tata kelola *engineering loop* (`/ael`):
  - `.ai-engineering-loop/architecture.md` — komponen sistem dan batasan arsitektur.
  - `.ai-engineering-loop/conventions.md` — standar kode lintas bahasa dan anti-pola terlarang.
  - `.ai-engineering-loop/verification.md` — katalog perintah uji, *AC binding*, dan *fail-once policy*.
  - `.ai-engineering-loop/glossary.md`, `lessons.md`, `adrs/` — glosarium domain, catatan pembelajaran, dan keputusan arsitektur.
- **`STATUS.md`** *(opsional, lokal saja via `.git/info/exclude`)* — progres sesi terbaru, risiko aktif, dan langkah berikutnya jika tersedia.

## Tumpukan Teknologi
- **CLI & MCP Server**: Node.js 18+ (nol dependensi runtime npm; server JSON-RPC 2.0 stdio kustom pada `lib/mcp.js`).
- **Mesin Kompilasi**: Pandoc 3.7+, Typst 0.15+, Lua (`templates/default/docx.lua`), dan *post-processor* OpenXML Python (`scripts/finalize-docx.py`, `scripts/docx-pagenum.py`).
- **Utilitas & Shell Lintas Platform**: Python 3 (`scripts/*.py`), Bash (`laporan`, `build.sh`, `build-docx.sh`), PowerShell (`laporan.ps1`), dan Nix (`flake.nix`).

## Peta Repositori
- `bin/` — titik masuk CLI npm (`laporan-generator.js`, `mcp-server.js`).
- `lib/` — modul inti Node.js (`init.js`, `mcp.js`, `setup.js`, `sync-hosts.js`, `uninstall.js`).
- `scripts/` — utilitas Python (doctor, stats, audit pola tulisan, verifikasi sitasi DOI, finalisasi DOCX, bundler, pemindai/validator preset, serta unit test pada `test_scripts.py`).
- `templates/default/` — templat dokumen kanonik (`template.typ`, `docx.lua`, `reference.docx`, `metadata.yml`, `cover.md`, berkas CSL, bab contoh).
- `presets/` — 14 preset YAML kampus dan jurnal (`docs/preset-sources.md` mencatat cakupan dan status verifikasinya).
- `examples/` — 3 proyek contoh siap kompilasi (`examples/build_examples.sh`).
- `completions/` — *autocompletion* CLI untuk Bash, Zsh, dan Fish.
- `.agents/skills/laporan-generator/` — salinan resource skill AI yang disinkronkan dari berkas kanonik root.

## Perintah Verifikasi Utama
```sh
# Unit test Python cepat (tanpa memerlukan Pandoc/Typst)
python3 scripts/test_scripts.py

# Suite penuh Linux (disarankan via Nix flake)
nix develop --command bash -lc './test.sh && node tests/test_mcp.js'

# Verifikasi contoh dokumen dan paket npm
nix develop --command bash -lc './examples/build_examples.sh'
npm pack --dry-run
```

## Aturan Wajib (Invariants)
1. **Satu Sumber Kebenaran**: Sunting berkas kanonik di root (`scripts/`, `presets/`, `docs/`, `templates/default/`, `build*.sh`, `laporan*`), jangan menyunting `.agents/skills/laporan-generator/` secara langsung. Setelah perubahan, sinkronkan dengan:
   ```sh
   node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"
   ```
2. **Paritas Lintas Platform**: Jaga keselarasan antara Linux/macOS (`build.sh`, `build-docx.sh`, `laporan`) dan Windows (`laporan.ps1`, `bin/laporan-generator.js`), termasuk penerusan direktori target, `doc_type: journal`, `csl: ieee`, pengurutan bab natural, dan resolusi path berbasis `$PSScriptRoot`.
3. **Nol Dependensi Runtime**: Pertahankan `package.json` bebas dari dependensi runtime eksternal; gunakan pustaka standar Node.js dan Python.
4. **Keamanan Batas MCP**: Setiap tool MCP baru di `lib/mcp.js` wajib menegakkan `resolveWithinDirectory`, batas waktu proses (*timeout*), batas ukuran output, dan `cwd: targetDir` eksplisit.
5. **Kompatibilitas macOS & BSD**: Pipeline shell pada `build*.sh`, `laporan`, dan `Makefile` wajib tetap kompatibel dengan BSD `sed` dan Bash 3.2 bawaan macOS.
