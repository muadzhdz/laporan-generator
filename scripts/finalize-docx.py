#!/usr/bin/env python3
"""Finalize Pandoc-generated document.xml so DOCX page numbering matches PDF:

  - Cover              : no page number (footerReference removed)
  - Front matter + TOC : i, ii (lowerRoman, start 1)
  - Chapter 1          : 1, 2, 3 ... (decimal, start 1)
  - Chapter 2+ & Refs  : continuous numbering (no restart)

Pandoc inserts paragraph-level w:sectPr elements (inheriting footerReference
from reference.docx) before each Heading1. This script parses word/document.xml
and word/styles.xml via xml.etree.ElementTree, preserves all declared OOXML
namespaces (including root xmlns:* declarations referenced by mc:Ignorable),
and updates section numbering, margins, and TOC styles safely via AST nodes.

Usage:
  python3 scripts/finalize-docx.py input.docx output.docx
"""

import re
import sys
import xml.etree.ElementTree as ET
import zipfile

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
OOXML_NAMESPACES = {
    "wpc": "http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas",
    "cx": "http://schemas.microsoft.com/office/drawing/2014/chartex",
    "cx1": "http://schemas.microsoft.com/office/drawing/2015/9/8/chartex",
    "mc": "http://schemas.openxmlformats.org/markup-compatibility/2006",
    "aink": "http://schemas.microsoft.com/office/drawing/2016/ink",
    "am3d": "http://schemas.microsoft.com/office/drawing/2017/model3d",
    "o": "urn:schemas-microsoft-com:office:office",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "m": "http://schemas.openxmlformats.org/officeDocument/2006/math",
    "v": "urn:schemas-microsoft-com:vml",
    "wp14": "http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing",
    "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
    "w10": "urn:schemas-microsoft-com:office:word",
    "w": W_NS,
    "w14": "http://schemas.microsoft.com/office/word/2010/wordml",
    "w15": "http://schemas.microsoft.com/office/word/2012/wordml",
    "w16cid": "http://schemas.microsoft.com/office/word/2016/wordml/cid",
    "w16se": "http://schemas.microsoft.com/office/word/2016/wordml/symex",
    "wpg": "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup",
    "wpi": "http://schemas.microsoft.com/office/word/2010/wordprocessingInk",
    "wne": "http://schemas.microsoft.com/office/word/2006/wordml",
    "wps": "http://schemas.microsoft.com/office/word/2010/wordprocessingShape",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "pic": "http://schemas.openxmlformats.org/drawingml/2006/picture",
}

for _prefix, _uri in OOXML_NAMESPACES.items():
    ET.register_namespace(_prefix, _uri)

FRAG_TAG = "__nyerast_frag__"
XML_DECL_RE = re.compile(r"^\s*(<\?xml\b[^?]*\?>\s*)", re.S)
XMLNS_ATTR_RE = re.compile(r'xmlns:([A-Za-z0-9_.-]+)=["\']([^"\']+)["\']')
START_TAG_RE = re.compile(r"<([A-Za-z0-9_:.-]+)(\s[^>]*)?(/?)>", re.S)


def w(local_name):
    return f"{{{W_NS}}}{local_name}"


def _extract_root_namespaces(xml_text):
    decl_match = XML_DECL_RE.match(xml_text)
    text = xml_text[decl_match.end() :] if decl_match else xml_text
    m = START_TAG_RE.search(text)
    if not m:
        return []
    attrs = m.group(2) or ""
    pairs = XMLNS_ATTR_RE.findall(attrs)
    for prefix, uri in pairs:
        ET.register_namespace(prefix, uri)
    return pairs


def _parse_xml_or_fragment(xml_text):
    decl_match = XML_DECL_RE.match(xml_text)
    xml_decl = decl_match.group(1) if decl_match else ""
    declared_ns = _extract_root_namespaces(xml_text)

    if not xml_text.strip():
        return ET.Element(FRAG_TAG), True, "", []

    try:
        root = ET.fromstring(xml_text)
        return root, False, xml_decl, declared_ns
    except ET.ParseError:
        ns_attrs = " ".join(f'xmlns:{p}="{u}"' for p, u in OOXML_NAMESPACES.items())
        wrapped = f"<{FRAG_TAG} {ns_attrs}>{xml_text}</{FRAG_TAG}>"
        root = ET.fromstring(wrapped)
        return root, True, "", []


