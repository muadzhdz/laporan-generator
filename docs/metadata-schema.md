# Metadata Schema Specification (`metadata.yml`)

`metadata.yml` controls document identity, layout preset, output language, output filename, citation style, and opt-in front-matter components across **Typst (PDF)** and **Pandoc/OpenXML (DOCX)**. Machine-readable validation and editor autocompletion are backed by [docs/metadata.schema.json](metadata.schema.json).

---

## Complete Example

```yaml
---
title: "Deterministic Multi-Format Academic Publishing with Markdown, Pandoc, and Typst"
subtitle: "Master's Thesis in Computer Science"
author:
  - name: "Elena Vance"
    nim: "CS-2026-0412"
  - name: "Liam Chen"
    nim: "CS-2026-0419"
lecturer: "Prof. Marcus Thorne, Ph.D."
lecturer_label: "Thesis Supervisor:"
course: "Graduate Research Thesis"
institution: "Northbridge Institute of Technology"
faculty: "School of Computing"
department: "Computer Science"
city: "Edinburgh"
year: "2026"
date: "October 2026"
preset: "thesis"
lang: "en"
output_name: "Document"
list_of_figures: false
list_of_tables: false

# Opt-in Approval Sheet (uncomment only when required):
# approval:
#   city: "Edinburgh"
#   date: "20 October 2026"
#   supervisors:
#     - name: "Prof. Marcus Thorne, Ph.D."
#       nip: "FAC-19750101"
#       role: "Primary Supervisor"
#   dean:
#     name: "Prof. Claire Bennett, D.Sc."
#     nip: "FAC-19680303"
#     role: "Dean of Computing"

# Opt-in Abstracts (uncomment only when required):
# abstract_en: |
#   Concise English abstract (150-250 words)...
# keywords_en: ["Academic Publishing", "Pandoc", "Typst", "OpenXML"]
# abstract_id: |
#   Optional Indonesian abstract for bilingual theses...
# keywords_id: ["Penerbitan Akademik", "Pandoc", "Typst"]
...
```

---

## Field Reference

| Field | Type | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `title` | String | **Yes** | — | Primary document title (rendered on cover or page-1 journal header). |
| `subtitle` | String | No | — | Optional subtitle or document category. |
| `author` | Array of Objects | **Yes** | — | One or more authors (`minItems: 1`). |
| `author[].name` | String | **Yes** | — | Author full name. |
| `author[].nim` | String | No | — | Student or researcher ID (rendered on thesis/report covers). |
| `author[].affiliation` | String | No | — | Department/institution affiliation (recommended for `doc_type: "journal"`). |
| `author[].email` | String (email) | No | — | Author contact email (rendered in journal headers). |
| `lecturer` | String | No | — | Supervisor, advisor, or instructor name with academic titles. |
| `lecturer_label` | String | No | Locale default | Label above `lecturer` (`Supervisor:` in `en`, `Dosen Pengampu:` in `id`). |
| `course` | String | No | — | Course title or degree deliverable. |
| `institution` | String | **Yes** | — | University, institute, or organization name. |
| `faculty` | String | No | — | Faculty, school, or college name. |
| `department` | String | No | — | Department or study program name. |
| `city` | String | No | — | City of the institution (used in approval sheets). |
| `year` | String | **Yes** | — | Publication or academic year (`"2026"` or `"2025/2026"`). |
| `date` | String | No | — | Submission month and year (`"October 2026"`). |
| `preset` | String (enum) | No | `"standard"` | One of 18 preset IDs (`standard`, `academic-standard`, `thesis`, `ieee-paper`, `apa7-paper`, `skripsi-4433`, `ui-skripsi`, `itb-ta`, `ugm-skripsi`, `its-skripsi`, `unpad-skripsi`, `ub-skripsi`, `undip-skripsi`, `unair-skripsi`, `ipb-ppki`, `telkom-ta`, `jurnal-uajy`, `jurnal-standar`). |
| `lang` | String (`en` \| `id`) | No | Precedence | Document output language. Precedence: `metadata.yml` > active preset > `en`. |
| `output_name` | String | No | `"Document"` | Output basename (without extension) for `<output_name>.pdf`, `<output_name>.docx`, and `<output_name>-Bundle.zip`. Rejects `/`, `\`, `..`, `:`, control characters, `.`, or empty stems. |
| `doc_type` | String | No | `"thesis"` | `"thesis"` (cover, preface, TOC) or `"journal"` (page-1 article header, no cover/TOC). |
| `citation_style` | String | No | `"apa"` | `"apa"` or `"ieee"`. |
| `csl` | String | No | `"apa.csl"` | CSL stylesheet (`"apa.csl"` or `"ieee.csl"`). |
| `list_of_figures` | Boolean | No | `false` | Opt-in List of Figures page. Takes precedence over legacy `daftar_gambar`. |
| `list_of_tables` | Boolean | No | `false` | Opt-in List of Tables page. Takes precedence over legacy `daftar_tabel`. |
| `daftar_gambar` | Boolean | No | `false` | Legacy alias for `list_of_figures`. |
| `daftar_tabel` | Boolean | No | `false` | Legacy alias for `list_of_tables`. |
| `approval` | Object | No | — | Opt-in Approval Sheet (`city`, `date`, `supervisors[]`, `dean`). |
| `abstract_en` | String | No | — | Opt-in English abstract. |
| `keywords_en` | Array of Strings | No | — | English keywords list. |
| `abstract_id` | String | No | — | Opt-in Indonesian abstract. |
| `keywords_id` | Array of Strings | No | — | Indonesian keywords list. |

---

## Single vs. Multi-Author Blocks

```yaml
# Single author
author:
  - name: "Elena Vance"
    nim: "CS-2026-0412"

# Group / co-authored manuscript
author:
  - name: "Elena Vance"
    affiliation: "School of Computing, Northbridge Institute of Technology"
    email: "e.vance@northbridge.example.edu"
  - name: "Marcus Thorne"
    affiliation: "School of Computing, Northbridge Institute of Technology"
    email: "m.thorne@northbridge.example.edu"
```
