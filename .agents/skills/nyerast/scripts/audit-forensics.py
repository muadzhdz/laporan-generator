#!/usr/bin/env python3

import argparse
import glob
import json
import math
import os
import re
import sys

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

CLICHE_PATTERNS_ID = [
    r"\bkrusial\b",
    r"\bkomprehensif\b",
    r"\bmenyeluruh\b",
    r"\blanskap\b",
    r"\bmemainkan peran penting\b",
    r"\bperan krusial\b",
    r"\bselaras dengan\b",
    r"\bdalam era\b",
    r"\btak terbantahkan\b",
    r"\bpatut dicatat\b",
    r"\bsecara signifikan\b",
    r"\bmenyoroti pentingnya\b",
    r"\btitik balik penting\b",
    r"\bsecara mendalam\b",
    r"\btidak dapat dipungkiri\b",
]

CLICHE_PATTERNS_EN = [
    r"\bcrucial\b",
    r"\bcomprehensive\b",
    r"\blandscape\b",
    r"\btestament\b",
    r"\bpivotal\b",
    r"\bdelve\b",
    r"\btapestry\b",
    r"\bbeacon\b",
    r"\bfurthermore\b",
    r"\bmoreover\b",
    r"\bit is important to note\b",
    r"\bplays a crucial role\b",
    r"\bseamlessly\b",
    r"\bin today's\b",
]

FORMULAIC_STARTERS = [
    r"^selain itu\b",
    r"^namun demikian\b",
    r"^oleh karena itu\b",
    r"^di sisi lain\b",
    r"^dengan demikian\b",
    r"^sehubungan dengan itu\b",
    r"^dalam hal ini\b",
    r"^furthermore\b",
    r"^moreover\b",
    r"^in addition\b",
    r"^however\b",
    r"^consequently\b",
]