def _restore_root_namespaces(serialized, declared_ns):
    if not declared_ns:
        return serialized
    m = START_TAG_RE.search(serialized)
    if not m:
        return serialized
    existing_attrs = m.group(2) or ""
    existing_prefixes = set(p for p, _ in XMLNS_ATTR_RE.findall(existing_attrs))
    missing = [
        f' xmlns:{prefix}="{uri}"'
        for prefix, uri in declared_ns
        if prefix not in existing_prefixes
    ]
    if not missing:
        return serialized
    insert_pos = m.end() - (2 if m.group(3) == "/" else 1)
    return serialized[:insert_pos] + "".join(missing) + serialized[insert_pos:]


def _serialize_xml_or_fragment(root, is_fragment, xml_decl, declared_ns):
    for prefix, uri in declared_ns:
        ET.register_namespace(prefix, uri)
    raw = ET.tostring(root, encoding="unicode")
    if is_fragment:
        if raw.startswith(f"<{FRAG_TAG}") and raw.endswith("/>"):
            return ""
        open_end = raw.find(">")
        close_start = raw.rfind(f"</{FRAG_TAG}>")
        if open_end != -1 and close_start != -1:
            return raw[open_end + 1 : close_start]
        return raw
    restored = _restore_root_namespaces(raw, declared_ns)
    return (xml_decl + restored) if xml_decl else restored


def _paragraph_style(para):
    ppr = para.find(w("pPr"))
    if ppr is None:
        return ""
    pstyle = ppr.find(w("pStyle"))
    if pstyle is None:
        return ""
    return pstyle.get(w("val"), "")


def _paragraph_text(para):
    parts = []
    for elem in para.iter():
        if elem.tag == w("t"):
            if elem.text:
                parts.append(elem.text)
        elif elem.tag in (w("br"), w("cr"), w("tab")):
            parts.append(" ")
    return " ".join("".join(parts).split())


def is_front_matter_heading(t):
    norm = t.strip().upper()
    return norm in (
        "APPROVAL SHEET",
        "PREFACE",
        "FOREWORD",
        "ACKNOWLEDGEMENTS",
        "ACKNOWLEDGMENTS",
        "ABSTRACT",
        "TABLE OF CONTENTS",
        "LIST OF FIGURES",
        "LIST OF TABLES",
        "LIST OF APPENDICES",
        "LEMBAR PENGESAHAN",
        "HALAMAN PENGESAHAN",
        "KATA PENGANTAR",
        "PRAKATA",
        "ABSTRAK",
        "DAFTAR ISI",
        "DAFTAR TABEL",
        "DAFTAR GAMBAR",
        "DAFTAR LAMPIRAN",
    )


def is_chapter_1(t):
    norm = t.strip().upper()
    if re.match(r"^(?:BAB|CHAPTER)\s+(?:I|1|01)\b", norm):
        return True
    if re.match(r"^(?:1\.|1\s+|I\.)", norm):
        return True
    if norm.startswith("PENDAHULUAN") or norm.startswith("INTRODUCTION"):
        return True
    return False


def is_chapter_2(t):
    norm = t.strip().upper()
    if re.match(r"^(?:BAB|CHAPTER)\s+(?:II|2|02)\b", norm):
        return True
    if re.match(r"^(?:2\.|2\s+|II\.)", norm):
        return True
    if any(
        norm.startswith(k)
        for k in (
            "PEMBAHASAN",
            "TINJAUAN PUSTAKA",
            "LANDASAN TEORI",
            "DASAR TEORI",
            "KAJIAN PUSTAKA",
            "TINJAUAN TEORI",
            "KAJIAN TEORI",
            "METODOLOGI",
            "METODE PENELITIAN",
            "LITERATURE REVIEW",
            "RELATED WORK",
            "THEORETICAL BACKGROUND",
            "METHODOLOGY",
            "METHODS",
            "BACKGROUND",
        )
    ):
        return True
    return False


