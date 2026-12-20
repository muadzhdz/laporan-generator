#!/usr/bin/env python3
"""report-stats.py: Menghitung statistik komprehensif dokumen laporan akademik."""

import glob
import json
import os
import re
import sys

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

GREEN = "\033[0;32m"
BLUE = "\033[0;34m"
CYAN = "\033[0;36m"
YELLOW = "\033[1;33m"
BOLD = "\033[1m"
NC = "\033[0m"


def count_markdown_tables(text):
    table_count = 0
    in_block = False
    has_separator = False
    for line in text.splitlines():
        if re.match(r"^\s*\|.*\|\s*$", line):
            in_block = True
            if re.match(r"^\s*\|[\s:|-]+\|\s*$", line) and "-" in line:
                has_separator = True
        else:
            if in_block and has_separator:
                table_count += 1
            in_block = False
            has_separator = False
    if in_block and has_separator:
        table_count += 1
    return table_count


def strip_fenced_code_blocks(text):
    kept_lines = []
    active_char = None
    active_len = 0
    for line in text.splitlines(keepends=True):
        stripped = line.lstrip()
        fence_match = re.match(r"^(`{3,}|~{3,})", stripped)
        if active_char is None:
            if fence_match:
                fence = fence_match.group(1)
                active_char = fence[0]
                active_len = len(fence)
                continue
            kept_lines.append(line)
        else:
            close_match = re.match(rf"^{re.escape(active_char)}{{{active_len},}}\s*$", stripped)
            if close_match:
                active_char = None
                active_len = 0
    return "".join(kept_lines)


def count_file_stats(filepath):
    with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
        content = f.read()

    no_fenced_code = strip_fenced_code_blocks(content)
    no_comments = re.sub(r"<!--.*?-->", "", no_fenced_code, flags=re.S)
    no_code = re.sub(r"`[^`\n]+`", "", no_comments)
    clean_text = re.sub(r"[#*_`~>|]", " ", no_comments)
    words = clean_text.split()

    h1 = len(re.findall(r"^#[^#].*$", no_comments, re.M))
    h2 = len(re.findall(r"^##[^#].*$", no_comments, re.M))
    h3 = len(re.findall(r"^###[^#].*$", no_comments, re.M))

    images = len(re.findall(r"!\[.*?\]\(.*?\)", no_comments))
    tables = count_markdown_tables(no_comments)
    equations = len(re.findall(r"\$\$.*?\$\$", no_comments, re.S)) + len(
        re.findall(r"(?<!\$)\$(?!\$).+?(?<!\$)\$(?!\$)", no_comments)
    )
    citations = re.findall(r"(?<![A-Za-z0-9._%+-])@([a-zA-Z0-9_:-]+)", no_code)

    return {
        "words": len(words),
        "chars": len(content),
        "h1": h1,
        "h2": h2,
        "h3": h3,
        "images": images,
        "tables": tables,
        "equations": equations,
        "citations": citations,
    }


