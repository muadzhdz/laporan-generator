# Preset Sources & Verification Ledger

Every preset in `presets/*.yml` is a starter formatting configuration. A cited guideline link establishes origin and scope; **always verify final faculty, department, or journal rules** before submitting a camera-ready document.

---

## Global English Presets (`lang: "en"`)

| Preset | Basis / Reference | Scope | Verification Status |
| :--- | :--- | :--- | :--- |
| `standard` | Nyerast project default | General technical reports and academic coursework | **Verified baseline** (project default; not institution-specific) |
| `academic-standard` | International 1-inch (2.54 cm) report convention | General international academic & engineering reports | **Verified baseline** (1-inch margins, 12pt, 1.5 spacing, Arabic chapters; regression-tested) |
| `thesis` | Common graduate binding convention (1.5 in left, 1 in T/R/B) | International theses and dissertations | **Verified baseline** (`3.81cm` left binding margin, Roman chapters, APA; compiled in `examples/04-Global-Thesis-EN`) |
| `ieee-paper` | [IEEE Author Center — Conference/Journal Guidelines](https://journals.ieeeauthorcenter.ieee.org/) | Single-column IEEE IMRaD drafting & review manuscripts | **Verified starter** (10pt, compact margins, IEEE numeric CSL; compiled in `examples/05-IEEE-Paper-EN`; use publisher LaTeX/Word class for two-column camera-ready print) |
| `apa7-paper` | [APA Style 7th Edition Format Guidelines](https://apastyle.apa.org/style-grammar-guidelines/paper-format) | Student & research APA 7th Edition manuscripts | **Verified baseline** (1-inch margins, 12pt, double-spaced leading, 0.5-inch indent, APA CSL; regression-tested) |

---

## Indonesian Regional Presets (`lang: "id"`)

| Preset | Traceable Primary Source | Source Scope | Verification Status |
| :--- | :--- | :--- | :--- |
| `skripsi-4433` | Common Indonesian 4-4-3-3 binding convention | Generic thesis hardcover format | **Starter baseline** (not tied to a single university decree) |
| `ui-skripsi` | [Pedoman Teknis Penulisan Tugas Akhir Mahasiswa UI](https://pascakomunikasi.fisip.ui.ac.id/pedoman-teknis-penulisan-tugas-akhir-mahasiswa/) (SK Rektor UI & 2025 revision) | University-wide UI baseline; faculties may add citation/section rules | **Audited & regression-locked (2026-12-23)**: left `4cm`, top/right/bottom `3cm`, 12pt, 1.5 spacing, `BAB ` Roman, sub-dot `true`, lecturer shown |
| `itb-ta` | [Pedoman Penulisan Tugas Akhir ITB](https://multisite.itb.ac.id/metallurgy/wp-content/uploads/sites/123/2016/06/Persyaratan-dan-Ketentuan-Tugas-Akhir-Seminar-dan-Sidang-MG.pdf) & ITB faculty guidelines | ITB undergraduate/graduate TA baseline (check school/prodi top-margin supplements: `3cm` vs `4cm`) | **Audited & regression-locked (2026-12-23)**: left `4cm`, top `4cm`, right/bottom `3cm`, 12pt, 1.5 spacing, minimalist cover (`cover_show_lecturer: false`) |
| `ugm-skripsi` | [Pedoman Penulisan DTSL FT UGM (2023)](https://tsipil.ugm.ac.id/wp-content/uploads/sites/4/2023/02/Pedoman-Penulisan-DTSL_2023_v1-Final.pdf) | Faculty of Engineering / DTSL UGM (note: other UGM faculties may use 3–3.5 cm variants) | **Audited & regression-locked (2026-12-23)**: `4cm` top/left, `3cm` bottom/right, 12pt, 1.5 spacing, `BAB ` Roman, lecturer shown |
| `its-skripsi` | [Pedoman TA Sarjana & Sarjana Terapan ITS](https://www.its.ac.id/pendidikan/2022/03/24/pedoman-penyusunan-laporan-tugas-proyek-akhir-program-sarjana-dan-sarjana-terapan/) (SK Rektor 280/IT2/T/HK.00.01/2022) | University-wide ITS undergraduate & applied bachelor guidelines | **Audited & regression-locked (2026-12-23)**: top `3cm`, bottom `2.5cm`, left `3cm`, right `2cm`, 12pt, 1.5 spacing, `BAB ` Roman |
| `ipb-ppki` | [PPKI IPB Edisi 4](https://simak.ipb.ac.id/Foto/Panduan/Dokumen_38.pdf) & [Info PPTA IPB](https://panduan.ipb.ac.id/panduan-ppta/) | PPKI Edition 4 (transition cohorts; cohorts entering under PPTA 2026/2027 must check the new PPTA guide) | **Audited & regression-locked (2026-12-23)**: left `4cm`, top/right/bottom `3cm`, 12pt, `1.0cm` indent, `heading_sub_dot: false`, `cover_show_lecturer: false` |
| `unpad-skripsi` | [Pedoman Skripsi Prodi Ilmu Komunikasi Unpad (2020)](https://ilkom.psdku.unpad.ac.id/wp-content/uploads/2026/04/Buku-Pedoman-Skripsi-Prodi-Ilkom_18122020.pdf) | Communication Science program, 2020 edition | Starter; confirm against latest faculty handbook |
| `ub-skripsi` | [Pedoman Tugas Akhir FIA UB (2024)](https://fia.ub.ac.id/en/pendidikan/pedoman-skripsi/) | Faculty of Administrative Sciences, UB | Starter; confirm against other UB faculties |
| `undip-skripsi` | [Pedoman Penulisan Skripsi FPIK UNDIP (2026)](https://kelautan.undip.ac.id/direktori-v2/) | FPIK UNDIP | Starter; confirm against other UNDIP faculties |
| `unair-skripsi` | [Panduan Skripsi FST UNAIR (Rev. 2022)](https://fst.unair.ac.id/wp-content/uploads/2024/05/Panduan-Skripsi-FST-UNAIR_2022-REVISI.pdf) | Faculty of Science and Technology, UNAIR | Starter; confirm against other UNAIR faculties |
| `telkom-ta` | [Panduan TA Informatika Telkom University Purwokerto (Apr 2026)](https://bif-pwt.telkomuniversity.ac.id/wp-content/uploads/2026/04/KK-Sosialisasi-Panduan-TA-Update-April-2026.pdf) | Informatics, Tel-U Purwokerto | Starter; confirm against other Tel-U campuses/programs |
| `jurnal-uajy` | [Author Guidelines — Jurnal Buana Informatika (UAJY)](https://ojs.uajy.ac.id/index.php/jbi/Author-Guidelines) | JBI (requires IEEE citation style & current journal template) | Starter; compiled in `examples/03-Jurnal-UAJY-IEEE` |
| `jurnal-standar` | Generic Indonesian IMRaD journal starter | Generic SINTA/national article layout | Starter; match destination journal stylesheet |

---

## Promoting a Preset to Audited Status

To promote a starter preset to **Audited & regression-locked**:
1. Provide a live official guideline URL, covered academic unit, publication year, and audit date.
2. Map margins, font, line spacing, indent, heading numbering, and cover visibility explicitly to the source document.
3. Add a regression test in `scripts/test_scripts.py` locking those values against accidental drift.