def classify(text):
    t = text.strip()
    if is_front_matter_heading(t):
        return "cover"
    if is_chapter_1(t):
        return "roman"
    if is_chapter_2(t):
        return "decimal-start"
    return "body"


def sync_section_margins_tree(root):
    first_pgmar = None
    for sect in root.iter(w("sectPr")):
        pgmar = sect.find(w("pgMar"))
        if pgmar is not None:
            first_pgmar = pgmar
            break
    if first_pgmar is None:
        return
    target_attrib = dict(first_pgmar.attrib)
    for sect in root.iter(w("sectPr")):
        for pgmar in sect.findall(w("pgMar")):
            pgmar.attrib.clear()
            pgmar.attrib.update(target_attrib)


def sync_section_margins(doc):
    root, is_frag, xml_decl, declared_ns = _parse_xml_or_fragment(doc)
    sync_section_margins_tree(root)
    return _serialize_xml_or_fragment(root, is_frag, xml_decl, declared_ns)


def _set_pgnum_node(sect, fmt, start=None):
    pgnum = sect.find(w("pgNumType"))
    if pgnum is None:
        pgnum = ET.Element(w("pgNumType"))
        sect.append(pgnum)
    pgnum.set(w("fmt"), fmt)
    if start is not None:
        pgnum.set(w("start"), str(start))
    elif w("start") in pgnum.attrib:
        del pgnum.attrib[w("start")]


BACK_MATTER_HEADINGS = (
    "DAFTAR PUSTAKA",
    "REFERENCES",
    "BIBLIOGRAPHY",
    "LAMPIRAN",
    "APPENDIX",
    "APPENDICES",
)


def is_back_matter_heading(t):
    norm = t.strip().upper()
    return any(norm == b or norm.startswith(b + " ") for b in BACK_MATTER_HEADINGS)


def classify_headings_sequence(headings):
    kinds = [classify(h) for h in headings]

    if "roman" not in kinds and "cover" in kinds:
        last_cover_idx = max(i for i, k in enumerate(kinds) if k == "cover")
        body_indices = [
            i
            for i in range(last_cover_idx + 1, len(kinds))
            if kinds[i] == "body" and not is_back_matter_heading(headings[i])
        ]
        if body_indices:
            kinds[body_indices[0]] = "roman"
            if len(body_indices) >= 2 and "decimal-start" not in kinds:
                kinds[body_indices[1]] = "decimal-start"

    if "roman" in kinds and "decimal-start" not in kinds:
        roman_idx = kinds.index("roman")
        next_body = [
            i
            for i in range(roman_idx + 1, len(kinds))
            if kinds[i] == "body" and not is_back_matter_heading(headings[i])
        ]
        if next_body:
            kinds[next_body[0]] = "decimal-start"

    return kinds


def classify_document_headings(doc):
    root, _, _, _ = _parse_xml_or_fragment(doc)
    headings = []
    for para in root.iter(w("p")):
        if _paragraph_style(para) == "Heading1":
            text = _paragraph_text(para).strip()
            if text:
                headings.append(text)
    kinds = classify_headings_sequence(headings)
    return dict(zip(headings, kinds))


def apply_explicit_margins_tree(root, margins):
    top, right, bottom, left = margins
    for sect in root.iter(w("sectPr")):
        pgmar = sect.find(w("pgMar"))
        if pgmar is None:
            pgmar = ET.SubElement(sect, w("pgMar"))
            pgmar.set(w("header"), "720")
            pgmar.set(w("footer"), "720")
            pgmar.set(w("gutter"), "0")
        pgmar.set(w("top"), str(top))
        pgmar.set(w("right"), str(right))
        pgmar.set(w("bottom"), str(bottom))
        pgmar.set(w("left"), str(left))


