#!/usr/bin/env python3
"""bundle.py: Package compiled PDF, DOCX, and Markdown sources into a release zip archive."""

import glob
import os
import shutil
import subprocess
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from output_name import resolve_output_name

GREEN = "\033[0;32m"
BLUE = "\033[0;34m"
CYAN = "\033[0;36m"
BOLD = "\033[1m"
NC = "\033[0m"


def main():
    pos_args = [a for a in sys.argv[1:] if not a.startswith("-")]

    orig_cwd = os.getcwd()
    target_dir = orig_cwd
    pkg_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if pos_args:
        target_dir = os.path.abspath(pos_args[0])
    elif not (os.path.isfile(os.path.join(target_dir, "metadata.yml")) or os.path.isdir(os.path.join(target_dir, "chapters"))):
        tpl_dir = os.path.join(pkg_root, "templates", "default")
        if os.path.isfile(os.path.join(tpl_dir, "metadata.yml")):
            target_dir = tpl_dir
        elif os.path.isfile(os.path.join(pkg_root, "metadata.yml")):
            target_dir = pkg_root

    try:
        output_name = resolve_output_name(target_dir)
    except ValueError as err:
        print(f"[ERROR] {err}", file=sys.stderr)
        return 1

    os.chdir(target_dir)
    pdf_name = f"{output_name}.pdf"
    docx_name = f"{output_name}.docx"

    print(f"{CYAN}{BOLD}")
    print("  ========================================================")
    print("                 NYERAST - BUNDLE PACKAGER                ")
    print("  ========================================================")
    print(f"{NC}")

    if not os.path.isfile(pdf_name) or not os.path.isfile(docx_name):
        print(f"  {BLUE}[1/3] Building PDF and DOCX deliverables...{NC}")
        cli_entry = os.path.join(pkg_root, "bin", "nyerast.js")
        node_bin = shutil.which("node")
        nyerast_bin = shutil.which("nyerast")
        if os.path.isfile(cli_entry) and node_bin:
            ret = subprocess.run([node_bin, cli_entry, "build", target_dir]).returncode
        elif nyerast_bin:
            ret = subprocess.run([nyerast_bin, "build", target_dir]).returncode
        else:
            print("[ERROR] Neither 'node' (with bin/nyerast.js) nor 'nyerast' CLI was found on PATH.", file=sys.stderr)
            return 1
        if ret != 0:
            print("Failed to compile document deliverables for bundling.")
            return 1
    else:
        print(f"  {GREEN}[OK]{NC} {pdf_name} and {docx_name} are ready for packaging.")

    out_dirs = [os.path.join(target_dir, "dist")]
    if not (os.path.exists(orig_cwd) and os.path.samefile(orig_cwd, target_dir)):
        out_dirs.append(os.path.join(orig_cwd, "dist"))

    for od in out_dirs:
        os.makedirs(od, exist_ok=True)
    archive_name = f"{output_name}-Bundle.zip"
    zip_path = os.path.join(out_dirs[0], archive_name)

    files_to_pack = [
        pdf_name,
        docx_name,
        "metadata.yml",
        "references.bib",
        "cover.md",
    ]

    for f in sorted(glob.glob("chapters/*.md")):
        files_to_pack.append(f)

    for img_dir in ("gambar", "images"):
        if os.path.isdir(img_dir):
            for f in sorted(glob.glob(os.path.join(img_dir, "**", "*"), recursive=True)):
                if os.path.isfile(f):
                    files_to_pack.append(f)

    print(f"  {BLUE}[2/3] Compressing files into {zip_path}...{NC}")
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in files_to_pack:
            if os.path.isfile(f):
                zf.write(f, arcname=f)
                sz = os.path.getsize(f) / 1024
                print(f"    + {f:<30} ({sz:.1f} KB)")

    for od in out_dirs[1:]:
        shutil.copy2(zip_path, os.path.join(od, archive_name))

    total_sz = os.path.getsize(zip_path) / 1024
    print("")
    print(f"  {GREEN}{BOLD}[3/3] BUNDLE CREATED SUCCESSFULLY!{NC}")
    print(f"  * Archive Path : {CYAN}{BOLD}{os.path.abspath(zip_path)}{NC}")
    print(f"  * Archive Size : {total_sz:.1f} KB ({len(files_to_pack)} files)")
    print("  ========================================================")
    return 0


if __name__ == "__main__":
    sys.exit(main())
