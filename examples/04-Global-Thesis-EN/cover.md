# PREFACE {-}

This thesis documents the design and empirical evaluation of a deterministic Markdown-to-PDF and DOCX publishing pipeline built for graduate research workflows.

I thank Prof. Marcus Thorne for his methodological guidance during pipeline benchmarking and the open-source communities maintaining Pandoc and Typst for making programmable academic typesetting practical across operating systems.

```{=typst}
#v(0.8cm)
#align(right)[
  Edinburgh, October 2026

  #v(1cm)
  Elena Vance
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
<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="454"/></w:pPr><w:r><w:t>Edinburgh, October 2026</w:t></w:r></w:p>
<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="567"/></w:pPr><w:r><w:t>Elena Vance</w:t></w:r></w:p>
```
