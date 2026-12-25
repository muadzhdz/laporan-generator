#!/usr/bin/env python3
"""report-doctor.py: Comprehensive document health and integrity audit for Nyerast."""

import glob
import json
import os
import re
import shutil
import subprocess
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
RED = "\033[0;31m"
BOLD = "\033[1m"
NC = "\033[0m"


VERSION_CMD_TIMEOUT = 5

VERSION_POLICIES = {
    "typst": {
        "min_version": (0, 14, 0),
        "min_label": "0.14.0",
        "hard_min_version": (0, 13, 0),
        "hard_min_label": "0.13.0",
        "recommended_label": "0.15+",
        "upgrade_hint": "Upgrade Typst to 0.14+ (0.15+ recommended) via `nyerast setup` or https://typst.app/",
    },
    "pandoc": {
        "min_version": (3, 7, 0),
        "min_label": "3.7.0",
        "hard_min_version": (3, 1, 2),
        "hard_min_label": "3.1.2",
        "recommended_label": None,
        "upgrade_hint": "Upgrade Pandoc to 3.7+ via `nyerast setup` or https://pandoc.org/",
    },
}


def parse_version_tuple(raw_text):
    if not raw_text:
        return None, None
    match = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?", raw_text)
    if not match:
        return None, None
    parts = [int(p) for p in match.groups() if p is not None]
    version_str = ".".join(str(p) for p in parts)
    padded = tuple(parts + [0] * max(0, 3 - len(parts)))
    return padded, version_str


