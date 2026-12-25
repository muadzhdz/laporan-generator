#let content-to-str(it) = {
  if type(it) == str {
    it
  } else if it == none {
    ""
  } else if it.has("text") {
    it.text
  } else if it.has("children") {
    it.children.map(content-to-str).join()
  } else if it.has("body") {
    content-to-str(it.body)
  } else if it == [ ] or it.func() == linebreak or it.func() == parbreak {
    " "
  } else if it.func() == smartquote {
    if it.double { "\"" } else { "'" }
  } else {
    ""
  }
}

#set document(
  title: content-to-str([$title$]),
  author: ($for(author)$content-to-str([$author.name$]),$endfor$),
)

#let default-doc-margin = if "$margin_preset$" == "skripsi-4433" or "$margin_preset$" == "4-4-3-3" {
  (top: 4cm, bottom: 3cm, left: 4cm, right: 3cm)
} else {
  (top: 2cm, bottom: 3cm, left: 2.5cm, right: 2.5cm)
}
#let doc-margin = (
  top: $if(margin_top)$$margin_top$$else$default-doc-margin.top$endif$,
  bottom: $if(margin_bottom)$$margin_bottom$$else$default-doc-margin.bottom$endif$,
  left: $if(margin_left)$$margin_left$$else$default-doc-margin.left$endif$,
  right: $if(margin_right)$$margin_right$$else$default-doc-margin.right$endif$,
)

#let is-journal = ("$doc_type$" == "journal" or "$is_journal$" == "true" or "$cover_show$" == "false")

#set page(
  paper: "a4",
  margin: doc-margin,
  numbering: if is-journal { "1" } else { "i" },
)

$if(font_family)$
#set text(font: "$font_family$", size: $if(font_size)$$font_size$$else$12pt$endif$)
$else$
#set text(font: "Libertinus Serif", size: 12pt)
$endif$

$if(line_spacing)$
#set par(justify: true, leading: $line_spacing$, first-line-indent: $if(first_line_indent)$$first_line_indent$$else$1.25cm$endif$)
$else$
#set par(justify: true, leading: 0.75em, first-line-indent: 1.25cm)
$endif$
#show bibliography: set par(hanging-indent: $if(first_line_indent)$$first_line_indent$$else$1.25cm$endif$, first-line-indent: 0cm)

#let raw-prefix = if is-journal { "" } else { "$if(has_explicit_chapter_prefix)$$resolved_chapter_prefix$$else$$if(heading_chapter_prefix)$$heading_chapter_prefix$$else$$if(default_chapter_prefix)$$default_chapter_prefix$$else$CHAPTER $endif$$endif$$endif$" }
#let chapter-prefix = if raw-prefix == "" {
  ""
} else if raw-prefix.ends-with(" ") {
  raw-prefix
} else {
  raw-prefix + " "
}
#let chapter-fmt = "$if(heading_chapter_num_format)$$heading_chapter_num_format$$else$roman$endif$"
#let format-chapter-num(n) = {
  if chapter-fmt == "arabic" {
    numbering("1", n)
  } else {
    numbering("I", n)
  }
}

#set heading(numbering: (..ns) => {
  let nums = ns.pos()
  if nums.len() == 1 {
    if chapter-prefix != "" {
      chapter-prefix + format-chapter-num(nums.at(0))
    } else {
      format-chapter-num(nums.at(0))
    }
  } else if nums.len() == 2 {
    numbering("$if(heading_sub_dot)$1.1.$else$1.1$endif$", ..nums)
  } else {
    numbering("$if(heading_subsub_dot)$1.1.1.$else$1.1.1$endif$", ..nums)
  }
})

#show figure.where(kind: image): set figure(
  supplement: [$if(figure_supplement)$$figure_supplement$$else$Figure$endif$],
  numbering: it => {
    let ch = counter(heading).get().at(0, default: 1)
    str(ch) + "." + str(it)
  }
)

#show figure.where(kind: table): set figure(
  supplement: [$if(table_supplement)$$table_supplement$$else$Table$endif$],
  numbering: it => {
    let ch = counter(heading).get().at(0, default: 1)
    str(ch) + "." + str(it)
  }
)

#show figure.where(kind: raw): set figure(
  supplement: [$if(listing_supplement)$$listing_supplement$$else$Listing$endif$],
  numbering: it => {
    let ch = counter(heading).get().at(0, default: 1)
    str(ch) + "." + str(it)
  }
)

#set math.equation(numbering: it => "(" + str(counter(heading).get().at(0, default: 1)) + "." + str(it) + ")")

