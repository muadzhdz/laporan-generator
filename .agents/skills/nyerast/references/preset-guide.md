# Institutional & Regional Preset Guide

Nyerast ships **18 starter presets** (`presets/*.yml`) covering international academic standards (`lang: "en"`) and Indonesian university/journal conventions (`lang: "id"`).

Because formatting policies vary by faculty, department, and academic year, treat every preset as a verified starting point and confirm final submission rules against your department's or publisher's latest stylesheet.

---

## 1. Using Presets

Select a preset during initialization or in `metadata.yml`:

```sh
nyerast init my-thesis --preset thesis
```

Or manage presets inside an existing workspace:

```sh
nyerast preset list                  # List all 18 presets
nyerast preset show thesis           # Inspect margins, font, heading, and cover rules
nyerast preset apply ui-skripsi      # Write preset: "ui-skripsi" into metadata.yml
nyerast preset diff thesis itb-ta    # Compare two presets side by side
nyerast preset validate              # Validate all preset YAML files
```

```yaml
# metadata.yml
preset: "thesis"
```

> **Backward compatibility**: Legacy `margin_preset: "skripsi-4433"` or `margin_preset: "standard"` keys remain supported.

---

## 2. Global English Presets (`lang: "en"`)

All global presets inherit `locales/doc/en.yml` (`CHAPTER I`, `TABLE OF CONTENTS`, `REFERENCES`, `Figure`, `Table`).

| Preset ID | Style / Use Case | Margins (T / B / L / R) | Mode & Citations | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `standard` | Modern Academic Standard | 2.0 / 3.0 / 2.5 / 2.5 cm | `thesis`, APA | Clean default for technical reports and coursework |
| `academic-standard` | International 1-inch Report | 2.54 / 2.54 / 2.54 / 2.54 cm | `thesis`, APA | Standard 1-inch margins, Arabic chapters (`CHAPTER 1`) |
| `thesis` | Global Thesis & Dissertation | 2.54 / 2.54 / 3.81 / 2.54 cm | `thesis`, APA | 1.5-inch left binding margin, Roman chapters (`CHAPTER I`) |
| `ieee-paper` | IEEE Research Paper (IMRaD) | 1.9 / 2.54 / 1.9 / 1.9 cm | `journal`, IEEE | Page-1 article header, 10pt compact layout, no cover/TOC |
| `apa7-paper` | APA 7th Edition Manuscript | 2.54 / 2.54 / 2.54 / 2.54 cm | `thesis`, APA | 1-inch margins, double-spaced leading (`1.0em`), 0.5-inch indent |

---

## 3. Indonesian Regional Presets (`lang: "id"`)

All 13 Indonesian presets automatically set `lang: "id"` (`locales/doc/id.yml`: `BAB I`, `DAFTAR ISI`, `DAFTAR PUSTAKA`, `Gambar`, `Tabel`). See [Preset Sources & Verification Ledger](preset-sources.md) for official guideline URLs and verification status.