def _dedupe_adjacent_empty_sectpr(root):
    body = root if root.tag == w("body") else root.find(w("body"))
    if body is None:
        return 0
    removed = 0
    children = list(body)
    prev_sect_idx = None
    for idx, child in enumerate(children):
        if child.tag == w("p"):
            ppr = child.find(w("pPr"))
            has_sect = ppr is not None and ppr.find(w("sectPr")) is not None
            has_visible = bool(_paragraph_text(child)) or child.find(f".//{w('drawing')}") is not None
            if has_sect and not has_visible:
                if prev_sect_idx is not None:
                    between = children[prev_sect_idx + 1 : idx]
                    has_content_between = False
                    for mid in between:
                        if mid.tag in (w("bookmarkStart"), w("bookmarkEnd")):
                            continue
                        if mid.tag == w("p") and not _paragraph_text(mid) and mid.find(f".//{w('drawing')}") is None:
                            continue
                        has_content_between = True
                        break
                    if not has_content_between:
                        body.remove(child)
                        removed += 1
                        continue
                prev_sect_idx = idx
            elif has_visible:
                prev_sect_idx = None
        elif child.tag not in (w("bookmarkStart"), w("bookmarkEnd")):
            prev_sect_idx = None
    return removed


def process_tree(root):
    sync_section_margins_tree(root)
    _dedupe_adjacent_empty_sectpr(root)
    paragraphs = list(root.iter(w("p")))
    sect_entries = []
    for idx, para in enumerate(paragraphs):
        ppr = para.find(w("pPr"))
        if ppr is None:
            continue
        sect = ppr.find(w("sectPr"))
        if sect is not None:
            sect_entries.append((idx, sect))

    if not sect_entries:
        return 0

    heading_meta = []
    for idx, _ in sect_entries:
        found_idx = -1
        found = ""
        for p_idx in range(idx + 1, len(paragraphs)):
            nxt = paragraphs[p_idx]
            if _paragraph_style(nxt) == "Heading1":
                found_idx = p_idx
                found = _paragraph_text(nxt)
                break
        heading_meta.append((found_idx, found))

    headings = [h for _, h in heading_meta]
    kinds = classify_headings_sequence(headings)

    first_front_idx = None
    for (h_idx, _), kind in zip(heading_meta, kinds):
        if kind == "cover" and h_idx != -1:
            first_front_idx = h_idx
            break

    changed = 0
    roman_started = False
    for (_, sect), (h_idx, _), kind in zip(sect_entries, heading_meta, kinds):
        if kind == "cover":
            if first_front_idx is not None and h_idx == first_front_idx:
                for footer_ref in list(sect.findall(w("footerReference"))):
                    sect.remove(footer_ref)
                changed += 1
            elif not roman_started:
                _set_pgnum_node(sect, "lowerRoman", "1")
                roman_started = True
                changed += 1
            else:
                _set_pgnum_node(sect, "lowerRoman")
                changed += 1
        elif kind == "roman":
            if not roman_started:
                _set_pgnum_node(sect, "lowerRoman", "1")
                roman_started = True
            else:
                _set_pgnum_node(sect, "lowerRoman")
            changed += 1
        elif kind == "decimal-start":
            _set_pgnum_node(sect, "decimal", "1")
            changed += 1
    return changed


def process(doc):
    root, is_frag, xml_decl, declared_ns = _parse_xml_or_fragment(doc)
    changed = process_tree(root)
    return _serialize_xml_or_fragment(root, is_frag, xml_decl, declared_ns), changed


def get_tab_pos_tree(root):
    pgsz = None
    pgmar = None
    for elem in root.iter(w("pgSz")):
        if elem.get(w("w")) is not None:
            pgsz = elem
            break
    for elem in root.iter(w("pgMar")):
        if elem.get(w("left")) is not None and elem.get(w("right")) is not None:
            pgmar = elem
            break
    if pgsz is not None and pgmar is not None:
        try:
            width = int(pgsz.get(w("w")))
            left = int(pgmar.get(w("left")))
            right = int(pgmar.get(w("right")))
            pos = width - left - right
            if pos > 1000:
                return pos
        except (ValueError, TypeError):
            pass
    return 9072


