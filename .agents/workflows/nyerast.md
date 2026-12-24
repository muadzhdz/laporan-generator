---
description: Draft, humanize, audit, and compile academic documents using the Nyerast skill and MCP tools
---

1. Activate the `nyerast` skill and read `references/prompt.md` for the 4-pass Humanizer authoring rules.
2. Confirm document genre (`thesis` or `journal`), output language (`lang: "en"` or `"id"`), opt-in front-matter, and preset before initializing a workspace.
3. Ground citations via `nyerast_citations` and draft modular chapters in `chapters/*.md` without fabricated metrics or AI-slop phrasing.
4. Run `nyerast doctor`, `nyerast citations verify`, and `nyerast audit --strict` to validate structure, DOIs, and writing-pattern heuristics.
5. Compile both `Document.pdf` and `Document.docx` (or configured `output_name`) via `nyerast build` (or MCP tool `nyerast_build`) and report `nyerast stats`.