#show heading.where(level: 1): it => [
  #counter(figure.where(kind: image)).update(0)
  #counter(figure.where(kind: table)).update(0)
  #counter(figure.where(kind: raw)).update(0)
  #counter(math.equation).update(0)
  #if is-journal [
    #v(0.6cm)
    #block(inset: (bottom: 0.3em))[
      #set text(size: 11pt, weight: "bold")
      #set par(first-line-indent: 0cm)
      #if it.numbering != none [
        #(counter(heading).display(it.numbering) + ". ")
      ]
      #it.body
    ]
  ] else [
    #pagebreak(weak: true)
    #align(center)[
      #block(inset: (top: 0.5em, bottom: 1.8em))[
        #text(size: 14pt, weight: "bold")[
          #if it.numbering != none [
            #if chapter-prefix != "" [
              #(chapter-prefix + format-chapter-num(counter(heading).get().at(0)))
              #linebreak()
            ] else [
              #(format-chapter-num(counter(heading).get().at(0)) + ". ")
            ]
            #if it.body.has("text") [
              #upper(it.body.text)
            ] else [
              #upper(it.body)
            ]
          ] else [
            #it.body
          ]
        ]
      ]
    ]
  ]
]

#show heading.where(level: 2): it => {
  block(above: 1.0em, below: 0.5em)[
    #text(size: if is-journal { 10.5pt } else { 12pt }, weight: "bold")[#it]
  ]
  par[]
}

#show heading.where(level: 3): it => {
  block(above: 0.8em, below: 0.4em)[
    #text(size: if is-journal { 10pt } else { 12pt }, weight: "bold")[#it]
  ]
  par[]
}

#show figure: it => it + par[]
#show list: it => it + par[]
#show enum: it => it + par[]
#show quote: it => {
  block(
    fill: rgb("#f3f4f6"),
    stroke: (left: 3.5pt + rgb("#2563eb")),
    inset: (x: 12pt, y: 8pt),
    radius: (right: 4pt),
    width: 100%,
  )[
    #set text(size: 10.5pt, style: "italic")
    #set par(justify: true, leading: 0.65em)
    #it.body
  ]
}
#show table: it => it + par[]
#show raw.where(block: true): it => {
  block(
    fill: rgb("#f8f9fa"),
    stroke: 0.5pt + rgb("#d1d5db"),
    inset: (x: 10pt, y: 8pt),
    radius: 4pt,
    width: 100%,
  )[
    #set text(font: "DejaVu Sans Mono", size: 8.5pt)
    #set par(justify: false, leading: 0.55em)
    #it
  ]
}

#show outline.entry.where(level: 1): set text(weight: "bold")

#let balance-split(title, k) = {
  let words = title.split(" ")
  let n = words.len()
  if n <= 1 {
    return (title,)
  }
  if n <= k {
    return words
  }
  let single-count = lines => lines.map(l => if l.split(" ").len() <= 1 { 1 } else { 0 }).sum()
  let candidates = ()
  if k == 2 {
    for c in range(1, n) {
      let line1 = words.slice(0, c).join(" ")
      let line2 = words.slice(c, n).join(" ")
      let mx = calc.max(line1.len(), line2.len())
      candidates = candidates + (
        (mx + 100 * single-count((line1, line2)), (line1, line2)),
      )
    }
  } else if k == 3 {
    for c1 in range(1, n - 1) {
      for c2 in range(c1 + 1, n) {
        let line1 = words.slice(0, c1).join(" ")
        let line2 = words.slice(c1, c2).join(" ")
        let line3 = words.slice(c2, n).join(" ")
        let mx = calc.max(line1.len(), line2.len(), line3.len())
        candidates = candidates + (
          (mx + 100 * single-count((line1, line2, line3)), (line1, line2, line3)),
        )
      }
    }
  }
  let best = candidates.at(0)
  for cand in candidates {
    if cand.at(0) < best.at(0) {
      best = cand
    }
  }
  best.at(1)
}

#let title-lines = layout(size => {
  let t = upper(content-to-str([$title$]).replace("\n", " ").replace("\r", " "))
  let lines = if measure(text(t, size: 14pt, weight: "bold")).width <= size.width {
    (t,)
  } else {
    let two = balance-split(t, 2)
    let w-two = two.map(l => measure(text(l, size: 14pt, weight: "bold")).width)
      .fold(0pt, calc.max)
    let orphan = two.any(l => l.split(" ").len() <= 1)
    if (not orphan) and w-two <= size.width {
      two
    } else {
      balance-split(t, 3)
    }
  }
  let out = ()
  for i in range(lines.len()) {
    if i > 0 {
      out.push(linebreak())
    }
    out.push(lines.at(i))
  }
  out.join()
})

