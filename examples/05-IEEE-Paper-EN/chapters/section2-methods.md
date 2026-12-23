# METHODS

The manuscript pipeline resolves locale variables (`locales/doc/en.yml`), applies preset geometry (`presets/ieee-paper.yml`), and invokes Pandoc with `--citeproc` and `ieee.csl`. Setting `doc_type: "journal"` suppresses separate cover pages, prefaces, and tables of contents, placing the title, author affiliations, email contacts, abstract, and keywords directly at the top of page 1.

: Dual-Engine Journal Pipeline Parameters {#tbl:ieee-params}

| Parameter | PDF (Typst) | DOCX (OpenXML) |
| :--- | :--- | :--- |
| Citation Style | IEEE numeric (`[1]`) | IEEE numeric (`[1]`) |
| Margins (T/B/L/R) | 1.9 / 2.54 / 1.9 / 1.9 cm | Synchronized via ElementTree |
| Cover & TOC | Disabled (`doc_type: journal`) | Disabled (`doc_type: journal`) |