def get_tab_pos(doc):
    if not doc or not doc.strip():
        return 9072
    root, _, _, _ = _parse_xml_or_fragment(doc)
    return get_tab_pos_tree(root)


def fix_toc_title_tree(root):
    for para in root.iter(w("p")):
        ppr = para.find(w("pPr"))
        if ppr is None:
            continue
        pstyle = ppr.find(w("pStyle"))
        if pstyle is None or pstyle.get(w("val")) != "Heading1":
            continue
        heading_text = _paragraph_text(para).strip().upper()
        if heading_text in ("DAFTAR ISI", "TABLE OF CONTENTS"):
            pstyle.set(w("val"), "TOCHeading")


def fix_toc_title(doc):
    root, is_frag, xml_decl, declared_ns = _parse_xml_or_fragment(doc)
    fix_toc_title_tree(root)
    return _serialize_xml_or_fragment(root, is_frag, xml_decl, declared_ns)


fix_daftar_isi_title = fix_toc_title


def sync_toc_tab_leaders_tree(root, tab_pos):
    for para in root.iter(w("p")):
        if _paragraph_style(para) not in ("TOC1", "TOC2", "TOC3"):
            continue
        ppr = para.find(w("pPr"))
        if ppr is None:
            continue
        tabs = ppr.find(w("tabs"))
        if tabs is None:
            continue
        for tab in tabs.findall(w("tab")):
            if tab.get(w("val")) == "right" and tab.get(w("leader")) == "dot":
                tab.set(w("pos"), str(tab_pos))


def _make_rfonts(rpr):
    rfonts = ET.SubElement(rpr, w("rFonts"))
    rfonts.set(w("ascii"), "Times New Roman")
    rfonts.set(w("hAnsi"), "Times New Roman")
    rfonts.set(w("cs"), "Times New Roman")


def _build_toc_style_element(style_id, tab_pos):
    style = ET.Element(w("style"))
    style.set(w("type"), "paragraph")
    style.set(w("styleId"), style_id)

    if style_id == "TOCHeading":
        ET.SubElement(style, w("name")).set(w("val"), "TOC Heading")
        ET.SubElement(style, w("basedOn")).set(w("val"), "Normal")
        ET.SubElement(style, w("next")).set(w("val"), "Normal")
        ET.SubElement(style, w("uiPriority")).set(w("val"), "39")
        ET.SubElement(style, w("qFormat"))
        ppr = ET.SubElement(style, w("pPr"))
        sp = ET.SubElement(ppr, w("spacing"))
        sp.set(w("before"), "360")
        sp.set(w("after"), "360")
        sp.set(w("line"), "240")
        sp.set(w("lineRule"), "auto")
        ET.SubElement(ppr, w("jc")).set(w("val"), "center")
        ET.SubElement(ppr, w("outlineLvl")).set(w("val"), "9")
        rpr = ET.SubElement(style, w("rPr"))
        _make_rfonts(rpr)
        ET.SubElement(rpr, w("color")).set(w("val"), "000000")
        ET.SubElement(rpr, w("sz")).set(w("val"), "28")
        ET.SubElement(rpr, w("szCs")).set(w("val"), "28")
        ET.SubElement(rpr, w("b"))
        ET.SubElement(rpr, w("bCs"))
        return style

    specs = {
        "TOC1": ("toc 1", "Normal", "120", "40", "260", "0", True),
        "TOC2": ("toc 2", "TOC1", "20", "20", "240", "360", False),
        "TOC3": ("toc 3", "TOC2", "0", "0", "240", "720", False),
    }
    name_val, based_on, before, after, line, indent_left, is_bold = specs[style_id]
    ET.SubElement(style, w("name")).set(w("val"), name_val)
    ET.SubElement(style, w("basedOn")).set(w("val"), based_on)
    ET.SubElement(style, w("next")).set(w("val"), "Normal")
    ET.SubElement(style, w("qFormat"))

    ppr = ET.SubElement(style, w("pPr"))
    tabs = ET.SubElement(ppr, w("tabs"))
    tab = ET.SubElement(tabs, w("tab"))
    tab.set(w("val"), "right")
    tab.set(w("leader"), "dot")
    tab.set(w("pos"), str(tab_pos))
    sp = ET.SubElement(ppr, w("spacing"))
    sp.set(w("before"), before)
    sp.set(w("after"), after)
    sp.set(w("line"), line)
    sp.set(w("lineRule"), "auto")
    ind = ET.SubElement(ppr, w("ind"))
    ind.set(w("left"), indent_left)
    ind.set(w("right"), "0")
    ET.SubElement(ppr, w("jc")).set(w("val"), "left")

    rpr = ET.SubElement(style, w("rPr"))
    _make_rfonts(rpr)
    ET.SubElement(rpr, w("color")).set(w("val"), "000000")
    ET.SubElement(rpr, w("sz")).set(w("val"), "24")
    ET.SubElement(rpr, w("szCs")).set(w("val"), "24")
    if is_bold:
        ET.SubElement(rpr, w("b"))
        ET.SubElement(rpr, w("bCs"))
    else:
        ET.SubElement(rpr, w("b")).set(w("val"), "0")
        ET.SubElement(rpr, w("bCs")).set(w("val"), "0")
    return style


