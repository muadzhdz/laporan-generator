# Changelog

All notable changes to **Nyerast** (formerly **Laporan Generator**) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.2] - 2026-12-26

### Added
- **Docker Build (`nyerast build --docker`)**: Builds inside the published `ghcr.io/muadzhdz/nyerast` image with the project mounted, so Typst and Pandoc are not required on the host.
- **Nix Flake Setup (`nyerast setup --nix`)**: Writes a ready-to-use `flake.nix` into the user's project (Typst, Pandoc, Python, Node), replacing the source-checkout-only verification that failed for npm installs.
- **Published Container Image**: The release workflow builds and pushes `ghcr.io/muadzhdz/nyerast` (version tag and `latest`) on every release.

### Changed
- `nyerast setup --docker` now verifies the published GHCR image instead of an unpublished Docker Hub image.

## [0.1.1] - 2026-12-25

### Fixed
- **Typst 0.14 Compatibility (`templates/default/template.typ`)**: Converted variadic heading numbering arguments via `let nums = ns.pos()` before calling `.len()`, `.at(0)`, and spreading `..nums`, resolving `"type arguments has no method len"` failures on Typst 0.14.x while maintaining full compatibility with Typst 0.15+.
- **Toolchain Version Validation (`scripts/report-doctor.py`)**: Parsed `typst --version` and `pandoc --version` with defensive subprocess timeouts, surfaced detected versions in CLI output and additive JSON fields (`version`, `min_version`, `version_status`), emitted actionable `[WARN]` messages with upgrade hints when below minimum versions, and raised `[FAIL]` errors when below hard compatibility floors (Typst `< 0.13.0`, Pandoc `< 3.1.2`).

### Changed
- **Minimum Supported Typst Version**: Lowered official minimum requirement to **Typst 0.14+** (with **0.15+ recommended** and kept as the installer/Docker default) across `README.md`, `AGENTS.md`, and `report-doctor.py`, backed by a Typst 0.14.2 compatibility smoke-test job in `.github/workflows/build.yml`.

## [0.1.0] - 2026-12-24

