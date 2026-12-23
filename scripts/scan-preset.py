#!/usr/bin/env python3
"""scan-preset.py: Automatic extractor for university formatting rules and presets from PDF guidelines.

Extracts layout rules (margins, font, line spacing, heading numbering,
and institution name) from thesis or academic formatting guideline PDFs.

Usage:
  python3 scripts/scan-preset.py <input.pdf> [options]

Options:
  --preset-id <id>      Unique preset ID (default: slug derived from institution/file name)
  --name <name>         Full preset or institution name
  --output-dir <dir>    Output directory (default: presets/)
  --non-interactive     Run without interactive confirmation prompt
  --apply               Automatically apply to metadata.yml after scanning
"""

import argparse
import os
import re
import shutil
import subprocess
import sys


def extract_text_from_pdf(pdf_path):
    """Extract text from a PDF using pdftotext (poppler-utils) or a raw fallback."""
    if not os.path.exists(pdf_path):
        print(f"[ERROR] File '{pdf_path}' not found.", file=sys.stderr)
        sys.exit(1)

    if pdf_path.endswith(".txt") or pdf_path.endswith(".md"):
        with open(pdf_path, "r", encoding="utf-8", errors="ignore") as f:
            return f.read()

    pdftotext_bin = shutil.which("pdftotext")
    if pdftotext_bin:
        try:
            res = subprocess.run(
                [pdftotext_bin, "-f", "1", "-l", "40", "-layout", os.path.abspath(pdf_path), "-"],
                capture_output=True,
                text=True,
                check=True,
                timeout=60,
            )
            return res.stdout
        except Exception as e:
            print(f"[WARN] pdftotext failed: {e}", file=sys.stderr)

    print("[WARN] pdftotext unavailable, reading raw PDF stream...", file=sys.stderr)
    try:
        with open(pdf_path, "rb") as f:
            raw = f.read().decode("latin1", errors="ignore")
            strings = re.findall(r"\(([^\)]+)\)\s*Tj", raw)
            return "\n".join(strings) if strings else raw
    except Exception as e:
        print(f"[ERROR] Failed to read file: {e}", file=sys.stderr)
        sys.exit(1)


def detect_institution(text, filename):
    """Detect university, institute, or polytechnic name."""
    patterns = [
        r"(UNIVERSITAS\s+[A-Z0-9\s]+)",
        r"(INSTITUT\s+[A-Z0-9\s]+)",
        r"(POLITEKNIK\s+[A-Z0-9\s]+)",
        r"(SEKOLAH\s+TINGGI\s+[A-Z0-9\s]+)",
        r"(Universitas\s+[A-Za-z0-9\s]+)",
        r"(Institut\s+[A-Za-z0-9\s]+)",
        r"(Politeknik\s+[A-Za-z0-9\s]+)",
    ]
    for pat in patterns:
        m = re.search(pat, text)
        if m:
            found = m.group(1).strip()
            found = found.split("\n")[0].strip()
            if len(found) > 8 and len(found) < 60:
                return found

    base = os.path.basename(pdf_slug(filename)).replace("-", " ").title()
    return base


def pdf_slug(path):
    """Generate a slug ID from a file path or institution name."""
    base = os.path.basename(path).rsplit(".", 1)[0]
    base = re.sub(r"^(pedoman|buku|panduan|skripsi|ta|format)[-_]?", "", base, flags=re.I)
    base = re.sub(r"[^a-zA-Z0-9]+", "-", base).strip("-").lower()
    return base if base else "custom-kampus"


def detect_margins(text):
    """Detect page margins (top, bottom, left, right)."""
    if re.search(r"4\s*[-–,]\s*4\s*[-–,]\s*3\s*[-–,]\s*3", text):
        return {"top": "4cm", "bottom": "3cm", "left": "4cm", "right": "3cm"}
    if re.search(r"3\s*[-–,]\s*3\s*[-–,]\s*3\s*[-–,]\s*3", text):
        return {"top": "3cm", "bottom": "3cm", "left": "3cm", "right": "3cm"}

    margins = {"top": "2.5cm", "bottom": "2.5cm", "left": "2.5cm", "right": "2.5cm"}

    m_left = re.search(r"(?:kiri|left)\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)\s*cm", text, re.I)
    m_top = re.search(r"(?:atas|top)\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)\s*cm", text, re.I)
    m_right = re.search(r"(?:kanan|right)\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)\s*cm", text, re.I)
    m_bottom = re.search(r"(?:bawah|bottom)\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)\s*cm", text, re.I)

    if m_left:
        margins["left"] = f"{m_left.group(1).replace(',', '.')}cm"
    if m_top:
        margins["top"] = f"{m_top.group(1).replace(',', '.')}cm"
    if m_right:
        margins["right"] = f"{m_right.group(1).replace(',', '.')}cm"
    if m_bottom:
        margins["bottom"] = f"{m_bottom.group(1).replace(',', '.')}cm"

    if re.search(r"(jilid|hardcover|penjilidan)", text, re.I) and not m_left:
        margins["left"] = "4cm"
        margins["top"] = "4cm"
        margins["right"] = "3cm"
        margins["bottom"] = "3cm"

    return margins