def get_tool_version(cmd, timeout=VERSION_CMD_TIMEOUT):
    try:
        proc = subprocess.run(
            [cmd, "--version"],
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        output = (proc.stdout or "") + "\n" + (proc.stderr or "")
        first_line = next((ln.strip() for ln in output.splitlines() if ln.strip()), "")
        _, version_str = parse_version_tuple(first_line)
        return version_str
    except (subprocess.TimeoutExpired, OSError):
        return None


def evaluate_tool_version(cmd, version_str):
    policy = VERSION_POLICIES.get(cmd)
    if not policy:
        return "ok", None, None

    min_label = policy["min_label"]
    if not version_str:
        return (
            "unknown",
            min_label,
            f"Could not detect version (minimum {min_label}). {policy['upgrade_hint']}",
        )

    parsed, _ = parse_version_tuple(version_str)
    if parsed is None:
        return (
            "unknown",
            min_label,
            f"Unrecognized version '{version_str}' (minimum {min_label}). {policy['upgrade_hint']}",
        )

    if parsed < policy["hard_min_version"]:
        return (
            "error",
            min_label,
            f"Unsupported version (< {policy['hard_min_label']} hard minimum, compilation will fail). {policy['upgrade_hint']}",
        )

    if parsed < policy["min_version"]:
        rec = policy.get("recommended_label")
        rec_note = f" ({rec} recommended)" if rec and rec != f"{min_label}+" else ""
        return (
            "warn",
            min_label,
            f"Below minimum {min_label}{rec_note}. {policy['upgrade_hint']}",
        )

    return "ok", min_label, None


def check_dependencies():
    python_command = os.path.basename(sys.executable)
    tools = [
        ("pandoc", "Pandoc Document Engine", True),
        ("typst", "Typst Typesetting Engine", True),
        (python_command, "Python 3 Runtime", True),
        ("magick", "ImageMagick 7", False),
        ("convert", "ImageMagick 6", False),
        ("pdftotext", "Poppler PDF Utils", False),
        ("soffice", "LibreOffice", False),
    ]

    results = []
    has_im = False
    for cmd, name, req in tools:
        found = sys.version_info.major == 3 if name == "Python 3 Runtime" else shutil.which(cmd) is not None
        if "ImageMagick" in name and found:
            has_im = True
        results.append((cmd, name, req, found))

    return results, has_im


def check_citations(bib_path, markdown_files):
    bib_keys = set()
    if os.path.isfile(bib_path):
        with open(bib_path, "r", encoding="utf-8", errors="ignore") as f:
            bib_keys = {
                key
                for entry_type, key in re.findall(r"@([a-zA-Z]+)\s*\{\s*([a-zA-Z0-9_:-]+)\s*,", f.read())
                if entry_type.lower() not in {"comment", "preamble", "string"}
            }

    cited_keys = {}
    citation_re = re.compile(r"(?<![a-zA-Z0-9._%+])(?<!\w-)@([a-zA-Z0-9_:-]+)")
    for mf in markdown_files:
        with open(mf, "r", encoding="utf-8", errors="ignore") as f:
            in_code_block = False
            for line_no, line in enumerate(f, 1):
                stripped = line.lstrip()
                if stripped.startswith("```") or stripped.startswith("~~~"):
                    in_code_block = not in_code_block
                    continue
                if in_code_block:
                    continue
                clean_line = re.sub(r"`.*?`", "", line)
                matches = citation_re.findall(clean_line)
                for m in matches:
                    if m not in cited_keys:
                        cited_keys[m] = []
                    cited_keys[m].append((os.path.basename(mf), line_no))

    missing_keys = {}
    for key, locs in cited_keys.items():
        if key not in bib_keys:
            missing_keys[key] = locs

    orphan_keys = bib_keys - set(cited_keys.keys())

    return bib_keys, cited_keys, missing_keys, orphan_keys


def check_images(markdown_files, base_dir=None):
    broken_images = []
    total_images = 0
    for mf in markdown_files:
        with open(mf, "r", encoding="utf-8", errors="ignore") as f:
            in_code_block = False
            for line_no, line in enumerate(f, 1):
                stripped = line.lstrip()
                if stripped.startswith("```") or stripped.startswith("~~~"):
                    in_code_block = not in_code_block
                    continue
                if in_code_block:
                    continue
                clean_line = re.sub(r"`.*?`", "", line)
                matches = re.findall(r"!\[.*?\]\((.*?)\)", clean_line)
                for img_path in matches:
                    total_images += 1
                    raw_target = img_path.strip()
                    if not raw_target:
                        broken_images.append(("", os.path.basename(mf), line_no))
                        continue
                    if raw_target.startswith("<") and ">" in raw_target:
                        clean_path = raw_target[1:raw_target.index(">")].strip()
                    else:
                        parts = raw_target.split()
                        clean_path = parts[0].strip("<>\"'") if parts else ""
                    if not clean_path:
                        broken_images.append(("", os.path.basename(mf), line_no))
                        continue
                    if clean_path.startswith(("http://", "https://", "data:")):
                        continue
                    candidate = clean_path
                    if base_dir and not os.path.isabs(clean_path):
                        candidate = os.path.join(base_dir, clean_path)
                    if not os.path.isfile(candidate):
                        broken_images.append((clean_path, os.path.basename(mf), line_no))
    return total_images, broken_images


def load_known_metadata_keys(pkg_root=None):
    known = {
        "title", "subtitle", "author", "lecturer", "lecturer_label", "course",
        "institution", "faculty", "department", "city", "year", "date", "preset",
        "margin_preset", "doc_type", "citation_style", "csl", "lang", "output_name",
        "list_of_figures", "list_of_tables", "daftar_gambar", "daftar_tabel",
        "abstract_id", "keywords_id", "abstract_en", "keywords_en", "approval",
        "bibliography", "reference-section-title", "reference_section_title", "toc_title", "lof_title",
        "lot_title", "figure_supplement", "table_supplement", "listing_supplement",
    }
    root = pkg_root or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    schema_candidates = [
        os.path.join(root, "docs", "metadata.schema.json"),
        os.path.join(root, ".agents", "skills", "nyerast", "references", "metadata.schema.json"),
    ]
    for sp in schema_candidates:
        if os.path.isfile(sp):
            try:
                with open(sp, "r", encoding="utf-8") as f:
                    schema = json.load(f)
                known.update(schema.get("properties", {}).keys())
                break
            except Exception:
                pass
    return known


def check_metadata_keys(meta_path, pkg_root=None):
    if not os.path.isfile(meta_path):
        return []
    known = load_known_metadata_keys(pkg_root)
    unknown = []
    with open(meta_path, "r", encoding="utf-8", errors="ignore") as f:
        for raw_line in f:
            line = raw_line.rstrip("\r\n")
            if not line.strip() or line.strip().startswith("#") or line.strip() in ("---", "..."):
                continue
            if line[0].isspace():
                continue
            m = re.match(r"^([A-Za-z0-9_-]+)\s*:(.*)$", line)
            if m:
                key = m.group(1)
                if key not in known and key not in unknown:
                    unknown.append(key)
    return unknown


def detect_doc_type(meta_path, pkg_root=None):
    if not os.path.isfile(meta_path):
        return "thesis"
    preset_id = None
    with open(meta_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            m_dt = re.match(r"^\s*doc_type:\s*[\"']?([a-zA-Z_-]+)[\"']?", line)
            if m_dt:
                return m_dt.group(1).strip().lower()
            m_pr = re.match(r"^\s*preset:\s*[\"']?([a-zA-Z0-9_-]+)[\"']?", line)
            if m_pr:
                preset_id = m_pr.group(1).strip()
    if preset_id and pkg_root:
        candidates = [
            os.path.join(pkg_root, "presets", f"{preset_id}.yml"),
            os.path.join(pkg_root, ".agents", "skills", "nyerast", "resources", "presets", f"{preset_id}.yml"),
        ]
        for candidate in candidates:
            if os.path.isfile(candidate):
                with open(candidate, "r", encoding="utf-8", errors="ignore") as pf:
                    for line in pf:
                        m_dt = re.match(r"^\s*doc_type:\s*[\"']?([a-zA-Z_-]+)[\"']?", line)
                        if m_dt:
                            return m_dt.group(1).strip().lower()
    return "thesis"


def check_style_anomalies(markdown_files):
    anomalies = []
    box_draw_regex = re.compile(r"[┌─┐│└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬]")
    manual_num_regex = re.compile(r"^#{2,4}\s+[0-9]+(\.[0-9]+)+")

    for mf in markdown_files:
        with open(mf, "r", encoding="utf-8", errors="ignore") as f:
            in_code_block = False
            for line_no, line in enumerate(f, 1):
                stripped = line.lstrip()
                if stripped.startswith("```") or stripped.startswith("~~~"):
                    in_code_block = not in_code_block
                    continue
                if box_draw_regex.search(line):
                    anomalies.append((os.path.basename(mf), line_no, "Box-drawing characters detected (use Markdown tables or ASCII)"))
                if not in_code_block and manual_num_regex.search(line):
                    anomalies.append((os.path.basename(mf), line_no, f"Manual heading numbering detected: '{line.strip()}'"))
    return anomalies


def main():
    json_mode = "--json" in sys.argv
    pos_args = [a for a in sys.argv[1:] if not a.startswith("-")]

    pkg_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    pkg_tpl = os.path.join(pkg_root, "templates", "default")

    target_dir = os.getcwd()
    if pos_args:
        target_dir = os.path.abspath(pos_args[0])
        if not os.path.isdir(target_dir):
            if json_mode:
                print(json.dumps({"status": "ERROR", "error": f"Directory not found: {target_dir}"}))
            else:
                print(f"{RED}[ERROR]{NC} Directory not found: {target_dir}", file=sys.stderr)
            return 1

    if not (os.path.isfile(os.path.join(target_dir, "metadata.yml")) or os.path.isdir(os.path.join(target_dir, "chapters"))):
        tpl_dir = os.path.join(target_dir, "templates", "default")
        if os.path.isfile(os.path.join(tpl_dir, "metadata.yml")):
            target_dir = tpl_dir
        elif not pos_args:
            if os.path.isfile(os.path.join(pkg_tpl, "metadata.yml")):
                target_dir = pkg_tpl
            elif os.path.isfile(os.path.join(pkg_root, "metadata.yml")):
                target_dir = pkg_root

    if not json_mode:
        print(f"{CYAN}{BOLD}")
        print("  ========================================================")
        print("               NYERAST - DOCUMENT DOCTOR & AUDIT          ")
        print("  ========================================================")
        print(f"{NC}")

    errors = 0
    warnings = 0

    if not json_mode:
        print(f"  {BLUE}{BOLD}[1/4] Toolchain & System Dependencies{NC}")
    deps, has_im = check_dependencies()
    dep_list = []
    for cmd, name, req, found in deps:
        if "ImageMagick" in name:
            continue
        version = None
        min_version = VERSION_POLICIES[cmd]["min_label"] if cmd in VERSION_POLICIES else None
        version_status = None
        version_message = None

        if found:
            if name == "Python 3 Runtime":
                version = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
                min_version = "3.0.0"
                version_status = "ok"
            elif cmd in VERSION_POLICIES:
                version = get_tool_version(cmd)
                version_status, min_version, version_message = evaluate_tool_version(cmd, version)

        entry = {
            "command": cmd,
            "name": name,
            "required": req,
            "found": found,
            "version": version,
            "min_version": min_version,
        }
        if version_status is not None:
            entry["version_status"] = version_status
        if version_message is not None:
            entry["version_message"] = version_message
        dep_list.append(entry)

        if not json_mode:
            if found:
                ver_label = f"{cmd} {version}" if version else cmd
                if version_status == "error":
                    print(f"    {RED}[FAIL]{NC} {name:<24}: Installed ({ver_label}) - {version_message}")
                elif version_status in ("warn", "unknown"):
                    print(f"    {YELLOW}[WARN]{NC} {name:<24}: Installed ({ver_label}) - {version_message}")
                else:
                    print(f"    {GREEN}[OK]{NC} {name:<26}: Installed ({ver_label})")
            else:
                if req:
                    print(f"    {RED}[FAIL]{NC} {name:<24}: NOT FOUND (Required)")
                else:
                    print(f"    {YELLOW}[INFO]{NC} {name:<24}: Not found (Optional)")
        if not found and req:
            errors += 1
        elif found and version_status == "error":
            errors += 1
        elif found and version_status in ("warn", "unknown"):
            warnings += 1

    dep_list.append({
        "command": "magick/convert",
        "name": "ImageMagick",
        "required": False,
        "found": has_im,
        "version": None,
        "min_version": None,
    })
    if not json_mode:
        if has_im:
            print(f"    {GREEN}[OK]{NC} {'ImageMagick':<26}: Installed")
        else:
            print(f"    {YELLOW}[INFO]{NC} {'ImageMagick':<24}: Not found (Optional for PNG alpha flattening)")
        print("")

    if not json_mode:
        print(f"  {BLUE}{BOLD}[2/4] Workspace Structure & Required Files{NC}")
    doc_type = detect_doc_type(os.path.join(target_dir, "metadata.yml"), pkg_root)
    author_files = ["metadata.yml", "references.bib"] if doc_type == "journal" else ["metadata.yml", "references.bib", "cover.md"]
    engine_files = ["template.typ", "reference.docx", "docx.lua"]
    file_status = []

    for rf in author_files:
        exists = os.path.isfile(os.path.join(target_dir, rf))
        file_status.append({"file": rf, "found": exists, "source": "local" if exists else None})
        if not json_mode:
            if exists:
                print(f"    {GREEN}[OK]{NC} File {rf}")
            else:
                print(f"    {RED}[FAIL]{NC} File {rf} NOT FOUND")
        if not exists:
            errors += 1

    for ef in engine_files:
        local_exists = os.path.isfile(os.path.join(target_dir, ef))
        bundled_exists = os.path.isfile(os.path.join(pkg_tpl, ef)) or os.path.isfile(os.path.join(pkg_root, ".agents", "skills", "nyerast", "resources", ef))
        exists = local_exists or bundled_exists
        source = "local" if local_exists else ("bundled" if bundled_exists else None)
        file_status.append({"file": ef, "found": exists, "source": source})
        if not json_mode:
            if local_exists:
                print(f"    {GREEN}[OK]{NC} Engine file {ef} (local)")
            elif bundled_exists:
                print(f"    {GREEN}[OK]{NC} Engine file {ef} (bundled)")
            else:
                print(f"    {RED}[FAIL]{NC} Engine file {ef} NOT FOUND")
        if not exists:
            errors += 1

    unknown_meta_keys = check_metadata_keys(os.path.join(target_dir, "metadata.yml"), pkg_root)
    if unknown_meta_keys:
        for uk in unknown_meta_keys:
            if not json_mode:
                print(f"    {YELLOW}[WARN]{NC} Unknown metadata.yml key: '{uk}' (check docs/metadata-schema.md)")
            warnings += 1

    chapter_files = sorted(glob.glob(os.path.join(glob.escape(target_dir), "chapters", "*.md")))
    if not json_mode:
        if chapter_files:
            print(f"    {GREEN}[OK]{NC} Directory chapters/ ({len(chapter_files)} chapters found)")
        else:
            print(f"    {RED}[FAIL]{NC} No Markdown files found in chapters/")
    if not chapter_files:
        errors += 1
    if not json_mode:
        print("")

    if not json_mode:
        print(f"  {BLUE}{BOLD}[3/4] Citations & Bibliography Integrity{NC}")
    bib_keys, cited_keys, missing_keys, orphan_keys = check_citations(os.path.join(target_dir, "references.bib"), chapter_files)
    if not json_mode:
        print(f"    * Total .bib entries    : {len(bib_keys)}")
        print(f"    * Unique cited keys     : {len(cited_keys)}")

    if missing_keys:
        for k, locs in missing_keys.items():
            loc_str = ", ".join([f"{f}:{l}" for f, l in locs])
            if not json_mode:
                print(f"    {RED}[ERROR]{NC} Citation '@{k}' NOT FOUND in references.bib ({loc_str})")
            errors += 1
    elif not json_mode:
        print(f"    {GREEN}[OK]{NC} All cited keys exist in references.bib")

    if orphan_keys:
        if not json_mode:
            print(f"    {YELLOW}[WARN]{NC} {len(orphan_keys)} entries in references.bib are not cited in text:")
            for ok in list(orphan_keys)[:5]:
                print(f"      - @{ok}")
            if len(orphan_keys) > 5:
                print(f"      - ... and {len(orphan_keys) - 5} more")
        warnings += 1
    if not json_mode:
        print("")

    if not json_mode:
        print(f"  {BLUE}{BOLD}[4/4] Images & Typography Anomalies{NC}")
    total_imgs, broken_imgs = check_images(chapter_files, base_dir=target_dir)
    if broken_imgs:
        for p, f, l in broken_imgs:
            if not json_mode:
                print(f"    {RED}[ERROR]{NC} Image file not found: '{p}' (at {f}:{l})")
            errors += 1
    elif not json_mode:
        print(f"    {GREEN}[OK]{NC} All local image links ({total_imgs} images) exist on disk")

    anomalies = check_style_anomalies(chapter_files)
    if anomalies:
        for f, l, msg in anomalies:
            if not json_mode:
                print(f"    {YELLOW}[WARN]{NC} {f}:{l} - {msg}")
            warnings += 1
    elif not json_mode:
        print(f"    {GREEN}[OK]{NC} No manual heading numbering or box-drawing characters found")
    if not json_mode:
        print("")

    score = 100 if (errors == 0 and warnings == 0) else (95 if errors == 0 else max(0, 90 - errors * 15 - warnings * 5))
    status_label = "HEALTHY" if errors == 0 and warnings == 0 else ("WARNING" if errors == 0 else "ERROR")

    if json_mode:
        result = {
            "status": status_label,
            "score": score,
            "errors_count": errors,
            "warnings_count": warnings,
            "target_dir": target_dir,
            "dependencies": dep_list,
            "required_files": file_status,
            "unknown_metadata_keys": unknown_meta_keys,
            "chapters_count": len(chapter_files),
            "chapters": [os.path.basename(c) for c in chapter_files],
            "citations": {
                "bib_count": len(bib_keys),
                "cited_count": len(cited_keys),
                "missing_keys": {k: [f"{f}:{l}" for f, l in locs] for k, locs in missing_keys.items()},
                "orphan_keys": list(orphan_keys),
            },
            "images": {
                "total": total_imgs,
                "broken": [{"path": p, "file": f, "line": l} for p, f, l in broken_imgs],
            },
            "anomalies": [{"file": f, "line": l, "message": msg} for f, l, msg in anomalies],
        }
        print(json.dumps(result, indent=2))
        return 1 if errors > 0 else 0

    print("  ========================================================")
    if errors == 0 and warnings == 0:
        print(f"  {GREEN}{BOLD}STATUS: HEALTHY (100/100) - READY TO PUBLISH{NC}")
    elif errors == 0:
        print(f"  {YELLOW}{BOLD}STATUS: HEALTHY WITH WARNINGS (95/100) - {warnings} warnings detected{NC}")
    else:
        print(f"  {RED}{BOLD}STATUS: ISSUES FOUND - {errors} errors, {warnings} warnings{NC}")
    print("  ========================================================")

    return 1 if errors > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