#set table(stroke: 0.5pt + luma(140), inset: 4pt)
#show table.header: set text(weight: "bold")
#show figure.where(kind: table): set block(breakable: true)

#set figure.caption(position: bottom)

#if is-journal [
  #v(0.4cm)
  #align(center)[
    #text(size: 14pt, weight: "bold")[#title-lines]
    #v(0.5cm)
    #text(size: 11pt, weight: "bold")[
      $for(author)$$author.name$$sep$, $endfor$
    ]
    $if(author)$
    $for(author)$
    $if(author.affiliation)$
    #v(0.1cm)
    #text(size: 9.5pt)[$author.affiliation$$if(author.email)$ · #text(font: "DejaVu Sans Mono", size: 8.5pt)[$author.email$]$endif$]
    $elseif(author.email)$
    #v(0.1cm)
    #text(size: 8.5pt, font: "DejaVu Sans Mono")[$author.email$]
    $endif$
    $endfor$
    $endif$
    $if(institution)$
    #v(0.15cm)
    #text(size: 10pt)[$institution$]
    $endif$
    $if(email)$
    #v(0.1cm)
    #text(size: 9.5pt, font: "DejaVu Sans Mono")[$email$]
    $endif$
  ]

  #v(0.5cm)
  $if(abstract_id)$
  #block(inset: (x: 0.8cm))[
    #set par(justify: true, leading: 0.55em, first-line-indent: 0cm)
    #text(size: 10pt)[
      #strong[Abstrak] --- #emph[$abstract_id$]
    ]
    $if(keywords_id)$
    #v(0.2cm)
    #text(size: 9.5pt)[
      #strong[Kata Kunci:] #emph[$for(keywords_id)$$keywords_id$$sep$, $endfor$]
    ]
    $endif$
  ]
  #v(0.3cm)
  $endif$

  $if(abstract_en)$
  #block(inset: (x: 0.8cm))[
    #set par(justify: true, leading: 0.55em, first-line-indent: 0cm)
    #text(size: 10pt, style: "italic")[
      #strong[Abstract] --- $abstract_en$
    ]
    $if(keywords_en)$
    #v(0.2cm)
    #text(size: 9.5pt)[
      #strong[Keywords:] #emph[$for(keywords_en)$$keywords_en$$sep$, $endfor$]
    ]
    $endif$
  ]
  #v(0.5cm)
  $endif$
] else [
#page(numbering: none)[
#v(1cm)
#align(center)[
  #text(size: 14pt, weight: "bold")[#title-lines]
]
$if(subtitle)$
#v(0.3cm)
#align(center)[
  #text(size: 14pt, weight: "bold")[#upper(content-to-str([$subtitle$]).replace("\n", " "))]
]
$endif$
$if(course)$
#v(0.8cm)
#align(center)[
  #text(size: 12pt, weight: "bold")[$course$]
]
$endif$
$if(lecturer)$
#let hide-lecturer = ("$cover_hide_lecturer$" == "true" or "$cover_show_lecturer$" == "false")
#if not hide-lecturer [
  #v(0.4cm)
  #align(center)[
    #text(size: 11pt)[$if(lecturer_label)$$lecturer_label$$else$$if(default_lecturer_label)$$default_lecturer_label$$else$Supervisor:$endif$$endif$]
    #text(size: 12pt, weight: "bold")[$lecturer$]
  ]
]
$endif$

#v(1fr)
#align(center)[
  #image("logo.jpg", width: $if(cover_logo_width)$$cover_logo_width$$else$4cm$endif$)
]
#v(1fr)

#align(center)[
  #text(size: 12pt)[$if(prepared_by_label)$$prepared_by_label$$else$Prepared by:$endif$]
]
$for(author)$
#v(0.3cm)
#align(center)[
  #text(size: 12pt, weight: "bold")[$author.name$]$if(author.nim)$ \
  #text(size: 11pt)[$author.nim$]$endif$
]
$endfor$

#v(1fr)
#align(center)[
  $if(faculty)$#text(size: 14pt, weight: "bold")[#upper(content-to-str([$faculty$]).replace("\n", " "))]
  #linebreak()
  $endif$#text(size: 14pt, weight: "bold")[#upper(content-to-str([$institution$]).replace("\n", " "))]
  #linebreak()
  #text(size: 14pt, weight: "bold")[#upper(content-to-str([$year$]).replace("\n", " "))]
]
#v(1cm)
]
#counter(page).update(1)