| Preset ID | Institution / Format | Margins (T / B / L / R) | Notes |
| :--- | :--- | :--- | :--- |
| `skripsi-4433` | Traditional 4-4-3-3 Thesis | 4.0 / 3.0 / 4.0 / 3.0 cm | Generic Indonesian hardcover binding convention |
| `ui-skripsi` | Universitas Indonesia (UI) | 3.0 / 3.0 / 4.0 / 3.0 cm | Audited against UI technical guide (`4cm` left, `3cm` top/right/bottom) |
| `itb-ta` | Institut Teknologi Bandung (ITB) | 4.0 / 3.0 / 4.0 / 3.0 cm | Audited flagship starter; minimalist cover hides lecturer block |
| `ugm-skripsi` | Universitas Gadjah Mada (UGM) | 4.0 / 3.0 / 4.0 / 3.0 cm | Audited against DTSL FT UGM; check faculty-specific variations |
| `its-skripsi` | Institut Teknologi Sepuluh Nopember (ITS) | 3.0 / 2.5 / 3.0 / 2.0 cm | Audited against SK Rektor ITS (`3/2.5/3/2 cm`) |
| `ipb-ppki` | IPB University (PPKI Ed. 4) | 3.0 / 3.0 / 4.0 / 3.0 cm | Audited against PPKI Ed. 4 (no trailing sub-heading dot; check new PPTA for 2026/2027 cohorts) |
| `unpad-skripsi` | Universitas Padjadjaran (UNPAD) | 4.0 / 3.0 / 4.0 / 3.0 cm | Starter preset; confirm against latest faculty handbook |
| `ub-skripsi` | Universitas Brawijaya (UB) | 4.0 / 3.0 / 4.0 / 3.0 cm | Starter preset; confirm against latest faculty handbook |
| `undip-skripsi` | Universitas Diponegoro (UNDIP) | 4.0 / 3.0 / 4.0 / 3.0 cm | Starter preset; confirm against latest faculty handbook |
| `unair-skripsi` | Universitas Airlangga (UNAIR) | 4.0 / 3.0 / 4.0 / 3.0 cm | Starter preset; confirm against latest faculty handbook |
| `telkom-ta` | Telkom University (Tel-U) | 3.0 / 3.0 / 4.0 / 3.0 cm | Starter preset; confirm against study-program handbook |
| `jurnal-uajy` | Jurnal Buana Informatika (UAJY) | 3.0 / 3.0 / 3.0 / 3.0 cm | Journal mode (`doc_type: "journal"`), 11pt, IEEE citations |
| `jurnal-standar` | Indonesian Journal / SINTA Starter | 3.0 / 3.0 / 3.0 / 3.0 cm | Generic Indonesian IMRaD article (IEEE/APA, no cover/TOC) |

---

## 4. Configuration Examples

### Global Thesis (`thesis`)
```yaml
title: "Deterministic Multi-Format Academic Publishing with Markdown and Typst"
subtitle: "Master's Thesis in Computer Science"
author:
  - name: "Elena Vance"
    nim: "CS-2026-0412"
lecturer: "Prof. Marcus Thorne, Ph.D."
lecturer_label: "Thesis Supervisor:"
institution: "Northbridge Institute of Technology"
faculty: "School of Computing"
department: "Computer Science"
city: "Edinburgh"
year: "2026"
preset: "thesis"
lang: "en"
```

### IEEE Research Paper (`ieee-paper`)
```yaml
title: "Single-Source Academic Publishing: Typst and OpenXML Parity"
doc_type: "journal"
preset: "ieee-paper"
lang: "en"
author:
  - name: "Elena Vance"
    affiliation: "School of Computing, Northbridge Institute of Technology"
    email: "e.vance@northbridge.example.edu"
institution: "Northbridge Institute of Technology"
year: "2026"
abstract_en: |
  Concise 150-250 word abstract summarizing problem, method, and key measurements.
keywords_en: ["IEEE", "Pandoc", "Typst", "OpenXML"]
```

### Indonesian Regional Thesis (`ui-skripsi`)
```yaml
title: "IMPLEMENTASI SISTEM DETEKSI ANOMALI JARINGAN BERBASIS PEMBELAJARAN MESIN"
subtitle: "SKRIPSI"
author:
  - name: "Nama Mahasiswa"
    nim: "2106012345"
lecturer: "Dr. Ir. Dosen Pembimbing, M.T."
institution: "UNIVERSITAS INDONESIA"
faculty: "FAKULTAS ILMU KOMPUTER"
year: "2026"
preset: "ui-skripsi"
output_name: "Skripsi"
```

---

## 5. Replacing the Institution Logo

Place your institution logo at the root of your workspace as `logo.jpg`:

```sh
cp /path/to/university-logo.jpg logo.jpg
```

The cover renderer scales it automatically according to `cover_logo_width` in the active preset.

---

## 6. Auto-Scanning a Guideline PDF (`preset scan`)

If your university or journal is not listed, extract draft formatting parameters directly from an official guideline PDF:

```sh
nyerast preset scan /path/to/thesis-guidelines.pdf --preset-id my-university --name "My University" --apply
```

The scanner extracts margin geometry, font size, spacing hints, and heading conventions into `presets/<preset-id>.yml`, then validates the generated YAML with `nyerast preset validate`. Review and adjust the output against the primary guideline PDF before submission.

For manual preset authoring, see [Preset Schema Specification](preset-schema.md).