STRUCTURAL_TELL_PATTERNS = {
    "copula_avoidance": [
        r"\b(?:serves?|stands?|acts?|functions?)\s+as\s+(?:a|an|the)\b",
        r"\bboasts?\s+(?:a|an|the)\b",
        r"\bfeatures?\s+(?:a|an)\s+(?:robust|comprehensive|seamless|innovative|unique)\b",
        r"\b(?:berfungsi|berperan|hadir)\s+sebagai\b",
        r"\bmenjadi\s+(?:pilar|fondasi|bukti|tonggak)\b",
    ],
    "negative_parallelism": [
        r"\bnot\s+(?:just|merely|only|simply)\b[^.!?\n]{1,120}\b(?:but(?:\s+also)?|rather|instead)\b",
        r"\bless\s+(?:about\s+)?[a-z]+\s*,\s*more\s+(?:about\s+)?[a-z]+\b",
        r"\bbukan\s+(?:sekadar|sekedar|hanya)\b[^.!?\n]{1,120}\b(?:melainkan|tetapi(?:\s+juga)?|namun)\b",
        r"\btidak\s+(?:hanya|sekadar|sekedar)\b[^.!?\n]{1,120}\b(?:melainkan|tetapi\s+juga|namun\s+juga)\b",
    ],
    "shallow_participial": [
        r",\s*(?:highlighting|underscoring|reflecting|symbolizing|showcasing|demonstrating\s+the\s+(?:importance|value|power)|emphasizing\s+the\s+(?:need|importance))\b",
        r",\s*(?:menyoroti|menggarisbawahi|mencerminkan|melambangkan|menegaskan\s+pentingnya|menunjukkan\s+betapa\s+penting)\b",
    ],
    "false_ranges": [
        r"(?<!\bfell\s)(?<!\bdropped\s)(?<!\brose\s)(?<!\bincreased\s)(?<!\bdecreased\s)(?<!\bchanged\s)(?<!\branged\s)(?<!\bmoved\s)(?<!\bswitched\s)(?<!\bmigrated\s)(?<!\bconverted\s)\bfrom\s+(?:theory|concept|syntax|idea|vision|data|design|inception|startups?|novices?|local|simple|small)\b[^.!?\n]{0,30}\bto\s+(?:practice|reality|soul|execution|impact|production|enterprises?|experts?|global|complex|large|scale|mastery)\b",
        r"\b(?:mulai\s+dari|dari)\s+(?:konsep|teori|ide|perancangan|tahap\s+awal|skala\s+kecil|pemula)\b[^.!?\n]{0,35}\b(?:hingga|sampai(?:\s+ke)?|menuju)\s+(?:implementasi|praktik|realitas|masa\s+depan|produksi|skala\s+besar|eksekusi)\b",
    ],
    "promotional_buzzwords": [
        r"\b(?:groundbreaking|breathtaking|game-changing|unmatched|unparalleled|revolutionary|transformative|cutting-edge|next-generation|must-visit|nestled\s+in\s+the\s+heart\s+of|thrilled\s+to\s+unveil)\b",
        r"\b(?:revolusioner|terobosan\s+luar\s+biasa|tiada\s+tanding|tak\s+tertandingi|terdepan\s+di\s+kelasnya|mengubah\s+permainan|masa\s+depan\s+yang\s+cerah)\b",
    ],
    "over_signposting": [
        r"\b(?:it\s+is\s+worth\s+noting(?:\s+that)?|it\s+should\s+be\s+noted(?:\s+that)?|in\s+conclusion\s*,?\s*it\s+can\s+be\s+stated|as\s+mentioned\s+previously\s*,?\s*it\s+is\s+important|let\s+us\s+delve\s+into|here\s+is\s+what\s+you\s+need\s+to\s+know|that\s+is\s+the\s+real\s+win|let\s+that\s+sink\s+in)\b",
        r"\b(?:perlu\s+dicatat\s+bahwa|penting\s+untuk\s+dicatat\s+bahwa|sebagai\s+penutup\s*,?\s*dapat\s+disimpulkan|dapat\s+dikatakan\s+bahwa\s+secara\s+keseluruhan|hal\s+ini\s+menjadi\s+kemenangan\s+nyata)\b",
    ],
    "chatbot_residue": [
        r"\bgreat\s+question!",
        r"\byou(?:'re|\s+are)\s+absolutely\s+right\b",
        r"\bhere\s+is\s+the\s+(?:revised|updated|requested)\b",
        r"\bi\s+hope\s+this\s+helps\b",
        r"\blet\s+me\s+know\s+if\s+you(?:'d|\s+would)\s+like\b",
        r"\bcertainly!",
        r"\bberikut\s+(?:adalah\s+)?(?:revisi|hasil\s+revisi)\b|\bberikut\s+(?:adalah\s+)?draft\s+(?:yang\s+diminta|revisi)\b",
        r"\bsemoga\s+(?:ini\s+)?membantu\b",
    ],
    "knowledge_disclaimers": [
        r"\bas\s+an\s+ai(?:\s+language\s+model)?\b",
        r"\bmy\s+knowledge\s+cutoff\b",
        r"\binformation\s+is\s+not\s+publicly\s+available\b",
        r"\bsebagai\s+(?:sebuah\s+)?model\s+bahasa\b",
    ],
    "borrowed_authority": [
        r"\bexperts\s+(?:widely\s+)?(?:say|agree|believe)\b",
        r"\bresearchers\s+widely\s+agree\b",
        r"\bbanyak\s+ahli\s+sepakat\b",
        r"\bpara\s+pakar\s+sepakat\b",
    ],
}

ABBREVIATIONS = (
    "dr.", "prof.", "ir.", "h.", "s.pd.", "m.pd.", "s.t.", "m.t.", "s.kom.", "m.kom.",
    "dll.", "dsb.", "dst.", "ttg.", "hal.", "no.", "vol.", "al.", "etc.", "e.g.", "i.e."
)
ABBR_END_RE = re.compile(
    r"(?:^|[\s(])(?:" + "|".join(re.escape(a) for a in ABBREVIATIONS) + r")$",
    re.IGNORECASE,
)
DECORATIVE_EMOJI_RE = re.compile(
    r"[\U0001F300-\U0001FAFF\u2600-\u263F\u2648-\u2653\u26A0-\u26FA\u2700-\u270F\u2728\u274C\u2753-\u2757\u2764]"
)