def detect_typography(text):
    """Detect font family, size, line spacing, and first-line indent."""
    typo = {
        "font_family": "Libertinus Serif",
        "font_size": "12pt",
        "line_spacing": "0.75em",
        "first_line_indent": "1.25cm",
    }

    if re.search(r"Arial", text, re.I):
        typo["font_family"] = "Arial"
    elif re.search(r"Calibri", text, re.I):
        typo["font_family"] = "Calibri"
    elif re.search(r"Times\s*New\s*Roman", text, re.I):
        typo["font_family"] = "Libertinus Serif"

    m_sz = re.search(r"(?:ukuran|font\s*size|size)\s*[:=]?\s*([0-9]+)\s*(?:pt|point)?", text, re.I)
    if m_sz:
        typo["font_size"] = f"{m_sz.group(1)}pt"

    if re.search(r"(?:spasi|line\s*spacing)\s*[:=]?\s*(?:ganda|2(?:\.0)?|double)", text, re.I):
        typo["line_spacing"] = "1.0em"
    elif re.search(r"(?:spasi|line\s*spacing)\s*[:=]?\s*1[,.]15", text, re.I):
        typo["line_spacing"] = "0.55em"
    elif re.search(r"(?:spasi|line\s*spacing)\s*[:=]?\s*(?:1[,.]5|satu\s*setengah)", text, re.I):
        typo["line_spacing"] = "0.75em"

    m_ind = re.search(r"(?:indentasi|alinea|awal\s*paragraf)\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)\s*cm", text, re.I)
    if m_ind:
        typo["first_line_indent"] = f"{m_ind.group(1).replace(',', '.')}cm"

    return typo


def detect_headings(text):
    """Detect chapter and section heading numbering format."""
    headings = {
        "chapter_prefix": "BAB ",
        "chapter_num_format": "roman",
        "sub_dot": True,
        "subsub_dot": False,
    }

    if re.search(r"BAB\s+[0-9]+\b", text) and not re.search(r"BAB\s+[IVXLCDM]+\b", text):
        headings["chapter_num_format"] = "arabic"

    if re.search(r"\b1\.1\s+[A-Z]", text):
        headings["sub_dot"] = False
    elif re.search(r"\b1\.1\.\s+[A-Z]", text):
        headings["sub_dot"] = True

    return headings


def detect_cover(text):
    """Detect cover page options (such as whether supervisor names are shown)."""
    cover = {
        "show_lecturer": True,
        "logo_width": "4cm",
    }
    if re.search(r"sampul\s*(?:luar|depan)?\s*tanpa\s*(?:nama)?\s*(?:dosen|pembimbing)", text, re.I):
        cover["show_lecturer"] = False
    return cover


def escape_yaml_str(val):
    return str(val).replace("\\", "\\\\").replace('"', '\\"').replace("\r", " ").replace("\n", " ").strip()


def detect_lang(text):
    if re.search(r"\b(?:BAB|skripsi|pedoman|penulisan|universitas|pembimbing|halaman)\b", text, re.I):
        return "id"
    return "en"


def build_preset_yaml(preset_id, name, margins, typo, headings, cover, lang="id"):
    """Build standard preset YAML content."""
    hide_lecturer_yaml = ""
    if not cover["show_lecturer"]:
        hide_lecturer_yaml = "\ncover_hide_lecturer: true"

    safe_id = escape_yaml_str(preset_id)
    safe_name = escape_yaml_str(name)
    safe_font = escape_yaml_str(typo["font_family"])
    safe_prefix = escape_yaml_str(headings["chapter_prefix"])
    safe_num_fmt = escape_yaml_str(headings["chapter_num_format"])
    safe_lang = "id" if lang == "id" else "en"

    return f"""# Preset: {safe_name}
# Generated automatically by scan-preset.py
preset_id: "{safe_id}"
name: "{safe_name}"
description: "Auto-extracted formatting preset from {safe_name} guidelines."
lang: "{safe_lang}"

# 1. Page Geometry & Margins
margin_top: {margins['top']}
margin_bottom: {margins['bottom']}
margin_left: {margins['left']}
margin_right: {margins['right']}

# 2. Typography & Spacing
font_family: "{safe_font}"
font_size: {typo['font_size']}
line_spacing: {typo['line_spacing']}
first_line_indent: {typo['first_line_indent']}

# 3. Heading Numbering
heading_chapter_prefix: "{safe_prefix}"
heading_chapter_num_format: "{safe_num_fmt}"
heading_sub_dot: {str(headings['sub_dot']).lower()}
heading_subsub_dot: {str(headings['subsub_dot']).lower()}

# 4. Cover Page Settings
cover_show_lecturer: {str(cover['show_lecturer']).lower()}{hide_lecturer_yaml}
cover_logo_width: {cover['logo_width']}
"""