def main():
    json_mode = "--json" in sys.argv
    pos_args = [a for a in sys.argv[1:] if not a.startswith("-")]

    target_dir = os.getcwd()
    if pos_args:
        target_dir = os.path.abspath(pos_args[0])
    
    if not (os.path.isfile(os.path.join(target_dir, "metadata.yml")) or os.path.isdir(os.path.join(target_dir, "chapters"))):
        tpl_dir = os.path.join(target_dir, "templates", "default")
        pkg_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        pkg_tpl = os.path.join(pkg_root, "templates", "default")
        if os.path.isfile(os.path.join(tpl_dir, "metadata.yml")):
            target_dir = tpl_dir
        elif os.path.isfile(os.path.join(pkg_tpl, "metadata.yml")):
            target_dir = pkg_tpl
        elif os.path.isfile(os.path.join(pkg_root, "metadata.yml")):
            target_dir = pkg_root

    os.chdir(target_dir)

    title = "Laporan Akademik"
    preset = "standard"

    if os.path.isfile("metadata.yml"):
        with open("metadata.yml", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("title:"):
                    title = line.split(":", 1)[1].strip().strip('"\'')
                elif line.startswith("preset:"):
                    preset = line.split(":", 1)[1].strip().strip('"\'')

    chapter_files = sorted(glob.glob("chapters/*.md"))
    all_files = (["cover.md"] if os.path.isfile("cover.md") else []) + chapter_files

    total_words = 0
    total_chars = 0
    total_h1 = 0
    total_h2 = 0
    total_h3 = 0
    total_images = 0
    total_tables = 0
    total_equations = 0
    all_citations = set()

    file_breakdown = []

    for f in all_files:
        if os.path.isfile(f):
            st = count_file_stats(f)
            total_words += st["words"]
            total_chars += st["chars"]
            total_h1 += st["h1"]
            total_h2 += st["h2"]
            total_h3 += st["h3"]
            total_images += st["images"]
            total_tables += st["tables"]
            total_equations += st["equations"]
            all_citations.update(st["citations"])
            file_breakdown.append((os.path.basename(f), st["words"]))

    bib_count = 0
    if os.path.isfile("references.bib"):
        with open("references.bib", "r", encoding="utf-8") as f:
            bib_count = len(re.findall(r"@\w+\s*\{", f.read()))

    est_pages = max(1, round(total_words / 280))
    read_mins = max(1, round(total_words / 200))

    pdf_size = "-"
    if os.path.isfile("Laporan.pdf"):
        sz = os.path.getsize("Laporan.pdf")
        pdf_size = f"{sz / 1024:.1f} KB"

    docx_size = "-"
    if os.path.isfile("Laporan.docx"):
        sz = os.path.getsize("Laporan.docx")
        docx_size = f"{sz / 1024:.1f} KB"

    if json_mode:
        result = {
            "title": title,
            "preset": preset,
            "target_dir": os.getcwd(),
            "chapters_count": len(chapter_files),
            "total_words": total_words,
            "total_chars": total_chars,
            "est_pages": est_pages,
            "read_mins": read_mins,
            "headings": {
                "h1": total_h1,
                "h2": total_h2,
                "h3": total_h3,
            },
            "elements": {
                "images": total_images,
                "tables": total_tables,
                "equations": total_equations,
            },
            "citations": {
                "unique_cited": len(all_citations),
                "bib_entries": bib_count,
            },
            "compiled_files": {
                "pdf": pdf_size,
                "docx": docx_size,
            },
            "file_breakdown": [{"filename": f, "words": c} for f, c in file_breakdown],
        }
        print(json.dumps(result, indent=2))
        return

    print(f"{CYAN}{BOLD}")
    print("  ========================================================")
    print("                 LAPORAN GENERATOR - STATISTIK DOKUMEN    ")
    print("  ========================================================")
    print(f"{NC}")
    print(f"  {BOLD}Judul Laporan    :{NC} {title}")
    print(f"  {BOLD}Preset Aktif     :{NC} {preset}")
    print(f"  {BOLD}Total Berkas Bab :{NC} {len(chapter_files)} berkas")
    print("")
    print(f"  {BLUE}{BOLD}[Metrik Konten]{NC}")
    print(f"  * Total Kata            : {GREEN}{BOLD}{total_words:,}{NC} kata")
    print(f"  * Total Karakter        : {total_chars:,} karakter")
    print(f"  * Estimasi Halaman      : {CYAN}{BOLD}~{est_pages}{NC} halaman (standar A4 1.5 spasi)")
    print(f"  * Estimasi Durasi Baca  : ~{read_mins} menit")
    print("")
    print(f"  {BLUE}{BOLD}[Struktur & Elemen Akademik]{NC}")
    print(f"  * Bab Utama (Heading 1) : {total_h1}")
    print(f"  * Sub-Bab (Heading 2)   : {total_h2}")
    print(f"  * Sub-Sub-Bab (Heading 3): {total_h3}")
    print(f"  * Gambar / Diagram      : {total_images}")
    print(f"  * Tabel Terdeteksi      : {total_tables}")
    print(f"  * Persamaan Matematika  : {total_equations}")
    print(f"  * Sitasi Digunakan      : {len(all_citations)} sitasi unik")
    print(f"  * Entri Daftar Pustaka  : {bib_count} referensi di .bib")
    print("")
    print(f"  {BLUE}{BOLD}[Ukuran Berkas Terkompilasi]{NC}")
    print(f"  * Laporan.pdf           : {pdf_size}")
    print(f"  * Laporan.docx          : {docx_size}")
    print("")
    print(f"  {BLUE}{BOLD}[Rincian Kata per Berkas]{NC}")
    for fname, cnt in file_breakdown:
        bar = "■" * max(1, min(25, cnt // 100))
        print(f"  {fname:<28} : {cnt:>5} kata {CYAN}{bar}{NC}")
    print("  ========================================================")


if __name__ == "__main__":
    main()
