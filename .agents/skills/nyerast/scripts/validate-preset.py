#!/usr/bin/env python3
"""validate-preset.py: Validator and linter for academic preset YAML files."""

import argparse
import glob
import os
import re
import sys

DIM_REGEX = re.compile(r"^[0-9]+(\.[0-9]+)?(cm|mm|in|pt)$", re.I)
PT_REGEX = re.compile(r"^[0-9]+(\.[0-9]+)?pt$", re.I)


def parse_simple_yaml(filepath):
    try:
        import yaml
        with open(filepath, "r", encoding="utf-8") as f:
            content = yaml.safe_load(f)
            if isinstance(content, dict):
                return {str(k): ("" if v is None else str(v)) for k, v in content.items()}
    except (ImportError, ModuleNotFoundError):
        pass

    data = {}
    with open(filepath, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if ":" in line:
                key, val = line.split(":", 1)
                key = key.strip()
                val = val.strip()
                if val.startswith('"'):
                    end_quote = val.find('"', 1)
                    val = val[1:end_quote] if end_quote != -1 else val.strip('"')
                elif val.startswith("'"):
                    end_quote = val.find("'", 1)
                    val = val[1:end_quote] if end_quote != -1 else val.strip("'")
                else:
                    val = val.split("#")[0].strip()
                data[key] = val
    return data


def validate_preset_file(filepath):
    errors = []
    if not os.path.isfile(filepath):
        return [f"File '{filepath}' not found."]

    try:
        data = parse_simple_yaml(filepath)
    except Exception as e:
        return [f"Failed to parse YAML: {e}"]

    expected_id = os.path.basename(filepath).rsplit(".", 1)[0]
    pid = data.get("preset_id")
    if not pid:
        errors.append("Required field 'preset_id' is missing.")
    elif pid != expected_id:
        errors.append(f"'preset_id' ('{pid}') does not match filename ('{expected_id}').")

    if not data.get("name"):
        errors.append("Required field 'name' is missing or empty.")

    for m in ["margin_top", "margin_bottom", "margin_left", "margin_right"]:
        val = data.get(m)
        if not val:
            errors.append(f"Margin field '{m}' is required.")
        elif not DIM_REGEX.match(val):
            errors.append(f"Invalid unit format for '{m}': '{val}' (expected e.g. '4cm', '2.5cm', '12pt').")

    if not data.get("font_family"):
        errors.append("Field 'font_family' is required.")

    fs = data.get("font_size")
    if not fs:
        errors.append("Field 'font_size' is required.")
    elif not PT_REGEX.match(fs):
        errors.append(f"Invalid 'font_size' format: '{fs}' (expected e.g. '12pt').")

    ls = data.get("line_spacing")
    if not ls:
        errors.append("Field 'line_spacing' is required.")

    ind = data.get("first_line_indent")
    if not ind:
        errors.append("Field 'first_line_indent' is required.")
    elif not DIM_REGEX.match(ind):
        errors.append(f"Invalid 'first_line_indent' format: '{ind}' (expected e.g. '1.25cm').")

    fmt = data.get("heading_chapter_num_format")
    if fmt and fmt not in ("roman", "arabic"):
        errors.append(f"'heading_chapter_num_format' must be 'roman' or 'arabic', got '{fmt}'.")

    for b in ["heading_sub_dot", "heading_subsub_dot", "cover_show_lecturer"]:
        if b in data and str(data[b]).lower() not in ("true", "false"):
            errors.append(f"Field '{b}' must be a boolean (true/false), got '{data[b]}'.")

    if "lang" in data and str(data["lang"]).strip().lower() not in ("en", "id"):
        errors.append(f"Field 'lang' must be 'en' or 'id', got '{data['lang']}'.")

    return errors


def main():
    parser = argparse.ArgumentParser(description="Linter and validator for Nyerast academic preset YAML files.")
    parser.add_argument("files", nargs="*", help="Path to preset YAML files to validate")
    parser.add_argument("--all", action="store_true", help="Validate all presets in presets/")
    parser.add_argument("--dir", default="presets", help="Presets directory (default: presets/)")

    args = parser.parse_args()

    presets_dir = args.dir
    if presets_dir == "presets" and not os.path.isdir(presets_dir):
        pkg_presets = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "presets")
        if os.path.isdir(pkg_presets):
            presets_dir = pkg_presets

    target_files = []
    if args.all or not args.files:
        target_files = sorted(glob.glob(os.path.join(presets_dir, "*.yml")))
    else:
        for f in args.files:
            if not f.endswith(".yml"):
                f = os.path.join(presets_dir, f"{f}.yml")
            target_files.append(f)

    if not target_files:
        print(f"[WARN] No preset YAML files found in '{presets_dir}'.")
        sys.exit(0)

    print("=" * 60)
    print("               NYERAST - PRESET VALIDATOR")
    print("=" * 60)

    total = len(target_files)
    passed = 0
    failed = 0

    for f in target_files:
        try:
            rel_path = os.path.relpath(f)
        except ValueError:
            rel_path = f
        errors = validate_preset_file(f)
        if not errors:
            print(f"  [OK] {rel_path}")
            passed += 1
        else:
            print(f"  [FAIL] {rel_path}:")
            for err in errors:
                print(f"         - {err}")
            failed += 1

    print("=" * 60)
    print(f"Result: {passed} valid, {failed} error(s) out of {total} preset(s).")
    print("=" * 60)

    sys.exit(1 if failed > 0 else 0)


if __name__ == "__main__":
    main()