def main():
    parser = argparse.ArgumentParser(description="Scan a formatting guideline PDF and generate a Nyerast preset YAML.")
    parser.add_argument("pdf_path", help="Path to the guideline PDF or text file")
    parser.add_argument("--preset-id", help="Unique preset ID (e.g. unpad-skripsi)")
    parser.add_argument("--name", help="Full institution or preset name")
    parser.add_argument("--output-dir", default="presets", help="Output directory for the generated preset")
    parser.add_argument("--non-interactive", action="store_true", help="Run without interactive confirmation prompt")
    parser.add_argument("--apply", action="store_true", help="Apply the generated preset to metadata.yml")

    args = parser.parse_args()

    print(f"\n[1/3] Reading and analyzing file: {args.pdf_path}...")
    text = extract_text_from_pdf(args.pdf_path)
    print(f"      Extracted text: {len(text.split())} words")

    print("[2/3] Extracting academic formatting rules...")
    inst_name = args.name or detect_institution(text, args.pdf_path)
    pid = (args.preset_id or pdf_slug(inst_name or args.pdf_path)).strip()
    if not re.match(r"^[a-zA-Z0-9_-]+$", pid):
        print(f"[ERROR] Invalid preset ID '{pid}'. Use letters, digits, hyphens, and underscores only.", file=sys.stderr)
        sys.exit(1)
    margins = detect_margins(text)
    typo = detect_typography(text)
    headings = detect_headings(text)
    cover = detect_cover(text)
    lang = detect_lang(text)

    print("\n" + "=" * 56)
    print("          DETECTED FORMATTING PRESET RULES")
    print("=" * 56)
    print(f"  * Preset ID       : {pid}")
    print(f"  * Institution     : {inst_name}")
    print(f"  * Page Margins    : Top {margins['top']}, Bottom {margins['bottom']}, Left {margins['left']}, Right {margins['right']}")
    print(f"  * Typography      : {typo['font_family']} {typo['font_size']} (Spacing: {typo['line_spacing']}, Indent: {typo['first_line_indent']})")
    print(f"  * Chapter Heading : {headings['chapter_prefix']}{'I' if headings['chapter_num_format'] == 'roman' else '1'} (Sub-dot: {headings['sub_dot']})")
    print(f"  * Cover Page      : Show Lecturer={'Yes' if cover['show_lecturer'] else 'No'}, Logo Width={cover['logo_width']}")
    print("=" * 56 + "\n")

    if not args.non_interactive:
        confirm = input("Save the detected preset configuration? [Y/n]: ").strip().lower()
        if confirm in ("n", "no"):
            print("[INFO] Preset creation canceled.")
            sys.exit(0)

    os.makedirs(args.output_dir, exist_ok=True)
    out_file = os.path.join(args.output_dir, f"{pid}.yml")
    yaml_content = build_preset_yaml(pid, inst_name, margins, typo, headings, cover, lang=lang)

    with open(out_file, "w", encoding="utf-8") as f:
        f.write(yaml_content)

    print(f"[3/3] [OK] Preset saved to: {out_file}")

    if args.apply:
        meta_file = "metadata.yml" if os.path.exists("metadata.yml") else ("templates/default/metadata.yml" if os.path.exists("templates/default/metadata.yml") else "metadata.yml")
        if os.path.exists(meta_file):
            with open(meta_file, "r", encoding="utf-8") as f:
                content = f.read()
            if re.search(r"^\s*preset:", content, re.M):
                content = re.sub(r"^\s*preset:.*", lambda _m: f'preset: "{pid}"', content, flags=re.M)
            elif re.search(r"^\s*margin_preset:", content, re.M):
                content = re.sub(r"^\s*margin_preset:.*", lambda _m: f'preset: "{pid}"', content, flags=re.M)
            elif re.search(r"^\.\.\.[ \t]*$", content, re.M):
                content = re.sub(r"^\.\.\.[ \t]*$", lambda _m: f'preset: "{pid}"\n...', content, count=1, flags=re.M)
            else:
                content += f'\npreset: "{pid}"\n'
            with open(meta_file, "w", encoding="utf-8") as f:
                f.write(content)
            print(f"[OK] Applied preset '{pid}' to metadata.yml")

    print("\nTo use this preset, run:")
    print(f"  nyerast preset apply {pid}")
    print("  nyerast build\n")


if __name__ == "__main__":
    main()