def fix_toc_styles(styles, tab_pos):
    root, is_frag, xml_decl, declared_ns = _parse_xml_or_fragment(styles)
    styles_elem = root if root.tag == w("styles") else root.find(w("styles"))
    if styles_elem is None:
        return styles

    target_ids = ("TOCHeading", "TOC1", "TOC2", "TOC3")
    existing = {}
    for idx, child in enumerate(list(styles_elem)):
        if child.tag == w("style"):
            sid = child.get(w("styleId"))
            if sid in target_ids:
                existing[sid] = child

    for sid in target_ids:
        new_elem = _build_toc_style_element(sid, tab_pos)
        if sid in existing:
            old_elem = existing[sid]
            children = list(styles_elem)
            pos = children.index(old_elem)
            styles_elem.remove(old_elem)
            styles_elem.insert(pos, new_elem)
        else:
            styles_elem.append(new_elem)

    return _serialize_xml_or_fragment(root, is_frag, xml_decl, declared_ns)


def main():
    args = sys.argv[1:]
    explicit_margins = None
    pos = []
    for a in args:
        if a.startswith("--margins="):
            raw = a.split("=", 1)[1]
            parts = [int(p.strip()) for p in raw.split(",") if p.strip()]
            if len(parts) != 4 or any(v < 0 for v in parts):
                raise ValueError("--margins must be 4 non-negative integers: top,right,bottom,left")
            explicit_margins = tuple(parts)
        else:
            pos.append(a)
    if len(pos) < 2:
        print("Usage: finalize-docx.py <input.docx> <output.docx> [--margins=top,right,bottom,left]", file=sys.stderr)
        sys.exit(1)
    src = pos[0]
    dst = pos[1]

    with zipfile.ZipFile(src, "r") as zin:
        names = zin.namelist()
        items = {n: zin.read(n) for n in names}

    doc_text = items["word/document.xml"].decode("utf-8")
    root, is_frag, xml_decl, declared_ns = _parse_xml_or_fragment(doc_text)
    if explicit_margins is not None:
        apply_explicit_margins_tree(root, explicit_margins)
    tab_pos = get_tab_pos_tree(root)
    changed = process_tree(root)
    fix_toc_title_tree(root)
    sync_toc_tab_leaders_tree(root, tab_pos)
    items["word/document.xml"] = _serialize_xml_or_fragment(
        root, is_frag, xml_decl, declared_ns
    ).encode("utf-8")

    if "word/styles.xml" in items:
        styles_text = items["word/styles.xml"].decode("utf-8")
        items["word/styles.xml"] = fix_toc_styles(styles_text, tab_pos).encode("utf-8")

    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for n in items:
            zout.writestr(n, items[n])

    print(f"[OK] finalize-docx: {changed} sectPr synchronized (tab={tab_pos}) -> {dst}")


if __name__ == "__main__":
    main()
