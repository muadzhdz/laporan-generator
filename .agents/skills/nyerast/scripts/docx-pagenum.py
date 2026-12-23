#!/usr/bin/env python3
"""Populate cached PAGEREF page numbers in a DOCX Table of Contents.

Two-pass workflow:
  1. Render the finalized DOCX to PDF via LibreOffice (soffice --headless).
  2. Read each heading's page footer from the rendered PDF and write the
     resolved page number into the TOC PAGEREF cache.

Result: the TOC displays accurate page numbers in Word, LibreOffice, and
Google Docs without requiring a manual field update.

If soffice or pdftotext is unavailable, the input DOCX is copied unchanged
(Word still updates fields on open because updateFields=true is enabled).

Usage:
  python3 scripts/docx-pagenum.py input.docx output.docx
"""

import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROMAN = re.compile(r"^[ivxlcdm]+$", re.I)
DECIMAL = re.compile(r"^\d+$")


def page_count(pdf):
    out = subprocess.check_output(["pdfinfo", pdf], text=True, timeout=15)
    m = re.search(r"^Pages:\s+(\d+)", out, re.M)
    return int(m.group(1)) if m else 0


def page_texts(pdf):
    out = subprocess.check_output(
        ["pdftotext", "-layout", pdf, "-"],
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
    )
    raw_pages = out.split("\x0c")
    if raw_pages and not raw_pages[-1].strip():
        raw_pages = raw_pages[:-1]
    pages = {}
    for idx, chunk in enumerate(raw_pages, start=1):
        lines = [l.strip() for l in chunk.splitlines() if l.strip()]
        pages[idx] = lines
    return pages


def footer_of(lines):
    if not lines:
        return ""
    return lines[-1]


def find_toc_start(pages):
    for p, lines in sorted(pages.items()):
        for l in lines:
            if l in ("DAFTAR ISI", "TABLE OF CONTENTS"):
                return p
    return None


def first_decimal_page(pages, start):
    for p, lines in sorted(pages.items()):
        if p <= start:
            continue
        if DECIMAL.match(footer_of(lines)):
            return p
    return None


def find_page(pages, needle, start, end):
    for p in range(start, end + 1):
        lines = pages.get(p, [])
        if any(l == needle for l in lines):
            return p
    for p in range(start, end + 1):
        text = "\n".join(pages.get(p, []))
        if needle in text:
            return p
    return None


def parse_entries(doc):
    entries = []
    par_pat = re.compile(r"<w:p>(?:(?!</w:p>).)*?</w:p>", re.S)
    for pm in par_pat.finditer(doc):
        p = pm.group(0)
        m = re.search(
            r'<w:hyperlink w:anchor="([^"]+)"[^>]*>.*?<w:t[^>]*>([^<]*)</w:t>', p, re.S
        )
        r = re.search(
            r"<w:instrText[^>]*>\s*PAGEREF\s+(\S+)\s+\\h\s*</w:instrText>", p
        )
        if m and r and m.group(1) == r.group(1):
            entries.append((p, m.group(1), m.group(2)))
    return entries


def needle_of(entry_text):
    if entry_text.startswith("BAB ") or entry_text.startswith("CHAPTER "):
        parts = entry_text.split(" ", 2)
        return parts[2] if len(parts) == 3 else parts[1]
    return entry_text


def render_pdf(docx):
    tmp = tempfile.mkdtemp(prefix="lo_pagenum_")
    profile = pathlib.Path(os.path.join(tmp, "profile")).resolve().as_uri()
    try:
        subprocess.run(
            [
                "soffice", "--headless", "--norestore",
                "-env:UserInstallation=" + profile,
                "--convert-to", "pdf", "--outdir", tmp, docx,
            ],
            check=True,
            capture_output=True,
            timeout=45,
        )
    except Exception:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    base = os.path.basename(docx).rsplit(".", 1)[0] + ".pdf"
    return os.path.join(tmp, base)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    shutil.copy(src, dst)

    if not shutil.which("soffice") or not shutil.which("pdftotext"):
        print("[warn] docx-pagenum: soffice/pdftotext unavailable; TOC page numbers keep cached values (Word updates on open)")
        return

    with zipfile.ZipFile(src, "r") as zin:
        names = zin.namelist()
        items = {n: zin.read(n) for n in names}
    doc = items["word/document.xml"].decode("utf-8")

    try:
        pdf = render_pdf(src)
    except (subprocess.TimeoutExpired, subprocess.SubprocessError) as err:
        print(f"[warn] docx-pagenum: LibreOffice render failed/timed out ({err}); keeping default cached page numbers.")
        return

    try:
        pages = page_texts(pdf)
    except (subprocess.TimeoutExpired, subprocess.SubprocessError) as err:
        print(f"[warn] docx-pagenum: PDF text extraction failed/timed out ({err}); keeping default cached page numbers.")
        return
    finally:
        shutil.rmtree(os.path.dirname(pdf), ignore_errors=True)

    toc_start = find_toc_start(pages)
    if not toc_start:
        print("[warn] docx-pagenum: TOC page not found in rendered PDF")
        return
    first_dec = first_decimal_page(pages, toc_start)
    if not first_dec:
        print("[warn] docx-pagenum: decimal body page not found in rendered PDF")
        return

    entries = parse_entries(doc)
    injected = 0
    for para, pid, text in entries:
        if pid in (
            "kata-pengantar",
            "lembar-pengesahan",
            "abstrak",
            "abstract",
            "preface",
            "approval-sheet",
            "foreword",
            "acknowledgements",
            "acknowledgments",
        ):
            page = find_page(pages, text, 1, toc_start - 1)
        else:
            page = find_page(pages, needle_of(text), first_dec, max(pages))
        if not page:
            print(f"[warn] docx-pagenum: heading '{text}' not found in rendered PDF")
            continue
        value = footer_of(pages[page])
        if not (ROMAN.match(value) or DECIMAL.match(value)):
            print(f"[warn] docx-pagenum: invalid footer on page {page}: {value!r}")
            continue
        new_para = re.sub(
            r'(<w:fldChar w:fldCharType="separate"\s*/></w:r><w:r><w:t[^>]*>)[^<]*(</w:t>)',
            r"\g<1>" + value + r"\g<2>",
            para,
            count=1,
        )
        doc = doc.replace(para, new_para)
        injected += 1
        print(f"[OK] {text} -> page {page} (number {value})")

    items["word/document.xml"] = doc.encode("utf-8")
    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for n, content in items.items():
            zout.writestr(n, content)
    print(f"[OK] docx-pagenum: {injected} page numbers injected -> {dst}")


if __name__ == "__main__":
    main()