def strip_frontmatter_and_fences(text):
    stripped = re.sub(r"\A---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)(?:\r?\n|$)", "\n", text)
    stripped = re.sub(r"(?m)^(`{3,}|~{3,})[^\n]*\r?\n[\s\S]*?^\1[ \t]*\r?$", "\n", stripped)
    return stripped


def count_bold_bullet_spam(raw_text):
    prose_only = strip_frontmatter_and_fences(raw_text)
    bullet_rx = re.compile(r"^\s*(?:[-*+]|\d+\.)\s+\*\*[^*\n]{1,60}\*\*\s*[:—-]")
    streak = 0
    spam_blocks = 0
    for line in prose_only.splitlines():
        if bullet_rx.match(line):
            streak += 1
        elif line.strip() == "":
            continue
        else:
            if streak >= 3:
                spam_blocks += 1
            streak = 0
    if streak >= 3:
        spam_blocks += 1
    return spam_blocks


def clean_markdown(text):
    text = strip_frontmatter_and_fences(text)
    text = re.sub(r"`[^`]+`", " ", text)
    text = re.sub(r"\$\$[\s\S]*?\$\$", " ", text)
    text = re.sub(r"\$[^$]+\$", " ", text)
    text = re.sub(r"!\[.*?\]\(.*?\)", " ", text)
    text = re.sub(r"\[(.*?)\]\(.*?\)", r"\1", text)
    text = re.sub(r"^#{1,6}\s+.*$", " ", text, flags=re.MULTILINE)
    text = re.sub(r"<!--[\s\S]*?-->", " ", text)
    text = re.sub(r"^\+[-+]+\+$", " ", text, flags=re.MULTILINE)
    text = re.sub(r"^\|.*?\|$", " ", text, flags=re.MULTILINE)
    text = re.sub(r"^[-=_]{3,}\s*$", " ", text, flags=re.MULTILINE)
    text = re.sub(r"^(\s*[-*+]|\d+\.)\s+", " ", text, flags=re.MULTILINE)
    text = re.sub(r"\{#[^}]+\}", " ", text)
    text = re.sub(r"@[a-zA-Z0-9_:-]+", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def split_into_sentences(text):
    raw_parts = re.split(r"(?<=[.!?])\s+", text)
    sentences = []
    buffer = ""
    for part in raw_parts:
        part = part.strip()
        if not part:
            continue
        if buffer:
            buffer += " " + part
        else:
            buffer = part
        lower = buffer.lower()
        if ABBR_END_RE.search(lower):
            continue
        if len(buffer) > 1:
            sentences.append(buffer)
            buffer = ""
    if buffer:
        sentences.append(buffer)
    return sentences


def calculate_mattr(words, window_size=50):
    if len(words) < window_size:
        return len(set(words)) / max(1, len(words))
    ttr_sum = 0
    steps = len(words) - window_size + 1
    for i in range(steps):
        window = words[i:i + window_size]
        ttr_sum += len(set(window)) / window_size
    return ttr_sum / steps


def detect_structural_tells(raw_text, cleaned_text):
    text_lower = cleaned_text.lower()
    counts = {}
    for category, patterns in STRUCTURAL_TELL_PATTERNS.items():
        total = 0
        for pat in patterns:
            total += len(re.findall(pat, text_lower))
        counts[category] = total
    counts["bold_bullet_spam"] = count_bold_bullet_spam(raw_text)
    prose_only = strip_frontmatter_and_fences(raw_text)
    prose_only = re.sub(r"<!--[\s\S]*?-->", " ", prose_only)
    prose_only = re.sub(r"`[^`]+`", " ", prose_only)
    prose_only = re.sub(r"^\|.*?\|$", " ", prose_only, flags=re.MULTILINE)
    counts["decorative_emojis"] = len(DECORATIVE_EMOJI_RE.findall(prose_only))
    return counts


def analyze_text(text):
    cleaned = clean_markdown(text)
    words = [w.lower() for w in re.findall(r"\b[a-zA-Z0-9_-]+\b", cleaned)]
    word_count = len(words)
    raw_sentences = split_into_sentences(cleaned)
    valid_sentences = []
    for s in raw_sentences:
        s_words = re.findall(r"\b[a-zA-Z0-9_-]+\b", s)
        if len(s_words) >= 3:
            valid_sentences.append((s, len(s_words)))
    sentence_count = len(valid_sentences)
    if sentence_count < 2 or word_count < 20:
        return {
            "status": "SKIPPED",
            "message": "Text too short for writing-pattern analysis",
            "word_count": word_count,
            "sentence_count": sentence_count,
            "pattern_score": 0,
            "structural_tells": {},
            "structural_tells_count": 0,
        }
    lengths = [cnt for _, cnt in valid_sentences]
    mean_len = sum(lengths) / sentence_count
    variance = sum((l - mean_len) ** 2 for l in lengths) / sentence_count
    std_dev = math.sqrt(variance)
    cv = std_dev / mean_len if mean_len > 0 else 0
    deltas = [abs(lengths[i] - lengths[i - 1]) for i in range(1, sentence_count)]
    mean_adj_delta = sum(deltas) / len(deltas) if deltas else 0
    mattr = calculate_mattr(words, window_size=min(50, word_count))
    cliches_found = []
    text_lower = cleaned.lower()
    for pat in CLICHE_PATTERNS_ID + CLICHE_PATTERNS_EN:
        matches = re.findall(pat, text_lower)
        if matches:
            cliches_found.append((pat.replace(r"\b", "").replace(r"\s+", " "), len(matches)))
    em_dash_count = len(re.findall(r"(?:[a-zA-Z0-9]\s*[—]\s*[a-zA-Z0-9]|[a-zA-Z0-9]\s+--\s+[a-zA-Z0-9])", cleaned))
    formulaic_count = 0
    for s, _ in valid_sentences:
        s_lower = s.strip().lower()
        if any(re.search(pat, s_lower) for pat in FORMULAIC_STARTERS):
            formulaic_count += 1
    structural_tells = detect_structural_tells(text, cleaned)
    structural_tells_count = sum(structural_tells.values())
    penalty = 0
    if sentence_count >= 6:
        if cv < 0.32:
            penalty += (0.32 - cv) * 55
        if mean_adj_delta < 6.0:
            penalty += (6.0 - mean_adj_delta) * 2.0
    if mattr < 0.70:
        penalty += (0.70 - mattr) * 50
    penalty += len(cliches_found) * 12
    for count in structural_tells.values():
        if count > 0:
            penalty += 7 + min(6, (count - 1) * 2)
    if em_dash_count > (word_count / 300):
        penalty += (em_dash_count - (word_count / 300)) * 5
    if (formulaic_count / sentence_count) > 0.25:
        penalty += ((formulaic_count / sentence_count) - 0.25) * 60
    pattern_score = min(98, max(4, int(penalty)))
    verdict = "FEW PATTERN FLAGS" if pattern_score <= 15 else ("SOME PATTERN FLAGS" if pattern_score <= 40 else "MANY PATTERN FLAGS")
    return {
        "status": "AUDITED",
        "verdict": verdict,
        "pattern_score": pattern_score,
        "word_count": word_count,
        "sentence_count": sentence_count,
        "min_sentence_len": min(lengths),
        "max_sentence_len": max(lengths),
        "mean_sentence_len": round(mean_len, 2),
        "cv": round(cv, 3),
        "mean_adj_delta": round(mean_adj_delta, 2),
        "mattr": round(mattr, 3),
        "cliches_count": sum(cnt for _, cnt in cliches_found),
        "cliches_details": cliches_found,
        "structural_tells": structural_tells,
        "structural_tells_count": structural_tells_count,
        "em_dash_count": em_dash_count,
        "formulaic_starters_count": formulaic_count,
        "formulaic_ratio": round(formulaic_count / sentence_count, 3),
    }


def collect_files(target):
    if os.path.isfile(target):
        return [target]
    if os.path.isdir(target):
        files = []
        escaped = glob.escape(target)
        for ext in ("*.md", "*.markdown"):
            files.extend(glob.glob(os.path.join(escaped, "**", ext), recursive=True))
        return sorted(files)
    return []


def main():
    parser = argparse.ArgumentParser(description="Nyerast Heuristic Writing Pattern Audit")
    parser.add_argument("target", nargs="?", default=None, help="Markdown file or directory to audit")
    parser.add_argument("--dir", dest="dir_target", default=None, help="Markdown directory to audit")
    parser.add_argument("--all", action="store_true", help="Audit all Markdown files in the repository")
    parser.add_argument("--json", action="store_true", help="Emit machine-readable JSON output")
    parser.add_argument("--strict", "--fail-on-ai", action="store_true", dest="strict", help="Exit non-zero if heuristic writing-pattern score exceeds 15; not an AI detector")
    args = parser.parse_args()

    target_path = args.target if args.target is not None else args.dir_target
    if target_path is not None:
        if os.path.isdir(target_path):
            ch = os.path.join(target_path, "chapters")
            if os.path.isdir(ch):
                files = collect_files(ch)
                cov = os.path.join(target_path, "cover.md")
                if os.path.isfile(cov):
                    files.insert(0, cov)
            else:
                files = collect_files(target_path)
        else:
            files = collect_files(target_path)
    elif args.all:
        files = collect_files(".")
    else:
        if os.path.isdir("chapters"):
            files = collect_files("chapters")
            if os.path.isfile("cover.md"):
                files.insert(0, "cover.md")
        elif os.path.isdir("templates/default/chapters"):
            files = collect_files("templates/default/chapters")
            if os.path.isfile("templates/default/cover.md"):
                files.insert(0, "templates/default/cover.md")
        else:
            files = collect_files(".")

    if not files:
        if args.json:
            print(json.dumps({"error": "No Markdown files found"}))
        else:
            print("No Markdown files found to audit.")
        sys.exit(1)

    results = {}
    total_words = 0
    total_sentences = 0
    max_pattern_score = 0
    failed_strict = False

    for path in files:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
        res = analyze_text(content)
        results[path] = res
        if res.get("status") == "AUDITED":
            total_words += res["word_count"]
            total_sentences += res["sentence_count"]
            max_pattern_score = max(max_pattern_score, res["pattern_score"])
            if args.strict and res["pattern_score"] > 15:
                failed_strict = True

    if args.json:
        output_payload = {
            "summary": {
                "total_files": len(files),
                "total_words": total_words,
                "total_sentences": total_sentences,
                "max_pattern_score": max_pattern_score,
                "score_interpretation": "Heuristic writing-pattern score; not an estimate of authorship or AI use.",
                "passed_strict": not failed_strict,
            },
            "files": results,
        }
        print(json.dumps(output_payload, indent=2))
        sys.exit(1 if failed_strict else 0)

    print("=" * 70)
    print("               NYERAST - WRITING PATTERN AUDIT")
    print("=" * 70)
    for path, res in results.items():
        try:
            rel = os.path.relpath(path)
        except ValueError:
            rel = path
        if res.get("status") != "AUDITED":
            print(f"[-] {rel:32} | {res.get('message', 'SKIPPED')}")
            continue
        v = res["verdict"]
        p = res["pattern_score"]
        cv = res["cv"]
        delta = res["mean_adj_delta"]
        mattr = res["mattr"]
        cl = res["cliches_count"]
        st = res.get("structural_tells_count", 0)
        print(f"[*] {rel:32} | {v:19} | PatternScore={p:2}/98 | CV={cv:0.3f} | Delta={delta:0.2f} | MATTR={mattr:0.3f} | Cliches={cl} | Tells={st}")
        if res["cliches_details"]:
            for item, cnt in res["cliches_details"]:
                print(f"    ! Cliche found: '{item}' ({cnt}x)")
        for tell_name, cnt in (res.get("structural_tells") or {}).items():
            if cnt > 0:
                print(f"    ! Structural tell: {tell_name} ({cnt}x)")

    print("-" * 70)
    status_msg = "PASSED (FEW PATTERN FLAGS)" if not failed_strict else "FAILED (PATTERN SCORE THRESHOLD EXCEEDED)"
    print(f"Summary: {len(files)} file(s) | {total_words} words | Max pattern score: {max_pattern_score}/98 | Status: {status_msg}")
    print("This score measures heuristic writing patterns; it is not an AI probability or proof of authorship.")
    print("=" * 70)
    sys.exit(1 if failed_strict else 0)


if __name__ == "__main__":
    main()