$if(approval)$
#align(center)[
  #text(size: 14pt, weight: "bold")[$if(approval_title)$$approval_title$$else$APPROVAL SHEET$endif$]
  #v(0.8cm)
  #text(size: 12pt, weight: "bold")[#title-lines]
]
#v(0.5cm)
#align(center)[
  #text(size: 11pt)[$if(prepared_by_label)$$prepared_by_label$$else$Prepared by:$endif$] \
  $for(author)$
  #text(size: 11pt, weight: "bold")[$author.name$]$if(author.nim)$ #text(size: 11pt)[($author.nim$)]$endif$ \
  $endfor$
]
#v(0.5cm)
#align(center)[
  #text(size: 11pt)[$if(approval_statement)$$approval_statement$$else$Has been examined and approved on:$endif$] \
  #text(size: 11pt)[$if(approval.city)$$approval.city$, $endif$$if(approval.date)$$approval.date$$else$$date$$endif$]
]
#v(1cm)
#grid(
  columns: (1fr, 1fr),
  gutter: 20pt,
  $for(approval.supervisors)$
  align(center)[
    #text(size: 10.5pt)[$if(it.role)$$it.role$$else$$if(default_supervisor_role)$$default_supervisor_role$$else$Supervisor$endif$$endif$] \
    #v(2cm)
    #text(size: 10.5pt, weight: "bold")[$it.name$] \
    $if(it.nip)$#text(size: 9pt)[#(content-to-str([$if(id_number_prefix)$$id_number_prefix$$else$ID.$endif$]).trim()) $it.nip$]$endif$
  ],
  $endfor$
)
$if(approval.dean)$
#v(1cm)
#align(center)[
  #text(size: 10.5pt)[$if(acknowledging_label)$$acknowledging_label$$else$Acknowledged by,$endif$] \
  #text(size: 10.5pt)[$if(approval.dean.role)$$approval.dean.role$$else$$if(default_dean_role)$$default_dean_role$$else$Dean$endif$$endif$] \
  #v(2cm)
  #text(size: 10.5pt, weight: "bold")[$approval.dean.name$] \
  $if(approval.dean.nip)$#text(size: 9pt)[#(content-to-str([$if(id_number_prefix)$$id_number_prefix$$else$ID.$endif$]).trim()) $approval.dean.nip$]$endif$
]
$endif$
#pagebreak()
$endif$

$if(abstract_id)$
#[
#align(center)[
  #text(size: 14pt, weight: "bold")[ABSTRAK]
]
#v(0.5cm)
#align(center)[
  #text(size: 11pt, weight: "bold")[#title-lines]
]
#v(0.5cm)
#set par(justify: true, leading: 0.65em, first-line-indent: 1cm)
#text(size: 11pt)[
  $abstract_id$
]
$if(keywords_id)$
#v(0.5cm)
#text(size: 10.5pt)[
  #set par(first-line-indent: 0cm)
  #strong[Kata Kunci:] #emph[$for(keywords_id)$$keywords_id$$sep$, $endfor$]
]
$endif$
]
#pagebreak()
$endif$

$if(abstract_en)$
#[
#align(center)[
  #text(size: 14pt, weight: "bold")[ABSTRACT]
]
#v(0.5cm)
#align(center)[
  #text(size: 11pt, weight: "bold", style: "italic")[#title-lines]
]
#v(0.5cm)
#set par(justify: true, leading: 0.65em, first-line-indent: 1cm)
#text(size: 11pt, style: "italic")[
  $abstract_en$
]
$if(keywords_en)$
#v(0.5cm)
#text(size: 10.5pt)[
  #set par(first-line-indent: 0cm)
  #strong[Keywords:] #emph[$for(keywords_en)$$keywords_en$$sep$, $endfor$]
]
$endif$
]
#pagebreak()
$endif$

]

#let toc-title = [$if(toc_title)$$toc_title$$else$TABLE OF CONTENTS$endif$]
#let lof-title = [$if(lof_title)$$lof_title$$else$LIST OF FIGURES$endif$]
#let lot-title = [$if(lot_title)$$lot_title$$else$LIST OF TABLES$endif$]
#let opt-daftar-gambar = $if(resolved_list_of_figures)$("$resolved_list_of_figures$" == "true")$else$$if(list_of_figures)$$list_of_figures$$else$$if(daftar_gambar)$$daftar_gambar$$else$false$endif$$endif$$endif$
#let opt-daftar-tabel = $if(resolved_list_of_tables)$("$resolved_list_of_tables$" == "true")$else$$if(list_of_tables)$$list_of_tables$$else$$if(daftar_tabel)$$daftar_tabel$$else$false$endif$$endif$$endif$
#let opt-list-of-figures = opt-daftar-gambar
#let opt-list-of-tables = opt-daftar-tabel

$body$