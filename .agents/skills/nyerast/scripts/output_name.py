#!/usr/bin/env python3
"""output_name.py: Shared metadata.yml output_name resolver and path-safety validator."""

import os
import re


def strip_inline_yaml_comment(raw):
    in_single = False
    in_double = False
    out = []
    for i, ch in enumerate(raw):
        if ch == "'" and not in_double:
            in_single = not in_single
            out.append(ch)
            continue
        if ch == '"' and not in_single:
            in_double = not in_double
            out.append(ch)
            continue
        if ch == "#" and not in_single and not in_double and (i == 0 or raw[i - 1].isspace()):
            break
        out.append(ch)
    val = "".join(out).strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
        val = val[1:-1]
    return val.strip()


WINDOWS_RESERVED_NAMES = {
    "con", "prn", "aux", "nul",
    "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
    "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
}
FORBIDDEN_CHARS = set('/\\:<>"|?*&^%')


def resolve_output_name(target_dir):
    meta_path = os.path.join(target_dir, "metadata.yml")
    if not os.path.isfile(meta_path):
        return "Document"
    raw_val = None
    with open(meta_path, "r", encoding="utf-8") as f:
        for line in f.read().replace("\r", "").split("\n"):
            m = re.match(r"^output_name:\s*(.*)$", line)
            if m:
                raw_val = strip_inline_yaml_comment(m.group(1))
                break
    if raw_val is None:
        return "Document"
    if (
        not raw_val
        or any(ord(c) < 32 or ord(c) == 127 for c in raw_val)
        or any(ch in FORBIDDEN_CHARS for ch in raw_val)
        or ".." in raw_val
    ):
        raise ValueError(
            "Invalid output_name in metadata.yml: must be a safe filename without path separators, '..', shell/Windows-illegal characters, or control characters."
        )
    stem = re.sub(r"\.(pdf|docx)$", "", raw_val, flags=re.I).strip()
    if (
        not stem
        or stem in (".", "..")
        or stem.startswith(".")
        or stem.startswith("-")
        or stem.endswith(".")
        or any(ord(c) < 32 or ord(c) == 127 for c in stem)
        or any(ch in FORBIDDEN_CHARS for ch in stem)
        or ".." in stem
        or stem.split(".")[0].lower() in WINDOWS_RESERVED_NAMES
    ):
        raise ValueError(
            "Invalid output_name in metadata.yml: stem must not be empty, reserved, start with '.' or '-', or end with '.'."
        )
    return stem