> **Rebrand & Architectural Rebirth**: `laporan-generator` (`v1.0.0`–`v4.0.3`) is relaunched as **`nyerast`** (`v0.1.0`) — an English-first, multi-language, zero-dependency Node.js academic publishing engine with native MCP tools. See [docs/migrations/from-laporan-generator.md](https://github.com/muadzhdz/nyerast/blob/main/docs/migrations/from-laporan-generator.md) for upgrading existing `v4.x` workspaces.

### Added
- **Pure Node.js Zero-Dependency Engine**: New cross-platform orchestration modules (`lib/build.js`, `lib/preset.js`, `lib/clean.js`, `lib/view.js`, `lib/watch.js`) unifying Linux, macOS, and Windows execution.
- **Document Output Localization (`locales/doc/{en,id}.yml`)**: English defaults (`lang: "en"`) with full Indonesian regional formatting (`lang: "id"` auto-inherited by all 13 Indonesian presets), strict locale allowlist validation, and precedence `metadata.yml > preset > en`.
- **Thin Workspace Init & `--eject-template`**: `nyerast init` (and MCP `nyerast_init`) now scaffolds only author files by default; `--eject-template` (or `eject_template: true`) copies `template.typ`, `docx.lua`, `reference.docx`, and CSL files on demand without overwriting prose or `metadata.yml`.
- **Safe Custom Output Naming (`output_name`)**: Default outputs are `Document.pdf` and `Document.docx`, overridable via validated `output_name` across all JS and Python tools (strictly rejecting path separators, traversal sequences, colons, and control characters).
- **4 Global English Presets & 2 English Sample Projects**: Added `academic-standard`, `thesis`, `ieee-paper`, and `apa7-paper` presets (`lang: "en"`) plus `examples/04-Global-Thesis-EN` and `examples/05-IEEE-Paper-EN`, bringing total presets to 18 and verified sample builds to 5.
- **Flagship Indonesian Preset Regression Suite**: Audited and locked formatting rules for `ui-skripsi`, `itb-ta`, `ugm-skripsi`, `its-skripsi`, and `ipb-ppki` with primary source citations and regression tests.
- **Humanizer-Grade AI Authoring Protocol**: Redesigned `docs/prompt.md` into a 4-pass anti-AI-slop academic authoring engine adapting `blader/humanizer` v5.0.2 (all 26 patterns across Categories A–F) plus 2 academic `WP:AISIGNS` extensions (28 patterns, EN + ID EYD V), Voice Calibration override rules, prompt-injection defense, and 11 deterministic structural-tell families in `scripts/audit-forensics.py`.
- **Native OpenAI Codex CLI & Multi-Host Sync**: Added automatic `~/.codex/config.toml` (`[mcp_servers.nyerast]`) and `~/.codex/skills/nyerast/` sync/uninstall alongside Antigravity, Claude Code, cross-platform Claude Desktop (Linux/macOS/Windows), OpenCode (comment-preserving JSONC), Kiro, and Grok.
- **Security & Dual-Engine Parity Hardening**: Added full workspace/output symlink confinement, IPv4/IPv6 SSRF blocking with pinned Happy Eyeballs DNS lookup, cross-origin DOI `Accept` header preservation, CLI `--help`/unknown-flag safety guards, non-blocking async `watch`, journal DOCX margin synchronization, and adjacent empty cover `<w:sectPr>` deduplication.
- **Migration Guide**: Added `docs/migrations/from-laporan-generator.md` covering CLI/MCP renames, `output_name`, `lang`, `--eject-template`, and legacy host cleanup.

### Changed
- **Complete Rebrand to `nyerast`**: Renamed package, CLI binary (`nyerast`), MCP server (`nyerast-mcp`), MCP tools (`nyerast_*`), MCP resource URIs (`nyerast://...`), shell completions, and `.agents/skills/nyerast/`.
- **ElementTree OpenXML Post-Processor**: Migrated `scripts/finalize-docx.py` from regex XML mutation to `xml.etree.ElementTree` AST processing (zero `re.sub` XML writes, preserving all root `xmlns:*` declarations and `mc:Ignorable` prefixes), and added bilingual English/Indonesian heading classification to `finalize-docx.py` and `docx-pagenum.py`.
- **Flexible Chapter Discovery**: Build, doctor, stats, and audit pipelines naturally sort all non-cover `chapters/*.md` files (supporting `chapter1-*.md`, `section1-*.md`, and legacy `bab1-*.md`).
- **Renamed Preset Guide & Stale-Mirror Cleanup**: Renamed `docs/campus-guide.md` to `docs/preset-guide.md`, exposed `nyerast://docs/preset-guide` (retaining a read alias for `nyerast://docs/campus-guide`), and updated `lib/sync-hosts.js` to purge deleted docs/presets during internal resource sync.
- **English-First Codebase, Core Templates, Docs & Issue Templates**: Rewrote `templates/default/`, Python helper scripts, `test.sh`, GitHub issue templates, and all canonical Markdown documentation in English (preserving Indonesian phrasing inside regional campus presets and Indonesian sample projects).
- **Node 24 CI & Release Workflows**: Upgraded `.github/workflows/build.yml` and `.github/workflows/release.yml` to `actions/checkout@v7`, `actions/setup-node@v7`, `actions/setup-python@v7`, `nyerast` CLI commands, and combined EN + ID sample release assets.

### Removed
- **Legacy Shell / PowerShell / Makefile Orchestrators**: Removed `build.sh`, `build-docx.sh`, `laporan`, `laporan.ps1`, and `Makefile` in favor of the unified Node.js engine.
- **Duplicate Skill Script Copies**: Removed `.agents/skills/nyerast/resources/scripts/` and `test_scripts.py` from mirrored skill resources to keep package size slim.

---

> **Historical Archive (`laporan-generator` v1.0.0 – v4.0.3)**: Entries below preserve the original release history prior to the Nyerast rebrand.

## [4.0.3] - 2026-12-20

### Fixed
- **MCP diagnostic JSON**: `laporan_doctor`, `laporan_audit`, dan `laporan_verify_citations` kini mengembalikan JSON diagnostik bersih saat pemeriksaan menemukan masalah (exit code 1), bukan membungkusnya sebagai error mentah.
- **MCP security & deduplikasi sitasi**: `laporan_verify_citations` selalu menegakkan batas direktori `resolveWithinDirectory` (termasuk path absolut dan `../`), `add_citation` menolak duplikasi citekey secara case-insensitive dengan status `DUPLICATE`, dan header `User-Agent` Crossref memakai kontak maintainer resmi.
- **Akurasi utilitas Python**: `verify-citations.py --offline` kini membedakan status `INCOMPLETE`, `HEALTHY`, dan `DEGRADED` secara akurat; `report-stats.py` mengabaikan email/fenced code serta menghitung blok tabel Markdown; `scan-preset.py` memakai `shutil.which` agar kompatibel dengan Windows.
- **Sinkronisasi host & uninstall**: `lib/sync-hosts.js` hanya menulis ke AI host yang terdeteksi (atau via `--hosts`/`--all`) dengan fallback `npx -y laporan-generator mcp` saat jalan dari `_npx`; `lib/uninstall.js` kini mendukung komentar/trailing comma JSONC dan ikut menghapus `mcpServers.laporan` dari konfigurasi OpenCode tanpa mengganggu sibling server.
- **Keselarasan versi, Docker & contoh**: Entrypoint Node membaca versi dari `package.json`, `.claude-plugin/plugin.json` dan `scripts/ingest.py` diselaraskan ke `4.0.3`, `lib/setup.js --docker` + `Dockerfile` selaras, serta metadata `examples/01-Skripsi-Nasional` dan `examples/03-Jurnal-UAJY-IEEE` dirapikan.

### Changed
- **Pipeline GitHub Release**: Naik ke `softprops/action-gh-release@v2`, membangun contoh rilis fresh per genre (`sample-skripsi`, `sample-makalah`, `sample-jurnal-ieee`), menghilangkan upload PDF statis lama, dan menyertakan panduan instalasi cepat di catatan rilis.

---

## [4.0.2] - 2026-12-17

### Fixed
- Perbaikan bug lintas platform CLI, PowerShell (`laporan.ps1`), MCP (`laporan_verify_citations`), `initProject`, `setup`/`uninstall`, serta parser YAML, BibTeX, doctor, dan DOCX (#11).

### Changed
- Pembaruan konteks AI Engineering Loop ke `4.4.2` dan penambahan `AGENTS.md` (#12).
- Bump versi paket, CLI, MCP, dan dokumentasi ke `4.0.2`.

---

## [4.0.1] - 2026-11-30

### Fixed
- **CLI Bash `import/ingest`**: Menambahkan handler `cmd_import` yang hilang pada `laporan` sehingga `./laporan import` dan `./laporan ingest` kembali berjalan; argumen diteruskan ke `scripts/ingest.py`.
- **Parity `check`/`doctor` di Bash CLI**: `check` kini alias ke `doctor` (report-doctor.py), selaras dengan Node CLI. Argumen `--json` dan flag lain diteruskan untuk `doctor/check/stats/bundle`.
- **Sinkronisasi resource IEEE CSL**: Menambahkan `ieee.csl` ke `templateFiles` `lib/sync-hosts.js` dan menyertakan `ieee.csl` pada resource skill `.agents/skills/laporan-generator/resources/`.

### Changed
- **Help CLI lebih bersih**: Menghapus prefix nomor section (`1.`-`4.`) pada bantuan `laporan`, `bin/laporan-generator.js`, dan `laporan.ps1`.
- **Bump versi paket**: Menyelaraskan versi paket/CLI/MCP/scripts ke `4.0.1`.

### Tests
- **T26 diperkuat**: Smoke test `./laporan import` kini mengeksekusi command nyata (bukan hanya grep help).
- Suite penuh via Nix: 137 passed, 0 failed. Unit Python: 28 passed.

---

## [4.0.0] - 2026-11-08

### Breaking Changes
- **Audit pola tulisan menggantikan klaim deteksi AI**: `scripts/audit-forensics.py` kini melaporkan `pattern_score` dan `max_pattern_score`, bukan `ai_probability` dan `max_ai_probability`. Nilai heuristik ini bukan probabilitas penggunaan AI atau bukti kepengarangan. Skrip dan integrasi yang membaca JSON audit perlu memperbarui nama field.

### Security
- **Batas proses MCP**: Proses Python/build memiliki timeout; keluaran subprocess dibatasi agar proses gagal atau bising tidak menahan memori tanpa batas.
- **Validasi preset dan jalur keluaran import**: ID preset memakai allowlist dari preset yang tersedia, dan jalur `target_file` import wajib berada di dalam direktori dokumen.
- **Batas permintaan eksternal**: Permintaan Crossref/DOI hanya memakai HTTPS, batas waktu, ukuran respons, dan jumlah redirect. Build melaporkan kegagalan langsung ketika salah satu format tidak berhasil.
- **Status gagal PowerShell build**: Build PDF/DOCX kini menghentikan alur dan mengembalikan error saat Pandoc atau tahap finalisasi gagal.
- **Output import kompatibel Windows**: Pesan sukses ingestion memakai teks ASCII agar tidak gagal pada code page terminal Windows.

### Changed
- **Penyelarasan versi CLI/MCP**: Paket, CLI Node/Bash/PowerShell, dan server MCP kini menampilkan versi `4.0.0`.
- **Klaim preset kampus diperjelas**: Preset didokumentasikan sebagai titik awal yang perlu diverifikasi terhadap pedoman fakultas/program studi yang berlaku.
- **Nix devShell**: Node.js ditambahkan ke lingkungan pengembangan.
- **Register sumber preset dan akses MCP**: Tambah dokumentasi cakupan/status sumber tiap preset dan resource `laporan://docs/preset-sources`.
- **Matriks CI lintas platform**: Tambah verifikasi macOS hosted runner dan perluas pemeriksaan PowerShell/Node/Python/MCP pada Windows runner.
- **Gerbang rilis lintas platform**: Alur tag rilis kini menunggu validasi Windows, macOS, dan Nix sebelum menerbitkan paket npm atau GitHub Release.
- **Dokumentasi pengguna diringkas**: README menjadi halaman awal ringkas dengan instalasi, build, Nix, MCP, serta tautan ke panduan rinci. Panduan migrasi mencatat perubahan JSON audit v4.0.0.
- **Publikasi npm dengan Trusted Publishing**: Rilis tag memakai OIDC, validasi tag terhadap versi paket, dan provenance otomatis; secret token jangka panjang tidak lagi dibutuhkan.

### Tests
- Suite penuh: 137 passed, 0 failed.
- Unit Python: 27 passed.
- MCP integration tests dan pemeriksaan sintaks JavaScript lulus.

---

## [3.1.0] - 2026-11-07

### Added
- **Preset Artikel Jurnal Ilmiah UAJY & Standar Nasional**: Penambahan `presets/jurnal-uajy.yml` (Jurnal Buana Informatika UAJY) dan `presets/jurnal-standar.yml` untuk format publikasi artikel jurnal dan open access SINTA (margin 3-3-3-3 cm, single column, spasi tunggal, penomoran numerik murni tanpa prefix `BAB`, header artikel langsung pada halaman pertama tanpa halaman sampul jilid).
- **Integrasi Format Sitasi IEEE (`templates/default/ieee.csl`)**: Dukungan sitasi berbasis nomor kurung siku `[1]`, `[2]–[4]` otomatis via `--csl=ieee.csl` untuk publikasi bidang informatika, sistem informasi, dan teknik elektro.
- **Engine Forensik Stylometri & Anti-AI-Slop (`scripts/audit-forensics.py`)**: Audit metrik burstiness kalimat ($CV \ge 0.42$), selisih rata-rata panjang kalimat bersebelahan ($\Delta \ge 12.0$), kekayaan leksikal (MATTR $\ge 0.70$), deteksi kata klise RLHF dwibahasa (ID/EN), deteksi anomali em-dash, dan estimasi probabilitas AI berbasis benchmark HC3.
- **Verifikator DOI Sitasi CrossRef Real-time (`scripts/verify-citations.py`)**: Pengecekan keabsahan setiap DOI pada `references.bib` langsung ke CrossRef API (`HTTP 200 OK`) dilengkapi cache lokal `.cache/doi_cache.json` untuk mendeteksi sitasi fiktif / halusinasi AI.
- **JSON Schema IntelliSense (`docs/metadata.schema.json`)**: Spesifikasi skema Draft-07 resmi untuk autocompletion dan validasi *real-time* field `metadata.yml` pada Neovim (`yamlls`) dan VS Code.
- **Tab Autocompletions Terminal**: Berkas autokomplesi bawaan untuk Bash (`completions/laporan.bash`), Zsh (`completions/laporan.zsh`), dan Fish (`completions/laporan.fish`).
- **Showcase Contoh Riil Dokumen (`examples/`)**: Tiga proyek dokumen nyata yang siap kompilasi: `01-Skripsi-Nasional` (UI 4-4-3-3), `02-Makalah-Kuliah` (ITB standard), dan `03-Jurnal-UAJY-IEEE` (JBI IMRaD), divalidasi via `examples/build_examples.sh`.
- **Sub-command CLI Baru**: Penambahan `./laporan audit [target]` dan `./laporan citations verify` pada CLI Node.js (`bin/laporan-generator.js`), Bash (`laporan`), dan PowerShell (`laporan.ps1`).
- **Native MCP 2.0 Tools Baru**: Penambahan tools `laporan_audit` dan `laporan_verify_citations` untuk eksekusi audit forensik dan verifikasi sitasi langsung oleh AI agent.
- **Ekspansi Test Suite Otomatis**: Penambahan pengujian kategori `[T27]`, `[T28]`, `[T29]`, dan `[T30]` pada `test.sh` (meningkat dari 119 menjadi 137 assertions passed) dan 27 tests pada `scripts/test_scripts.py`.

### Changed
- **Kedaulatan Direktori Kerja Global (CLI Working Directory)**: `laporan` dan `laporan.ps1` kini sepenuhnya *context-aware*, mempertahankan direktori pemanggilan pengguna (`CURRENT_DIR`), sehingga perintah `build`, `doctor`, `audit`, dan `preset apply` dapat dijalankan dari folder mana saja secara global.
- **Paritas Multi-Engine Jurnal (Typst & DOCX)**: `template.typ` dan `docx.lua` kini mendukung `doc_type: "journal"` dengan perenderan otomatis header artikel langsung pada halaman 1 tanpa menyisipkan cover skripsi tebal atau lembar pengesahan.
- **Perbaikan Table Breaking**: Penambahan `#show figure.where(kind: table): set block(breakable: true)` pada `template.typ` untuk pemutusan tabel multi-halaman yang rapi tanpa penumpukan baris.
- **Sinkronisasi Versi Global ke v3.1.0**: Memperbarui versi pada `package.json`, `bin/laporan-generator.js`, `lib/mcp.js`, `laporan`, dan `laporan.ps1`.

---

## [3.0.0] - 2026-10-25

### Added
- **Bidirectional Ingestion Pipeline (Microsoft MarkItDown Integration)**: Menambahkan modul `scripts/ingest.py` dan perintah `./laporan import` / `npx laporan-generator import` yang mampu mengonversi dokumen eksternal (`.docx`, `.pdf`, `.pptx`, `.xlsx`, `.txt`) menjadi Markdown siap kompilasi. Memiliki *zero-dependency fallback parser* untuk DOCX dan integrasi penuh dengan Microsoft MarkItDown.
- **Model Context Protocol (MCP) 2.0 Full Suite**:
  - Penambahan Tool baru: `laporan_import` untuk konversi dokumen otomatis oleh AI agent.
  - Penambahan Standar MCP Resources (`resources/list` & `resources/read`): `laporan://presets/all`, `laporan://presets/{preset_id}`, `laporan://docs/campus-guide`, dan `laporan://docs/metadata-schema`.
  - Penambahan Standar MCP Prompts (`prompts/list` & `prompts/get`): `academic_interview` dan `puebi_compliance_audit`.
- **Ekspansi Test Suite Otomatis**: Penambahan kategori pengujian `[T26]` untuk verifikasi pipeline import dokumen di `test.sh` dan 11 test kasus integrasi MCP di `tests/test_mcp.js` (total 116 passed).
- **Tata Kelola AI Engineering Loop (AEL) v2.3.0 & ADR 002**: Rekonsiliasi living context dan pencatatan arsitektur resmi v3.0.0 pada `.ai-engineering-loop/adrs/002-v3-architectural-leap.md`.

### Changed
- **Refactoring Arsitektur Total (Encapsulation ke `templates/default/`)**:
  - Mengisolasi seluruh aset template dokumen skripsi (`chapters/`, `cover.md`, `metadata.yml`, `template.typ`, `reference.docx`, `docx.lua`, `references.bib`, `apa.csl`, `logo.jpg`) ke dalam direktori terisolasi `templates/default/`.
  - Membersihkan root repository sehingga 100% fokus sebagai CLI Toolchain Engine & Multi-Host Agent Skill tanpa ada file dummy skripsi yang berceceran.
  - Memperbarui resolusi path pada `lib/init.js`, `lib/sync-hosts.js`, `build.sh`, `build-docx.sh`, utilitas `scripts/`, `package.json`, dan `test.sh`.
  - Memindahkan `prompt.md` ke `docs/prompt.md` sebagai dokumentasi directive resmi.
  - Memperluas assertion pengujian otomatis menjadi **119/119 passed** (0 failed) pada `test.sh` dan 24/24 passed pada `scripts/test_scripts.py`.
- **Perombakan Total Dokumentasi README.md**: Memangkas README dari 598 baris (24 KB) menjadi 103 baris minimalis, elegan, dan profesional berstandar developer tools modern (`uv`, `typst`, `ripgrep`) dalam Bahasa Indonesia.
- **Standardisasi Penamaan Rilis GitHub Actions**: Memperbarui `.github/workflows/release.yml` agar rilis tag diterbitkan dengan nama teridentifikasi: `laporan-generator ${{ github.ref_name }}` (contoh: `laporan-generator v3.0.0`).
- **Sinkronisasi Versi Global ke v3.0.0**: Memperbarui versi pada `package.json`, `bin/laporan-generator.js`, `lib/mcp.js`, `laporan` (Bash), dan `laporan.ps1` (PowerShell).

---

## [2.9.0] - 2026-10-22

### Added
- **5 Preset Kampus Resmi Terverifikasi Baru**: Penambahan preset resmi berdasarkan pedoman akademik universitas:
  - `ub-skripsi.yml`: Universitas Brawijaya (Pedoman Penulisan Karya Ilmiah UB - Margin 4-4-3-3, Times New Roman 12pt).
  - `undip-skripsi.yml`: Universitas Diponegoro (Buku Pedoman Skripsi UNDIP - Margin 4-4-3-3, Times New Roman 12pt, Spasi 1.5).
  - `unair-skripsi.yml`: Universitas Airlangga (Pedoman Skripsi UNAIR - Margin 4-4-3-3, Times New Roman 12pt).
  - `ipb-ppki.yml`: IPB University (Pedoman Penulisan Karya Ilmiah IPB Edisi ke-4 - Margin Kiri 4cm, Atas/Kanan/Bawah 3cm, Indensitas Paragraf 1cm).
  - `telkom-ta.yml`: Telkom University (Pedoman Tugas Akhir Telkom University - Margin Kiri 4cm, Atas/Kanan/Bawah 3cm, Arial 11pt / Times New Roman 12pt).
- **DOCX Parity untuk Front-Matter**: Render otomatis halaman Lembar Pengesahan (`approval: true`), Abstrak Bahasa Indonesia (`abstract_id`), dan Abstrak Bahasa Inggris (`abstract_en`) di `docx.lua`.
- **Dukungan Multi-Arsitektur Typst Installer**: Penambahan deteksi arsitektur CPU (`x86_64` vs `aarch64`/`arm64`) pada `scripts/setup-deps.sh` serta upgrade instalasi Typst ke v0.15.1.
- **Routing Eksekusi Langsung Build DOCX**: Penambahan eksekusi `build-docx.sh` langsung di skrip Bash (`laporan`), Python bundle (`scripts/bundle.py`), dan MCP `laporan_build` tanpa ketergantungan pada utilitas `make`.
- **Skrip npm `prepack`**: Menjamin sinkronisasi otomatis seluruh direktori templates, presets, dan referensi internal ke dalam `.agents/` sebelum paket dipublikasikan ke npm registry.

### Changed
- **Audit dan Penyesuaian Margin Presisi**:
  - `presets/ui-skripsi.yml`: Penyesuaian dari 2.5cm ke pedoman resmi SK Rektor UI (Kiri 4cm, Atas/Kanan/Bawah 3cm).
  - `presets/its-skripsi.yml`: Penyesuaian ke format resmi Buku Pedoman TA ITS (Atas 3cm, Kiri 3cm, Bawah 2.5cm, Kanan 2cm).
- **Perampingan Ukuran Nix Flake (`flake.nix`)**: Menghilangkan redundansi paket `pandoc-crossref`, `shellcheck`, dan `coreutils`, serta mengganti ImageMagick dengan varian `imagemagick_light` (tanpa dependensi X11 GUI) yang menghemat ukuran unduhan devShell lebih dari 450MB+.
- **Perombakan Total AI Directive (`prompt.md`)**: Penguatan panduan agen AI dengan alur wawancara interaktif 3 tahap, penegakan integritas akademis anti-halusinasi, serta kepatuhan ketat PUEBI dan skema metadata.
- **Peningkatan Suite Pengujian Otomatis**: Memperluas assertion pengujian menjadi 111/111 passed pada `test.sh` dan 24/24 passed pada `scripts/test_scripts.py`.
- **Sinkronisasi Versi Seluruh CLI**: Memperbarui seluruh banner CLI (Node.js, Bash, PowerShell) dan server MCP menjadi versi `v2.9.0`.

### Fixed
- **Konversi Margin Dinamis DOCX (`docx.lua`)**: Implementasi parser dimensi `dim_to_twips` sehingga margin kustom kampus (cm, mm, in, pt) diterapkan secara presisi pada setiap section OpenXML DOCX.
- **Resolusi Halaman Daftar Isi DOCX (`scripts/docx-pagenum.py`)**: Memperbaiki false-positive nomor halaman Daftar Pustaka dengan memprioritaskan pencocokan baris tepat (*exact line matching*) sebelum pencarian substring, mencegah rujukan salah ke bab batang tubuh.
- **String Interpolasi Pesan Kesalahan MCP (`lib/mcp.js`)**: Memperbaiki sintaks string literal menjadi template string pada penanganan error validasi preset kampus.
- **Izin Eksekusi Skrip Terprogram (`lib/init.js`)**: Penambahan `chmod 755` otomatis untuk berkas `build-docx.sh`.

---

## [2.8.0] - 2026-09-29

### Added
- **Kontrol Opt-in Front-Matter (`daftar_gambar` & `daftar_tabel`)**: Penambahan opsi eksplisit pada `metadata.yml` untuk mengendalikan pembentukan halaman DAFTAR GAMBAR dan DAFTAR TABEL. Halaman ini kini tidak dimunculkan secara otomatis kecuali diaktifkan secara eksplisit (`daftar_gambar: true`, `daftar_tabel: true`).
- **Skema Parameter MCP `laporan_init`**: Penambahan parameter opsional `daftar_gambar` dan `daftar_tabel` bertipe boolean pada tool MCP `laporan_init`.
- **Protokol Wawancara Struktur Interaktif AI Agent (`prompt.md` & `SKILL.md`)**: Tahap 2 mewajibkan agen AI melakukan konfirmasi struktur dokumen (menanyakan kebutuhan Abstrak, Lembar Pengesahan, Daftar Gambar, Daftar Tabel, Lampiran) kepada pengguna sebelum membuat berkas.
- **Suite Pengujian Dinamis (`scripts/test_scripts.py`)**: Penambahan unit test `TestFrontMatterOptIn` yang memverifikasi penanganan tipe skalar boolean YAML pada Lua filter dan koersi boolean string pada Node.js `lib/init.js`.
- **Arsitektur Keputusan ADR 001**: Dokumentasi formal keputusan perampingan struktur default di `.ai-engineering-loop/adrs/001-minimal-default-structure-and-opt-in-front-matter.md`.

### Changed
- **Struktur Default Dokumen Minimal**: Struktur dokumen bawaan kini diperamping menjadi 5 elemen baku: Cover -> Kata Pengantar -> Daftar Isi -> Batang Tubuh (BAB I..n) -> Daftar Pustaka.
- **Placeholder Abstrak Bawaan**: Entri `abstract_id` dan `abstract_en` di `metadata.yml` kini dikomentari secara default guna mencegah kemunculan halaman dummy abstrak tanpa persetujuan pengguna.
- **Sinkronisasi Versi Seluruh CLI**: Memperbarui seluruh banner CLI (Node.js, Bash, PowerShell) dan server MCP menjadi versi `v2.8.0`.

### Fixed
- **Type Safety Skalar Boolean Lua Filter (`docx.lua`)**: Memperbaiki fungsi `meta_str` dan menambahkan fungsi `meta_bool` agar aman terhadap nilai skalar native boolean YAML pada Pandoc, mencegah error tipe data atau evaluasi string kosong saat kompilasi DOCX.
- **Koersi String Truthy JavaScript (`lib/init.js`)**: Mengganti evaluasi ternary langsung dengan fungsi `isTruthy` agar string `'false'` dari antarmuka CLI tidak dievaluasi menjadi nilai boolean `true`.
- **Penghapusan Empty Catch Blocks (`lib/init.js`)**: Mengganti blok `catch (_) {}` dengan pencatatan peringatan terstruktur (`console.warn`) sesuai standar repository conventions.

---

## [2.7.0] - 2026-09-20

### Added
- **Native Model Context Protocol (MCP) Server (`bin/mcp-server.js` & `lib/mcp.js`)**: Server MCP resmi berbasis protokol JSON-RPC 2.0 (stdio) yang mengekspos 6 tools otonom untuk AI Agent:
  - `laporan_init`: Inisialisasi struktur dokumen akademik (skripsi/makalah) secara terprogram.
  - `laporan_doctor`: Audit kesehatan lingkungan, dependensi, broken images, dan sitasi hilang dalam format JSON.
  - `laporan_stats`: Analisis komprehensif statistik kata, bab, dan estimasi halaman dokumen.
  - `laporan_presets`: Daftar dan inspeksi preset resmi kampus (UI, ITB, UGM, ITS, Unpad, standard 4-4-3-3).
  - `laporan_citations`: Validasi entri BibTeX dan live query pencarian sitasi langsung ke Crossref API.
  - `laporan_build`: Kompilasi dokumen PDF/DOCX langsung dari panggilan tool agen AI.
- **Dukungan Output JSON Utilitas Python**: Penambahan flag `--json` dan argumen direktori target dinamis pada `scripts/report-doctor.py`, `scripts/report-stats.py`, dan `scripts/bundle.py`.
- **Ekspor Programmatic Initialization (`lib/init.js`)**: Mengekspor fungsi `initProject(options)` untuk scaffolding dokumen tanpa interaksi terminal mentah.
- **Integrasi Multi-Host MCP Otomatis (`lib/sync-hosts.js`)**: Perintah `npx laporan-generator sync-hosts` kini otomatis mendaftarkan MCP server `laporan` ke Antigravity (`mcp_config.json`), Claude Desktop/Code (`claude.json`), dan OpenCode (`opencode.jsonc`).
- **Suite Pengujian Integrasi MCP (`tests/test_mcp.js`)**: 6 pengujian integrasi otomatis untuk memvalidasi inisialisasi stdio, schema list, dan eksekusi tools.

### Fixed
- **Resolusi Jalur Eksekusi MCP CLI Lintas Proyek (`laporan`)**: Penambahan fallback `npx -y laporan-generator mcp` pada skrip Bash ketika `bin/mcp-server.js` tidak berada di direktori lokal proyek pengguna.
- **Splatting Parameter Posisi PowerShell (`laporan.ps1`)**: Penambahan akumulator `$extraArgs` yang menyatukan `$SubCommand`, `$Arg1`, `$Arg2`, dan `$RemainingArgs` sehingga flag `--json` diteruskan dengan sempurna ke `Cmd-Doctor` dan `Cmd-Stats`.
- **Terminal Encoding Guard Windows (`scripts/report-doctor.py`)**: Rekonfigurasi stream UTF-8 dengan mode `errors="replace"` pada Windows guna mencegah `UnicodeEncodeError`.
- **Sinkronisasi Versi Seluruh CLI**: Memperbarui seluruh banner CLI (Node.js, Bash, PowerShell) menjadi versi `v2.7.0`.

---

## [2.6.2] - 2026-09-14

### Fixed
- **Deteksi Python Lintas Platform di CLI (`bin/laporan-generator.js`)**: Menambahkan fungsi `getPythonCommand()` yang memeriksa `python` terlebih dahulu pada platform Windows (`win32`) sebelum `python3` guna mencegah bentrok dengan App Execution Alias stub Microsoft Store.
- **Dukungan Terminal Encoding Windows (`scripts/report-stats.py`)**: Merekonfigurasi `sys.stdout` dan `sys.stderr` ke UTF-8 dengan mode `errors="replace"` pada Windows agar karakter visualisasi grafik batang (`■`) tidak memicu `UnicodeEncodeError: 'charmap'`.
- **Ketahanan Fallback Test Suite PowerShell (`laporan.ps1`)**: Memeriksa ketersediaan `test.sh` sebelum memanggil Bash, dan secara cerdas mengalihkan eksekusi ke `validate-preset.py` serta unit test Python `test_scripts.py` saat berkas `test.sh` tidak ada di proyek pengguna.
- **Kompatibilitas Universal Opsi Pandoc (`build.sh` & `laporan.ps1`)**: Mengganti opsi `--syntax-highlighting=none` dengan `--no-highlight` yang didukung secara universal oleh seluruh versi Pandoc (Pandoc 2.x/3.x) dan seluruh runner CI/CD.

### Added
- **Perluasan Unit Test Suite (`scripts/test_scripts.py`)**: Menambahkan kelas uji `TestReportStats` untuk memvalidasi parser statistik dokumen Markdown, meningkatkan total pengujian unit menjadi 16/16 lulus 100%.

---

## [2.6.1] - 2026-09-14

### Fixed
- **Daftar Isi Dinamis DOCX (Word Native TOC Field)**: Perbaikan pembuatan Daftar Isi pada dokumen Microsoft Word (.docx) menggunakan kode bidang OpenXML asli (`w:fldSimple` / `w:instrText TOC \o "1-3" \h \z \u`) sehingga hierarki bab terdaftar rapi pada panel navigasi tanpa teks tumpang tindih.
- **Penomoran Halaman Ganda DOCX**: Perbaikan pemisahan section break OpenXML pada dokumen Word, di mana nomor halaman pada cover disembunyikan otomatis, bagian awal (Kata Pengantar, Daftar Isi, Abstrak) menggunakan angka Romawi kecil (`i, ii, iii...`), dan bab utama (BAB I s.d. BAB V) menggunakan angka Arab (`1, 2, 3...`).
- **Inisialisasi Proyek (`laporan init`)**: Penambahan direktori `scripts/` pada daftar penyalinan berkas agar proyek baru selalu memiliki utilitas `finalize-docx.py`, `docx-pagenum.py`, `report-stats.py`, dan `report-doctor.py`.
- **Distribusi Paket NPM**: Pembaruan array `files` pada `package.json` dan sanitasi `.npmignore` guna memastikan seluruh 109 berkas template dan utilitas terdistribusi secara utuh tanpa berkas cache biner `.pyc`.

### Changed
- **Pembaruan Dokumentasi README**: Penyusunan ulang `README.md` berstandar industri dengan bahasa Indonesia baku, matriks perbandingan perintah CLI lintas platform, dan kepatuhan penuh terhadap zero-emoji policy.

---

## [2.6.0] - 2026-09-13

### Added
- **Multi-Host AI Agent Skills Engine (`.agents/skills/laporan-generator`)**: Memaketkan seluruh engine pembuatan karya ilmiah ke format AI Agent Skill mandiri yang kompatibel dengan Antigravity CLI, Claude Code, dan Grok.
- **Distribusi Instan via `npx` (`bin/laporan-generator.js`)**: Pengguna dapat langsung menjalankan `npx laporan-generator sync-hosts`, `setup`, `init`, `doctor`, dan `build` di direktori mana pun tanpa instalasi manual.
- **Universal Multi-OS Dependency Setup (`scripts/setup-deps.sh` & `setup-deps.ps1`)**:
  - Windows: Pemasangan hening (*silent non-interactive*) untuk Typst, Pandoc, dan ImageMagick via Winget dengan auto PATH refresh serta fallback portable zip tanpa hak administrator.
  - Linux: Deteksi otomatis package manager (`apt`, `pacman`, `dnf`), dukungan Nix Flake (`nix develop`), dan kontainer Docker terisolasi.
  - macOS: Dukungan Homebrew resmi.
- **Perintah Baru pada CLI Bawaan**: Penambahan sub-command `setup` dan `sync-skills` pada `./laporan` (Bash) dan `.\laporan.ps1` (PowerShell).
- **Kategori Uji [T24] pada Test Suite**: Menambah verifikasi integritas paket npm, file eksekutabel bin, `SKILL.md`, dan script installer multi-OS sehingga total pengujian mencapai 101 assertions lulus 100%.

---

## [2.5.0] - 2026-09-07

### Added
- **Native PowerShell Auto-Rebuild Watcher (`laporan.ps1 watch`)**: Kapabilitas live watching untuk pengguna Windows via .NET `System.IO.FileSystemWatcher` yang mendeteksi perubahan bab dan kompilasi otomatis tanpa dependensi eksternal.
- **Panduan Sintaks Akademik Lengkap (`docs/syntax-cheatsheet.md`)**: Cheatsheet komprehensif penulisan sitasi APA, formula matematika Typst/Pandoc, pembuatan tabel multi-kolom, penyisipan gambar ber-caption, dan format catatan kaki.
- **Unit Test Suite Python (`scripts/test_scripts.py`)**: 8 pengujian otomatis terisolasi untuk memvalidasi parser YAML preset dan ekstraksi nomor halaman TOC DOCX.
- **Suite Pengujian [T23] pada `test.sh`**: Peningkatan cakupan uji regresi menjadi 23 test suites dan 96 assertions validasi otomatis lulus 100%.

### Fixed
- **Sanitasi String YAML (`laporan` & `laporan.ps1`)**: Implementasi `yaml_escape` dan `Escape-Yaml` pada wizard interaktif `init` untuk mencegah malformasi struktur file `metadata.yml`.
- **Ekspansi Array Bash (`build.sh`)**: Perbaikan peringatan ShellCheck SC2064 dan SC2086 menggunakan array `INPUT_FILES[@]` dan `PRESET_OPTS[@]` untuk memastikan jalur direktori berspasi ditangani secara aman.
- **Defensive Timeout Subproses DOCX (`scripts/docx-pagenum.py`)**: Penambahan batas waktu eksekusi (15 detik untuk `pdfinfo`/`pdftotext`, 45 detik untuk `soffice`) guna mencegah proses kompilasi macet (*hang*).
- **Hardening Parser Preset YAML (`scripts/validate-preset.py`)**: Integrasi pustaka PyYAML dengan fallback string parser dan penanganan exception yang terisolasi.

---

## [2.4.0] - 2026-09-03

### Added
- **Generalisasi Universal Karya Ilmiah (`prompt.md` & `template.typ`)**: Dukungan resmi untuk Makalah Akademik, Laporan Proyek, Laporan Magang / PKL, Tugas Akhir / Skripsi, dan Artikel Jurnal IMRAD.
- **Protokol Wawancara Interaktif 3 Tahap (`prompt.md`)**: Panduan dialog wajib AI Agent untuk menanyakan jenis karya tulis dan mengonfirmasi susunan halaman (Cover, Pengesahan, Abstrak, Kata Pengantar, Daftar Isi, Gambar/Tabel, Lampiran) sebelum berkas dibuat.
- **CLI Analytics & Health Audit Tooling (`./laporan` & `laporan.ps1`)**:
  - `stats`: Analisis komprehensif jumlah kata, halaman, bab, tabel, gambar, persamaan matematika, sitasi, durasi membaca, dan grafik distribusi kata.
  - `doctor`: Audit otomatis broken image links, sitasi rusak di `.bib`, heading numbering anti-patterns, dan box-drawing characters (Skor Kesehatan 100/100).
  - `bundle`: Pengemasan laporan PDF, DOCX, dan sumber Markdown ke dalam berkas zip rilis (`dist/Laporan-Akademik-Lengkap.zip`).
- **Dukungan Halaman Abstrak Dwibahasa & Lembar Pengesahan**: Halaman khusus terpisah unnumbered untuk Abstrak (Bahasa Indonesia) + Kata Kunci dan Abstract (Bahasa Inggris) + Keywords, serta rendering otomatis lembar tanda tangan pengesahan.
- **Daftar Gambar & Daftar Tabel Otomatis**: Query dinamis berbasis `#context` Typst yang otomatis menyisipkan DAFTAR GAMBAR dan DAFTAR TABEL jika dokumen memuat media/tabel.
- **Kategori Uji [T21] & [T22] pada Test Suite**: Ekspansi suite pengujian otomatis menjadi 22 kategori dan 91 assertions lulus 100%.

### Fixed
- **Perbaikan Kritis Spasi Awalan Bab (`template.typ` & `docx.lua`)**: Menambahkan smart guard string prefix pada template Typst dan filter Lua DOCX sehingga teks tidak lagi rapat (`BABI PENDAHULUAN` diperbaiki menjadi `BAB I PENDAHULUAN`).
- **Dukungan Awalan Bab Kosong**: Menjamin format artikel ilmiah/makalah tanpa awalan "BAB" (`heading_chapter_prefix: ""`) tidak menghasilkan spasi kosong di awal nomor bab.
- **Perbaikan Git Hook Pre-Commit**: Menghapus dependensi usang pdflatex dan template.latex lama, menyelaraskannya dengan Typst, reference.docx, dan docx.lua.
- **Deteksi Bab Dinamis `sort -V` (`build.sh`)**: Mengganti globbing statis dengan natural sort dinamis tanpa batas bab.
- **Pembersihan Residu Era LaTeX**: Menghapus sisa komentar dan dead code LaTeX pada `cover.md`, `CONTRIBUTING.md`, dan `docs/metadata-schema.md`.

---

## [2.3.0] - 2026-08-27

### Added
- **Windows Native PowerShell CLI Helper (`laporan.ps1`)**: Memungkinkan pengguna Windows tanpa WSL/Git Bash untuk menjalankan perintah `.\laporan.ps1 build`, `init`, `preset list/show/apply`, `check`, dan `view` langsung dari PowerShell.
- **Standarisasi Referensi Akademik Valid (`references.bib`)**: Pembaruan menyeluruh basis data pustaka dengan sumber ilmiah dan standar internasional terverifikasi (Typst, Pandoc, Pandoc Lua Filters, CommonMark, ImageMagick, GNU Bash, Nix Flakes, Docker Containers, APA 7th Edition, ISO/IEC OpenXML, The TeXbook, dan LaTeX).
- **Pengujian PowerShell Helper pada Test Suite**: Penambahan verifikasi ketersediaan `laporan.ps1` pada test suite otomatis (`test.sh`).

### Changed
- **Sinkronisasi Total Konten Dokumen Bawaan (`chapters/bab1-5.md`)**:
  - Memodernisasi seluruh bab 1 s/d 5 agar mencerminkan arsitektur terkini (Typst engine, Lua AST filters, multi-pass OpenXML partitioning, Nix hermetic builds).
  - Menghapus artefak sintaks lama dari era LaTeX v1.0.
  - Memastikan seluruh sitasi terhubung ke entri BibTeX valid format APA Edisi ke-7.
- **Pembaruan `metadata.yml`**: Judul dan abstrak disesuaikan dengan arsitektur multi-engine modern.

---

## [2.2.0] - 2026-08-21

### Added
- **CLI Helper Terpadu (`./laporan`)**: Script CLI ramah pemula dengan perintah `./laporan init` (wizard konfigurasi interaktif), `./laporan build` (kompilasi PDF + DOCX sekaligus), `./laporan check` (audit dependensi & berkas), dan `./laporan test`.
- **Dukungan Preset Margin Fleksibel (`docs/campus-guide.md`)**: Dukungan konfigurasi preset margin `standard` (2.5/2.5/2/3 cm) dan `skripsi-4433` (4/4/3/3 cm) di `template.typ` dan `metadata.yml`.
- **Auto-injeksi nomor halaman Daftar Isi DOCX (`scripts/docx-pagenum.py`)**: Skrip dua tahap yang merender DOCX di background dan menyuntikkan nomor halaman aktual ke entri `PAGEREF` TOC sehingga tidak perlu update field manual di Word.
- **Multi-section document partitioning (`scripts/finalize-docx.py`)**: Pengaturan 3 `sectPr` Word terpisah (Cover tanpa nomor, Front Matter bernomor romawi `i`, `ii`, dan BAB I restart otomatis ke angka Arab `1`, `2`, `3`).
- **Peningkatan Test Suite ke 58 Assertions**: 17 kategori pengujian mendalam mencakup validasi footer, penomoran romawi, decimal restart, spasi BAB 2 baris, preset margin, dan CLI helper.

### Changed
- **Standarisasi Tipografi & Paritas Visual**:
  - Judul BAB: 14pt Bold, spasi setelah judul 2 baris penuh (`w:after="720"` / `bottom: 1.8em`).
  - Sub-bab & Sub-sub-bab: 12pt Bold, jarak vertikal ke paragraf dibuat rapat dan proporsional.
  - Isi Teks & Paragraf: 12pt Regular, 1.5 line spacing (`line="360"` / `leading: 0.75em`), 1.25 cm first-line indent.
  - Tabel: Style `Compact` 12pt, padding sel bersih, tanpa indentasi pertama, border 0.5pt abu-abu.
  - Blok Kode: Style `SourceCode` 9pt `DejaVu Sans Mono`, rata kiri.
  - Daftar Isi: Panjang terkontrol presisi 1 halaman penuh.
  - Daftar Pustaka: Auto hanging-indent 1.25 cm di PDF & DOCX.

---

## [2.1.0] - 2026-08-20

### Added
- **Export DOCX profesional**: `make docx` kini memakai `reference.docx` (template gaya Word) dan `docx.lua` (filter Lua). Hasil: halaman A4, margin 2/3/2.5/2.5 cm, Times New Roman 12pt justify spasi 1.5, Heading 1 (judul BAB) 14pt bold rata tengah, Heading 2/3 12pt bold rata kiri, penomoran `BAB I`/`1.1.`/`1.1.1` otomatis, field DAFTAR ISI Word (`TOC \o "1-3"`), dan KATA PENGANTAR tanpa nomor.
- **Cover DOCX meniru cover PDF**: logo, judul seimbang (tanpa kata sendirian, `balance_title` DP), subjudul, mata kuliah, dosen pengampu, daftar penulis (nama + NIM), dan institusi (fakultas/kampus/tahun) memakai style khusus `CoverImage`, `CoverTitle`, `CoverSubtitle`, `CoverLine`, `CoverInstitution`; title block bawaan pandoc dinonaktifkan.
- **`scripts/make-reference-docx.py`**: Skrip untuk meregenerasi `reference.docx` dari reference bawaan pandoc (`make reference-docx`).
- **Test T16**: Validasi DOCX export (penomoran BAB, KATA PENGANTAR tanpa nomor, field TOC, Times New Roman, ukuran A4, Heading 14pt, cover logo + style cover + title block hilang) -- total 43 assertions.
- Dependensi `unzip` di flake.nix, Dockerfile, dan CI untuk inspeksi DOCX.

### Changed
- **Format heading PDF mengikuti pedoman kampus**: Judul BAB kini dua baris (`BAB II` di baris pertama, judul kapital di baris kedua), 14pt bold, rata tengah; sub-bab `1.1.` (titik di akhir) 12pt bold bernomor di body; DAFTAR ISI terstruktur (judul bold 14pt, dot leaders, indent sub-bab & sub-sub-bab, spasi antar bab) tetap satu baris.
- **Judul sampul seimbang tanpa kata sendirian**: `balance-lines` (dynamic programming) membagi judul menjadi maksimal 4 baris berbentuk piramida, contoh: `SISTEM INFORMASI PEMESANAN / KANTIN SEKOLAH BERBASIS WEB / MENGGUNAKAN REACT DAN / NODE.JS`.
- **Judul sampul & info institusi 14pt kapital penuh** (`LAPORAN DOKUMENTASI PIPELINE`), fakultas/kampus/tahun di-uppercase otomatis.
- `make docx` kini menyertakan `cover.md` (KATA PENGANTAR + field DAFTAR ISI Word).

---

## [2.0.0] - 2026-08-20

### Changed
- **Engine PDF berpindah dari LaTeX ke Typst**: Pipeline utama kini memakai `--pdf-engine=typst` dengan template baru `template.typ`, menggantikan `template.latex` (disimpan sebagai arsip legacy dan tidak lagi dipakai pipeline utama).
- **Penomoran bab otomatis** (`BAB I`, `BAB II`, dst; sub-bab `1.1`, `1.1.1`) kini ditangani sepenuhnya oleh Typst via `set heading(numbering: ...)`.
- **Dependensi jauh lebih ringan**: Hapus seluruh paket TeX Live (~3.5 GB) dari Dockerfile, flake.nix, dan CI. Sekarang cukup binary Typst (~25 MB) + Pandoc + ImageMagick.
- **Dokumentasi di-update**: `README.md`, `docs/template-guide.md` (arsitektur `template.typ`), dan `docs/troubleshooting.md` (isu font Typst & sintaks raw).

### Removed
- `fmtutil-sys --all` dari Dockerfile dan CI workflows (khusus TeX Live).
- Tes `template.latex` (documentclass, pmboxdraw, \sloppy, \pandocbounded) diganti dengan pemeriksaan spesifik Typst.

---

## [1.2.0] - 2026-07-25

### Added
- **Release Automation Workflow**: Tambahan `.github/workflows/release.yml` untuk automated release ketika ada git tag push
- **Remove All Emojis**: Menghapus semua emoji dari dokumentasi untuk tone yang lebih profesional dan akademik-appropriate
- **Structured Case Study Examples**: Reorganisasi `examples/` menjadi 3 folder terstruktur:
  - `01-Web-App/` — Laporan aplikasi React + Node.js
  - `02-Machine-Learning/` — Laporan CNN image classification dengan PyTorch
  - `03-IoT-Project/` — Laporan smart home monitoring dengan ESP32
- **Standardized Test Output**: Update `test.sh` untuk menggunakan indicator output bersih ([OK] / [FAIL] / [ERROR])
- **GitHub Discussions**: Enable Discussions untuk community Q&A, showcase, dan feature requests
- **GitHub Stats Badges**: Tambah badges untuk Stars, Forks, Issues, dan Last Commit di README

### Improved
- Documentation consistency across all files (no emojis, professional tone)
- Release automation dengan auto-build example PDF on tag push
- Test output clarity dan debugging experience
- README header dengan stats badges untuk professional appearance

---

## [1.1.0] - 2026-07-25

### Added
- **Peningkatan Dokumen Modular**: Menambahkan `GETTING-STARTED.md`, `CONTRIBUTING.md`, dan folder `docs/` (`metadata-schema.md`, `template-guide.md`, `troubleshooting.md`).
- **Deep PDF Testing (T14 & T15)**: Pengujian ekstraksi teks PDF (`pdftotext`) dan penanganan makro Pandoc 3.x di `test.sh`.
- **Target Makefile Baru**: Target `make init` untuk setup Git pre-commit hook otomatis dan `make view` untuk membuka PDF di viewer.
- **Support Macro `\pandocbounded`**: Penanganan kompatibilitas gambar otomatis untuk Pandoc 3.x pada `template.latex`.
- **Informative Error Messages**: Peningkatan penanganan dan konteks kesalahan pada `build.sh`.
- **GitHub Issue & PR Templates**: Menambahkan `.github/ISSUE_TEMPLATE/` dan `.github/PULL_REQUEST_TEMPLATE.md`.
- **Automated Examples Script**: Menambahkan `examples/generate_examples.sh` untuk membuat sampel PDF bagi studi kasus Web, ML, dan IoT.

### Fixed
- Memperbaiki pengolahan gambar PNG agar mendukung pemrosesan *alpha channel* secara rekursif hingga *subfolder* gambar.
- Memperbaiki target `make clean` di `Makefile` agar menghapus artifact `.docx` dan `.html`.

---

## [1.0.0] - 2026-07-24

### Added
- Rilis perdana Laporan Generator akademik berbasis Pandoc, LaTeX, dan Docker.
- Dukungan 3 metode kompilasi (AI Agent, Manual CLI, Docker Compose).
- Integrasi APA Citation Style (`apa.csl`) & BibTeX (`references.bib`).
- Pengujian otomatis 25 assertions (`test.sh`).
- Workflow CI/CD GitHub Actions dan Git Pre-commit Hooks.
