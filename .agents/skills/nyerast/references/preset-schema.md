# Preset Schema Specification

Formatting presets live in `presets/<preset-id>.yml`. Each preset defines document output language, page geometry, typography, heading numbering, citation style, and cover page visibility for both **Typst (PDF)** and **Pandoc/OpenXML (DOCX)**.

---

## Complete Example

```yaml
# presets/thesis.yml
preset_id: "thesis"
name: "Global Thesis & Dissertation"
description: "International thesis layout with a 1.5-inch left binding margin and APA citations."
lang: "en"
doc_type: "thesis"

# 1. Page Margins
margin_top: 2.54cm
margin_bottom: 2.54cm
margin_left: 3.81cm
margin_right: 2.54cm

# 2. Typography & Paragraph Spacing
font_family: "Libertinus Serif"
font_size: 12pt
line_spacing: 0.75em
first_line_indent: 1.25cm

# 3. Heading Numbering
heading_chapter_prefix: "CHAPTER "
heading_chapter_num_format: "roman"
heading_sub_dot: false
heading_subsub_dot: false

# 4. Citations & Cover
citation_style: "apa"
csl: "apa.csl"
cover_show: true
cover_show_lecturer: true
cover_logo_width: 4cm
```

---

## Field Reference

| Category | Field | Type | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Identity** | `preset_id` | String | *Required* | Unique ID matching filename `<preset_id>.yml`. |
| | `name` | String | *Required* | Human-readable preset or institution name. |
| | `description` | String | Optional | Concise summary of layout characteristics and verification scope. |
| | `lang` | String | `en` | Document output locale (`en` or `id`), loaded from `locales/doc/<lang>.yml`. |
| | `doc_type` | String | `thesis` | Layout paradigm: `thesis` (cover, preface, TOC) or `journal` (page-1 article header). |
| **Margins** | `margin_top` | Dimension | *Required* | Top margin (`cm`, `mm`, `in`, or `pt`). |
| | `margin_bottom` | Dimension | *Required* | Bottom margin. |
| | `margin_left` | Dimension | *Required* | Left margin (often wider, e.g., `3.81cm` or `4cm`, for print binding). |
| | `margin_right` | Dimension | *Required* | Right margin. |
| **Typography** | `font_family` | String | *Required* | Primary body font (e.g., `Libertinus Serif`, bundled in Typst). |
| | `font_size` | Points | *Required* | Body text size (e.g., `12pt`, `11pt`, `10pt`). |
| | `line_spacing` | Typst length | *Required* | Paragraph leading (`0.75em` ≈ 1.5 spacing, `1.0em` ≈ double spacing, `0.55em` ≈ compact journal). |
| | `first_line_indent` | Dimension | *Required* | First-line paragraph indentation (e.g., `1.25cm`, `1.27cm`, `0.6cm`). |
| **Headings** | `heading_chapter_prefix` | String | Locale default | Level-1 chapter prefix (`"CHAPTER "`, `"BAB "`, or `""` for journals). |
| | `heading_chapter_num_format` | String | `roman` | Level-1 chapter numbering (`roman` or `arabic`). |
| | `heading_sub_dot` | Boolean | `true` | Append trailing dot to level-2 numbers (`1.1.` vs `1.1`). |
| | `heading_subsub_dot` | Boolean | `false` | Append trailing dot to level-3 numbers (`1.1.1.` vs `1.1.1`). |
| **Citations** | `citation_style` | String | `apa` | Citation convention (`apa` or `ieee`). |
| | `csl` | String | `apa.csl` | CSL stylesheet filename (`apa.csl` or `ieee.csl`). |
| **Cover** | `cover_show` | Boolean | `true` | Render separate cover page (`false` for journals). |
| | `cover_show_lecturer` | Boolean | `true` | Display supervisor/lecturer block on the cover page. |
| | `cover_hide_lecturer` | Boolean | `false` | Optional helper flag matching `cover_show_lecturer: false`. |
| | `cover_logo_width` | Dimension | `4cm` | Cover logo width. |

---

## Creating and Validating a Custom Preset

1. Create `presets/<your-preset>.yml` with all required fields and an explicit `lang: "en"` or `lang: "id"`.
2. Validate syntax and units:
   ```sh
   nyerast preset validate
   ```
3. Compare against an existing preset if needed:
   ```sh
   nyerast preset diff thesis <your-preset>
   ```
4. Apply it to a project and build:
   ```sh
   nyerast preset apply <your-preset>
   nyerast build
   ```
5. If contributing upstream, also register the ID in `docs/metadata.schema.json`, [docs/preset-guide.md](preset-guide.md), and [docs/preset-sources.md](preset-sources.md), then run `node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"`.
