# Migrating from `laporan-generator@4.x` to `nyerast@0.1.0`

**Nyerast (`v0.1.0`)** is the English-first, pure Node.js evolution of `laporan-generator@4.x`. Existing Indonesian projects, `bab*.md` chapters, and regional university presets continue to work cleanly with a few straightforward updates.

---

## 1. CLI & Package Rename

Install `nyerast` globally (or invoke via `npx nyerast`) and replace legacy shell/PowerShell commands:

| Legacy (`laporan-generator@4.x`) | New (`nyerast@0.1.0`) |
| :--- | :--- |
| `npm install -g laporan-generator` | `npm install -g nyerast` |
| `./laporan build` / `.\laporan.ps1 build` / `./build.sh` | `nyerast build` |
| `./laporan docx` / `./build-docx.sh` | `nyerast docx` |
| `./laporan doctor` | `nyerast doctor` |
| `./laporan audit --strict` | `nyerast audit --strict` |
| `./laporan citations verify` | `nyerast citations verify` |
| `./laporan preset apply <id>` | `nyerast preset apply <id>` |
| `npx laporan-generator sync-hosts` | `npx nyerast sync-hosts` |

Legacy orchestrator scripts (`build.sh`, `build-docx.sh`, `laporan`, `laporan.ps1`, `Makefile`) have been removed. All platforms (Linux, macOS, Windows) now run identical zero-dependency Node.js modules in `lib/*.js`.

---

## 2. Keeping Indonesian Labels (`lang`) & `Laporan.{pdf,docx}` Filenames (`output_name`)

- **Default Output Name**: Nyerast defaults to `Document.pdf` and `Document.docx`. To keep generating `Laporan.pdf` and `Laporan.docx`, add one line to `metadata.yml`:
  ```yaml
  output_name: "Laporan"
  ```
- **Indonesian Output Language**: All 13 Indonesian regional presets (`ui-skripsi`, `itb-ta`, `ugm-skripsi`, `its-skripsi`, `ipb-ppki`, `skripsi-4433`, `jurnal-uajy`, etc.) automatically inherit `lang: "id"` (`BAB I`, `DAFTAR ISI`, `DAFTAR PUSTAKA`, `Gambar`, `Tabel`). If you use `preset: "standard"` for an Indonesian document, add:
  ```yaml
  lang: "id"
  ```
- **Front-Matter Opt-In Flags**: Prefer `list_of_figures` and `list_of_tables` in new projects; legacy `daftar_gambar` and `daftar_tabel` remain supported as fallback aliases.
- **Chapter Filenames**: Both `chapters/bab1-pendahuluan.md` and `chapters/chapter1-introduction.md` are discovered and naturally sorted automatically.

---

## 3. Thin Workspaces & `--eject-template`

`nyerast init` no longer copies `template.typ`, `docx.lua`, `reference.docx`, `apa.csl`, or `ieee.csl` into new workspaces.

- If your existing `v4.x` project never modified those files, you can delete the old local copies (`template.typ`, `docx.lua`, `reference.docx`, `build.sh`, `build-docx.sh`, `laporan`, `laporan.ps1`) so `nyerast build` uses the latest localized bundled templates automatically.
- If you **did** customize templates locally, keep them — or eject fresh templates at any time with:
  ```sh
  nyerast init . --eject-template
  ```

---

## 4. MCP Server, Tool Names & Host Cleanup

1. Remove old `laporan-generator` MCP registrations and skills cleanly (this also cleans legacy host entries without disturbing sibling servers):
   ```sh
   npx nyerast uninstall
   ```
2. Register the new `nyerast` MCP server and skills:
   ```sh
   npx nyerast sync-hosts
   ```
3. Update custom prompts or automation referencing MCP tool and resource names:

| Legacy MCP Identifier | Nyerast MCP Identifier |
| :--- | :--- |
| Server key `"laporan"` | Server key `"nyerast"` (`npx -y nyerast mcp`) |
| `laporan_init`, `laporan_build`, `laporan_doctor`, `laporan_audit`, `laporan_stats`, `laporan_presets`, `laporan_citations`, `laporan_verify_citations`, `laporan_import` | `nyerast_init`, `nyerast_build`, `nyerast_doctor`, `nyerast_audit`, `nyerast_stats`, `nyerast_presets`, `nyerast_citations`, `nyerast_verify_citations`, `nyerast_import` |
| `laporan://docs/campus-guide` | `nyerast://docs/preset-guide` *(read alias kept for `nyerast://docs/campus-guide`)* |
| `laporan://presets/all` | `nyerast://presets/all` |
