# HASIL DAN PEMBAHASAN

## Struktur Berkas dan Implementasi Sistem

Implementasi pipeline **Nyerast** memisahkan berkas konten penulis dari orkestrasi mesin kompilasi sehingga proyek tetap ringkas dan konsisten lintas sistem operasi (Linux, macOS, dan Windows):

```
my-thesis/
|-- metadata.yml             # Konfigurasi judul, penulis, dosen, institusi, preset, lang, output_name
|-- cover.md                 # Kata pengantar & transisi front matter terlokalisasi
|-- chapters/                # Konten naskah modular (bab1-pendahuluan.md s/d bab5-penutup.md)
|-- references.bib           # Basis data daftar pustaka (format BibTeX)
\-- logo.jpg                 # Logo resmi institusi pada halaman sampul
```

Seluruh mesin kompilasi inti (`lib/build.js`, `lib/preset.js`, `lib/mcp.js`), paket lokalisasi (`locales/doc/en.yml`, `locales/doc/id.yml`), 18 preset akademik (`presets/*.yml`), template Typst/Lua (`templates/default/`), serta utilitas Python standar (`scripts/*.py`) dikelola terpusat oleh paket CLI `nyerast`.

## Evaluasi Hasil Keluaran Dokumen PDF (Typst Engine)

Kompilasi dokumen PDF melalui `nyerast pdf` atau `nyerast build` menghasilkan keluaran tipografi deterministik (`Document.pdf` atau sesuai `output_name`):

1. **Struktur Penomoran Bab Dua Baris** --- Sesuai dengan pedoman penulisan karya ilmiah di Indonesia, preset regional (`lang: "id"`) merender judul bab level 1 dalam dua baris simetris: baris pertama berisi prefix angka Romawi tebal (contoh: `BAB I`), dan baris kedua berisi judul bab dalam huruf kapital tebal 14pt (contoh: `PENDAHULUAN`).
2. **Kerapian Spasi dan Indentasi Paragraf** --- Teks isi menggunakan font Libertinus Serif 12pt dengan spasi baris 1.5 (`leading: 0.75em`) dan perataan rata kanan-kiri (*justified*). Baris pertama setiap alinea diindentasi sebesar 1.25 cm.
3. **Penyusunan Tabel dan Gambar yang Bersih** --- Seluruh gambar diposisikan di tengah halaman dengan keterangan caption otomatis (`Gambar 1.1: ...`). Tabel akademik memakai garis horizontal tipis tanpa border vertikal berlebih.
4. **Sitasi Otomatis Format APA dan IEEE** --- Pengutipan dalam teks seperti `(Mädje & Haug, 2024)` ditautkan otomatis ke bagian `DAFTAR PUSTAKA` di akhir dokumen dengan penataan *hanging indent*.

## Evaluasi Hasil Keluaran Dokumen Word (DOCX Multi-Pass)

Dokumen Microsoft Word (`Document.docx`) yang dihasilkan melalui Pandoc, filter Lua (`docx.lua`), dan post-processor `xml.etree.ElementTree` (`scripts/finalize-docx.py`) mempertahankan paritas tata letak terhadap versi PDF:

1. **Pemisahan Seksi dan Penomoran Halaman** --- Sampul depan tampil tanpa nomor halaman, bagian `KATA PENGANTAR` dan `DAFTAR ISI` memakai angka Romawi kecil (*i, ii*), dan penomoran di-reset ke angka Arab (*1, 2, 3...*) tepat pada `BAB I`.
2. **Daftar Isi Otomatis Terhubung (Hyperlinked TOC)** --- Entri Daftar Isi memiliki *hyperlink internal* serta nilai cache halaman aktual yang disuntikkan satu lintasan oleh `scripts/docx-pagenum.py`.
3. **Integritas Namespace OpenXML** --- Mutasi struktur XML melalui AST `ElementTree` menjaga seluruh deklarasi `xmlns:*` dan atribut `mc:Ignorable` tanpa penulisan ulang berbasis regex.

## Analisis Komparasi Kinerja dan Efisiensi

Tabel berikut membandingkan pipeline **Nyerast (Typst + OpenXML)**, pipeline **LaTeX Tradisional**, dan penyusunan manual menggunakan **Microsoft Word**:

| Parameter Evaluasi | Nyerast (Typst + OpenXML) | LaTeX Tradisional | Microsoft Word Manual |
|:---|:---|:---|:---|
| **Waktu Kompilasi Dokumen** | **< 1.0 detik** | 10 -- 30 detik | Tidak ada (Manual) |
| **Ukuran Toolchain / Instalasi** | **~25 MB** (Binary Typst) | ~4.5 GB (TeX Live) | ~2.5 GB (MS Office) |
| **Dukungan Version Control (Git)** | **Sangat Baik** (Plain Text) | Sangat Baik (Plain Text) | Sangat Buruk (Binary DOCX) |
| **Keluaran Format Ganda** | **PDF & DOCX Sinkron** | Hanya PDF | Hanya DOCX |
| **Penanganan Layout Drift** | **Deterministik & Otomatis** | Deterministik | Sering Bergeser Manual |
| **Konfigurasi Format Kampus** | **1 Baris YAML Preset** | Modifikasi .cls/macro | Setting Style GUI Manual |
| **Integrasi AI Agent** | **Native MCP & `docs/prompt.md`** | Kustom / Manual | Terbatas |

## Hasil Pengujian Otomatis (Automated Verification Suite)

Verifikasi lintas lapisan dilakukan melalui unit test Python (`scripts/test_scripts.py`), validator 18 preset (`scripts/validate-preset.py --all`), suite mesin Node.js (`tests/test_engine.js`), pengujian server MCP (`tests/test_mcp.js`), serta kompilasi end-to-end 5 proyek contoh (`examples/build_examples.sh`):

```
=== Nyerast Verification Summary ===

[Unit Python]   scripts/test_scripts.py               [OK] All unit & regression tests passed
[Preset Lint]   scripts/validate-preset.py --all      [OK] 18/18 presets valid (5 EN + 13 ID)
[Node Engine]   tests/test_engine.js                  [OK] Build, init, preset, sync-hosts passed
[MCP Server]    tests/test_mcp.js                     [OK] 9 tools + resources + prompts passed
[E2E Samples]   examples/build_examples.sh            [OK] 5/5 EN + ID PDF & DOCX verified
[Integration]   ./test.sh                             [OK] Full Linux / Nix suite passed
```

Seluruh rangkaian pengujian otomatis lulus tanpa galat, menunjukkan konsistensi lintas platform pada Linux, macOS, dan Windows sekaligus menjaga integritas sitasi, tata letak, dan lokalisasi dokumen.
