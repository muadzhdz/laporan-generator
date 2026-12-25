#!/usr/bin/env python3

import argparse
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

CROSSREF_DELAY_SECONDS = 0.15


def default_cache_path():
    xdg = os.environ.get("XDG_CACHE_HOME")
    if xdg:
        return os.path.abspath(os.path.join(xdg, "nyerast", "doi_cache.json"))
    home = os.path.expanduser("~")
    if home and os.path.isdir(home):
        return os.path.abspath(os.path.join(home, ".cache", "nyerast", "doi_cache.json"))
    return os.path.abspath(os.path.join(tempfile.gettempdir(), "nyerast", "doi_cache.json"))

def resolve_version():
    current = os.path.dirname(os.path.abspath(__file__))
    for _ in range(7):
        pkg_path = os.path.join(current, "package.json")
        if os.path.isfile(pkg_path):
            try:
                with open(pkg_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if data.get("name") == "nyerast" and data.get("version"):
                    return data["version"]
            except Exception:
                pass
        parent = os.path.dirname(current)
        if parent == current:
            break
        current = parent
    return "0.1.1"


USER_AGENT = f"Nyerast/{resolve_version()} (https://github.com/muadzhdz/nyerast; mailto:contact@muadz.dev)"

MAX_RESPONSE_BYTES = 2 * 1024 * 1024
DOI_PATTERN = re.compile(r"^10\.\d{4,9}/\S+$")


def load_cache(cache_path):
    if os.path.isfile(cache_path):
        try:
            with open(cache_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}
    return {}

def save_cache(cache_path, cache_data):
    try:
        cache_dir = os.path.dirname(os.path.abspath(cache_path))
        if cache_dir:
            os.makedirs(cache_dir, exist_ok=True)
        with open(cache_path, "w", encoding="utf-8") as f:
            json.dump(cache_data, f, indent=2)
    except Exception:
        pass

def extract_bibtex_field(body, field_name):
    match = re.search(rf"\b{field_name}\s*=\s*", body, re.IGNORECASE)
    if not match:
        return None
    pos = match.end()
    n = len(body)
    if pos >= n:
        return None
    ch = body[pos]
    if ch == "{":
        depth = 0
        start = pos + 1
        i = pos
        while i < n:
            if body[i] == "{":
                depth += 1
            elif body[i] == "}":
                depth -= 1
                if depth == 0:
                    return re.sub(r"\s+", " ", body[start:i]).strip()
            i += 1
        return None
    if ch == '"':
        start = pos + 1
        i = start
        while i < n:
            if body[i] == '"' and (i == start or body[i - 1] != "\\"):
                return re.sub(r"\s+", " ", body[start:i]).strip()
            i += 1
        return None
    end = pos
    while end < n and body[end] not in ",}\r\n":
        end += 1
    val = body[pos:end].strip()
    return val if val else None


def parse_bib_file(bib_path):
    entries = []
    with open(bib_path, "r", encoding="utf-8", errors="replace") as f:
        content = f.read()
    raw_entries = re.split(r"@([a-zA-Z]+)\s*\{", content)
    for i in range(1, len(raw_entries), 2):
        entry_type = raw_entries[i].strip().lower()
        if entry_type in {"comment", "preamble", "string"}:
            continue
        body = raw_entries[i + 1] if i + 1 < len(raw_entries) else ""
        lines = body.split("\n")
        first_line = lines[0].strip()
        key_match = re.match(r"([^,]+),", first_line)
        if not key_match:
            continue
        citation_key = key_match.group(1).strip()
        doi = extract_bibtex_field(body, "doi")
        title = extract_bibtex_field(body, "title") or ""
        year_raw = extract_bibtex_field(body, "year") or ""
        year_match = re.search(r"([0-9]{4})", year_raw)
        year = year_match.group(1) if year_match else ""
        author = extract_bibtex_field(body, "author") or ""
        entries.append({
            "key": citation_key,
            "type": entry_type,
            "doi": doi,
            "title": title,
            "year": year,
            "author": author,
        })
    return entries

def clean_doi(doi):
    raw = str(doi).strip()
    raw = re.sub(r"^https?://(dx\.)?doi\.org/", "", raw, flags=re.IGNORECASE)
    if not DOI_PATTERN.match(raw) or ".." in raw or any(ch in raw for ch in ("?", "#", "\\")):
        return None
    return urllib.parse.quote(raw, safe="/")

def check_doi_crossref(doi, cache):
    cleaned = clean_doi(doi)
    if not cleaned:
        return {"valid": False, "status_code": 0, "error": "Invalid DOI format"}
    if cleaned in cache and isinstance(cache[cleaned], dict):
        return cache[cleaned]
    url = f"https://api.crossref.org/works/{cleaned}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=5) as response:
            status = getattr(response, "status", 200)
            if status == 200:
                raw_bytes = response.read(MAX_RESPONSE_BYTES + 1)
                if len(raw_bytes) > MAX_RESPONSE_BYTES:
                    return {"valid": False, "status_code": 200, "error": "Crossref response exceeded size limit"}
                data = json.loads(raw_bytes.decode("utf-8", errors="replace"))
                item = data.get("message", {}) if isinstance(data, dict) else {}
                cr_title = item.get("title", [""])[0] if item.get("title") else ""
                res = {
                    "valid": True,
                    "status_code": 200,
                    "crossref_title": cr_title,
                    "publisher": item.get("publisher", ""),
                }
                cache[cleaned] = res
                return res
            return {"valid": False, "status_code": status, "error": f"Unexpected HTTP {status}"}
    except urllib.error.HTTPError as e:
        res = {"valid": False, "status_code": e.code, "error": f"HTTP {e.code}"}
        if 400 <= e.code < 500 and e.code != 429:
            cache[cleaned] = res
        return res
    except Exception as e:
        return {"valid": False, "status_code": 0, "error": str(e)}

def find_bib_file(custom_path=None):
    if custom_path is not None:
        return os.path.abspath(custom_path) if os.path.isfile(custom_path) else None
    candidates = [
        "references.bib",
        "templates/default/references.bib",
        os.path.join(os.path.dirname(__file__), "..", "templates", "default", "references.bib"),
    ]
    for c in candidates:
        if os.path.isfile(c):
            return os.path.abspath(c)
    return None

def main():
    parser = argparse.ArgumentParser(description="Nyerast Crossref DOI Citation Verifier")
    parser.add_argument("--bib", default=None, help="Path to references.bib file")
    parser.add_argument("--json", action="store_true", help="Emit machine-readable JSON output")
    parser.add_argument("--cache", default=None, help="Path to DOI cache file")
    parser.add_argument("--offline", action="store_true", help="Use local cache only without outbound network requests")
    args = parser.parse_args()

    bib_path = find_bib_file(args.bib)
    if not bib_path:
        if args.json:
            print(json.dumps({"error": "references.bib file not found"}))
        else:
            print("references.bib file not found.")
        sys.exit(1)

    cache_path = args.cache if args.cache else default_cache_path()
    cache = load_cache(cache_path)
    workspace_offline_cache = {}
    if args.offline and not args.cache and os.path.isfile(".cache/doi_cache.json"):
        workspace_offline_cache = load_cache(".cache/doi_cache.json")
    entries = parse_bib_file(bib_path)

    verified_count = 0
    failed_count = 0
    unverified_count = 0
    non_doi_count = 0
    results = []

    network_calls = 0
    cache_dirty = False
    for entry in entries:
        doi = entry.get("doi")
        if not doi:
            non_doi_count += 1
            results.append({
                "key": entry["key"],
                "has_doi": False,
                "valid": True,
                "type": entry["type"],
                "title": entry["title"],
                "note": "Primary non-DOI document",
            })
            continue
        cleaned = clean_doi(doi)
        if not cleaned:
            failed_count += 1
            results.append({
                "key": entry["key"],
                "doi": doi,
                "has_doi": True,
                "valid": False,
                "status_code": 0,
                "error": "Invalid DOI format",
            })
            continue
        if args.offline:
            cached = cache.get(cleaned) or workspace_offline_cache.get(cleaned)
            if isinstance(cached, dict) and cached.get("valid") is True:
                verified_count += 1
                results.append({"key": entry["key"], "doi": doi, "has_doi": True, "valid": True, "cached": True})
            elif isinstance(cached, dict) and cached.get("valid") is False:
                failed_count += 1
                results.append({
                    "key": entry["key"],
                    "doi": doi,
                    "has_doi": True,
                    "valid": False,
                    "cached": True,
                    "status_code": cached.get("status_code"),
                    "error": cached.get("error", "Cached invalid DOI"),
                })
            else:
                unverified_count += 1
                results.append({"key": entry["key"], "doi": doi, "has_doi": True, "valid": None, "note": "Offline unverified"})
            continue
        was_cached = cleaned in cache
        if not was_cached and network_calls > 0:
            time.sleep(CROSSREF_DELAY_SECONDS)
        check = check_doi_crossref(doi, cache)
        if not was_cached:
            network_calls += 1
            if cleaned in cache:
                cache_dirty = True
        if check.get("valid"):
            verified_count += 1
            results.append({
                "key": entry["key"],
                "doi": doi,
                "has_doi": True,
                "valid": True,
                "crossref_title": check.get("crossref_title", ""),
                "publisher": check.get("publisher", ""),
            })
        else:
            failed_count += 1
            results.append({
                "key": entry["key"],
                "doi": doi,
                "has_doi": True,
                "valid": False,
                "status_code": check.get("status_code"),
                "error": check.get("error", "Unknown error"),
            })

    if cache_dirty:
        save_cache(cache_path, cache)

    overall_status = "DEGRADED" if failed_count > 0 else ("INCOMPLETE" if unverified_count > 0 else "HEALTHY")

    if args.json:
        payload = {
            "bib_path": bib_path,
            "total_entries": len(entries),
            "verified_dois": verified_count,
            "failed_dois": failed_count,
            "unverified_dois": unverified_count,
            "non_doi_entries": non_doi_count,
            "status": overall_status,
            "results": results,
        }
        print(json.dumps(payload, indent=2))
        sys.exit(1 if failed_count > 0 else 0)

    try:
        display_bib = os.path.relpath(bib_path)
    except ValueError:
        display_bib = bib_path

    print("=" * 70)
    print("               NYERAST - CITATION DOI VERIFIER")
    print("=" * 70)
    print(f"BibTeX File  : {display_bib}")
    print(f"Total Entries: {len(entries)} (DOI: {verified_count + failed_count + unverified_count}, Non-DOI: {non_doi_count})")
    print("-" * 70)
    for r in results:
        k = r["key"]
        if not r.get("has_doi"):
            print(f"[~] {k:24} | PRIMARY DOC (Non-DOI: Book / Regulation / Proceedings)")
        elif r.get("valid") is True:
            print(f"[+] {k:24} | VERIFIED HTTP 200 OK | DOI: {r.get('doi')}")
        elif r.get("valid") is None:
            print(f"[?] {k:24} | UNVERIFIED (OFFLINE) | DOI: {r.get('doi')}")
        else:
            print(f"[-] {k:24} | INVALID DOI | {r.get('error')} | DOI: {r.get('doi')}")
    print("-" * 70)
    if failed_count > 0:
        print(f"RESULT: WARNING! Found {failed_count} invalid or unreachable DOI(s).")
    elif unverified_count > 0:
        print(f"RESULT: OFFLINE VERIFICATION INCOMPLETE ({verified_count} verified, {unverified_count} not in local cache).")
    else:
        print(f"RESULT: 100% DOI CITATIONS VERIFIED ({verified_count} valid DOI(s), 0 failed)")
    print("=" * 70)
    sys.exit(1 if failed_count > 0 else 0)

if __name__ == "__main__":
    main()
