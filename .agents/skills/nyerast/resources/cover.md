# PREFACE {-}

We present this technical report titled **"Automated Academic Document Compilation Using Pandoc, Typst, and Markdown"** as a complete reference workspace for Nyerast.

This manuscript demonstrates an automated multi-engine academic publishing pipeline built on plain-text Markdown, Pandoc, Typst, OpenXML post-processing, and zero-dependency Node.js orchestration. Authors write content cleanly in Markdown while generating publication-ready PDF and Microsoft Word (DOCX) deliverables from a single source of truth.

We gratefully acknowledge the open-source communities behind Pandoc, Typst, and CommonMark for making programmable academic typesetting accessible across platforms. Constructive feedback and improvements remain welcome for future iterations of this pipeline.

```{=typst}
#v(0.8cm)
#align(right)[
  August 2026

  #v(1cm)
  The Authors
]
#pagebreak()
#outline(
  title: [#align(center)[#text(size: 14pt, weight: "bold")[#toc-title]]],
  depth: 3,
)
#context {
  if opt-list-of-figures {
    let imgs = query(figure.where(kind: image))
    if imgs.len() > 0 {
      pagebreak()
      outline(
        title: align(center)[#text(size: 14pt, weight: "bold")[#lof-title]],
        target: figure.where(kind: image),
      )
    }
  }
  if opt-list-of-tables {
    let tbls = query(figure.where(kind: table))
    if tbls.len() > 0 {
      pagebreak()
      outline(
        title: align(center)[#text(size: 14pt, weight: "bold")[#lot-title]],
        target: figure.where(kind: table),
      )
    }
  }
}
#pagebreak()
#set page(numbering: "1")
#counter(page).update(1)
```

```{=openxml}
<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="454"/></w:pPr><w:r><w:t>August 2026</w:t></w:r></w:p>
<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="567"/></w:pPr><w:r><w:t>The Authors</w:t></w:r></w:p>
```
