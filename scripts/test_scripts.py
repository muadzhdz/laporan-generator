#!/usr/bin/env python3
"""test_scripts.py: Automated unit tests for Nyerast Python helper scripts."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPTS_DIR)
sys.path.insert(0, SCRIPTS_DIR)

scan_preset = __import__("scan-preset")
validate_preset = __import__("validate-preset")
docx_pagenum = __import__("docx-pagenum")
finalize_docx = __import__("finalize-docx")
report_doctor = __import__("report-doctor")
verify_citations = __import__("verify-citations")
audit_forensics = __import__("audit-forensics")


class TestScanPreset(unittest.TestCase):
    def test_pdf_slug(self):
        self.assertEqual(scan_preset.pdf_slug("pedoman-itb.pdf"), "itb")
        self.assertEqual(scan_preset.pdf_slug("panduan-ugm.pdf"), "ugm")
        self.assertEqual(scan_preset.pdf_slug("buku-ui.pdf"), "ui")

    def test_detect_margins(self):
        text_4433 = "Batas pengetikan adalah 4 - 4 - 3 - 3 cm."
        margins = scan_preset.detect_margins(text_4433)
        self.assertEqual(margins["top"], "4cm")
        self.assertEqual(margins["bottom"], "3cm")
        self.assertEqual(margins["left"], "4cm")
        self.assertEqual(margins["right"], "3cm")

    def test_detect_institution(self):
        sample = "KEMENTERIAN PENDIDIKAN\nUNIVERSITAS INDONESIA\nFAKULTAS ILMU KOMPUTER"
        inst = scan_preset.detect_institution(sample, "ui.pdf")
        self.assertIn("UNIVERSITAS INDONESIA", inst)

    def test_extract_text_from_pdf_uses_shutil_which(self):
        with tempfile.NamedTemporaryFile("wb", suffix=".pdf", delete=False) as f:
            f.write(b"%PDF-1.4\n(Hello World) Tj\n%%EOF")
            pdf_path = f.name
        try:
            def fake_run(cmd, *args, **kwargs):
                if cmd and cmd[0] == "which":
                    raise AssertionError("scan-preset.py must not spawn Unix 'which'")
                return subprocess.CompletedProcess(cmd, 0, stdout="Extracted PDF text", stderr="")

            with mock.patch("shutil.which", return_value="/usr/bin/pdftotext") as mock_which, \
                 mock.patch.object(scan_preset.subprocess, "run", side_effect=fake_run):
                text = scan_preset.extract_text_from_pdf(pdf_path)
            self.assertEqual(text, "Extracted PDF text")
            mock_which.assert_called_once_with("pdftotext")
        finally:
            if os.path.exists(pdf_path):
                os.remove(pdf_path)


def get_presets_dir():
    for c in [
        os.path.join(ROOT_DIR, "presets"),
        os.path.join(ROOT_DIR, "resources", "presets"),
        os.path.join(ROOT_DIR, "..", "..", "..", "presets"),
    ]:
        if os.path.isdir(c):
            return os.path.abspath(c)
    return os.path.join(ROOT_DIR, "presets")


def get_project_root():
    for c in [
        ROOT_DIR,
        os.path.join(ROOT_DIR, "resources"),
        os.path.join(ROOT_DIR, "..", "..", ".."),
    ]:
        if os.path.isfile(os.path.join(c, "metadata.yml")):
            return os.path.abspath(c)
    return ROOT_DIR


class TestValidatePreset(unittest.TestCase):
    def test_parse_simple_yaml(self):
        presets_dir = get_presets_dir()
        test_yaml = os.path.join(presets_dir, "standard.yml")
        self.assertTrue(os.path.exists(test_yaml))
        data = validate_preset.parse_simple_yaml(test_yaml)
        self.assertEqual(data.get("preset_id"), "standard")
        self.assertEqual(data.get("margin_top"), "2cm")

    def test_validate_all_presets(self):
        presets_dir = get_presets_dir()
        for f in os.listdir(presets_dir):
            if f.endswith(".yml"):
                path = os.path.join(presets_dir, f)
                errors = validate_preset.validate_preset_file(path)
                self.assertEqual(errors, [], f"Preset {f} failed validation: {errors}")

    def test_validate_preset_lang_field(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            good_path = os.path.join(tmpdir, "demo-en.yml")
            with open(good_path, "w", encoding="utf-8") as f:
                f.write(
                    'preset_id: "demo-en"\nname: "Demo"\nlang: "en"\n'
                    'margin_top: 2cm\nmargin_bottom: 2cm\nmargin_left: 2cm\nmargin_right: 2cm\n'
                    'font_family: "Libertinus Serif"\nfont_size: 12pt\nline_spacing: 0.75em\nfirst_line_indent: 1.25cm\n'
                )
            self.assertEqual(validate_preset.validate_preset_file(good_path), [])

            bad_path = os.path.join(tmpdir, "demo-bad.yml")
            with open(bad_path, "w", encoding="utf-8") as f:
                f.write(
                    'preset_id: "demo-bad"\nname: "Demo"\nlang: "xx"\n'
                    'margin_top: 2cm\nmargin_bottom: 2cm\nmargin_left: 2cm\nmargin_right: 2cm\n'
                    'font_family: "Libertinus Serif"\nfont_size: 12pt\nline_spacing: 0.75em\nfirst_line_indent: 1.25cm\n'
                )
            errors = validate_preset.validate_preset_file(bad_path)
            self.assertTrue(any("lang" in e for e in errors), f"Expected lang validation error, got {errors}")

            empty_path = os.path.join(tmpdir, "demo-empty.yml")
            with open(empty_path, "w", encoding="utf-8") as f:
                f.write(
                    'preset_id: "demo-empty"\nname: "Demo"\nlang: ""\n'
                    'margin_top: 2cm\nmargin_bottom: 2cm\nmargin_left: 2cm\nmargin_right: 2cm\n'
                    'font_family: "Libertinus Serif"\nfont_size: 12pt\nline_spacing: 0.75em\nfirst_line_indent: 1.25cm\n'
                )
            empty_errors = validate_preset.validate_preset_file(empty_path)
            self.assertTrue(any("lang" in e for e in empty_errors), f"Expected empty lang validation error, got {empty_errors}")


class TestDocxPagenum(unittest.TestCase):
    def test_needle_of(self):
        self.assertEqual(docx_pagenum.needle_of("BAB I PENDAHULUAN"), "PENDAHULUAN")
        self.assertEqual(docx_pagenum.needle_of("CHAPTER I INTRODUCTION"), "INTRODUCTION")
        self.assertEqual(docx_pagenum.needle_of("CHAPTER 2 METHODOLOGY"), "METHODOLOGY")
        self.assertEqual(docx_pagenum.needle_of("1.1 Background"), "1.1 Background")
        self.assertEqual(docx_pagenum.needle_of("KATA PENGANTAR"), "KATA PENGANTAR")
        self.assertEqual(docx_pagenum.needle_of("PREFACE"), "PREFACE")

    def test_find_toc_start_bilingual(self):
        self.assertEqual(docx_pagenum.find_toc_start({1: ["COVER"], 2: ["TABLE OF CONTENTS", "ii"]}), 2)
        self.assertEqual(docx_pagenum.find_toc_start({1: ["COVER"], 3: ["DAFTAR ISI", "ii"]}), 3)

    def test_find_page_exact_line_priority(self):
        pages = {
            10: ["Mencegah penomoran ganda pada KATA PENGANTAR dan DAFTAR PUSTAKA.", "6"],
            23: ["DAFTAR PUSTAKA", "American Psychological Association. (2020).", "19"],
        }
        self.assertEqual(docx_pagenum.find_page(pages, "DAFTAR PUSTAKA", 5, 25), 23)

    def test_roman_pattern(self):
        self.assertTrue(docx_pagenum.ROMAN.match("iv"))
        self.assertTrue(docx_pagenum.ROMAN.match("xii"))
        self.assertFalse(docx_pagenum.ROMAN.match("123"))

    def test_decimal_pattern(self):
        self.assertTrue(docx_pagenum.DECIMAL.match("1"))
        self.assertTrue(docx_pagenum.DECIMAL.match("42"))
        self.assertFalse(docx_pagenum.DECIMAL.match("iv"))


class TestFinalizeDocx(unittest.TestCase):
    def test_classify_front_matter(self):
        self.assertEqual(finalize_docx.classify("LEMBAR PENGESAHAN"), "cover")
        self.assertEqual(finalize_docx.classify("KATA PENGANTAR"), "cover")
        self.assertEqual(finalize_docx.classify("ABSTRAK"), "cover")
        self.assertEqual(finalize_docx.classify("DAFTAR ISI"), "cover")

    def test_sync_section_margins(self):
        raw_xml = (
            '<w:sectPr><w:pgSz w:w="11906"/><w:pgMar w:top="2268" w:right="1701" w:bottom="1701" w:left="2268"/></w:sectPr>'
            '<w:p><w:pPr><w:sectPr><w:pgMar w:top="1134" w:right="1417" w:bottom="1701" w:left="1417"/></w:sectPr></w:pPr></w:p>'
        )
        synced = finalize_docx.sync_section_margins(raw_xml)
        self.assertEqual(synced.count('w:top="2268"'), 2)
        self.assertEqual(synced.count('w:left="2268"'), 2)

    def test_classify_standard_thesis_headings(self):
        self.assertEqual(finalize_docx.classify("BAB I"), "roman")
        self.assertEqual(finalize_docx.classify("BAB I PENDAHULUAN"), "roman")
        self.assertEqual(finalize_docx.classify("BAB II"), "decimal-start")
        self.assertEqual(
            finalize_docx.classify("BAB II TINJAUAN PUSTAKA"), "decimal-start"
        )
        self.assertEqual(finalize_docx.classify("BAB III METODOLOGI"), "body")
        self.assertEqual(finalize_docx.classify("DAFTAR PUSTAKA"), "body")

    def test_classify_makalah_headings(self):
        self.assertEqual(finalize_docx.classify("1. PENDAHULUAN"), "roman")
        self.assertEqual(finalize_docx.classify("1 PENDAHULUAN"), "roman")
        self.assertEqual(finalize_docx.classify("2. PEMBAHASAN"), "decimal-start")
        self.assertEqual(finalize_docx.classify("2 PEMBAHASAN"), "decimal-start")
        self.assertEqual(finalize_docx.classify("3. PENUTUP"), "body")

    def test_classify_arabic_chapter_headings(self):
        self.assertEqual(finalize_docx.classify("BAB 1 PENDAHULUAN"), "roman")
        self.assertEqual(finalize_docx.classify("BAB 2 PEMBAHASAN"), "decimal-start")
        self.assertEqual(finalize_docx.classify("BAB 3 PENUTUP"), "body")

    def test_get_tab_pos(self):
        sample_standard = '<w:sectPr><w:pgSz w:w="11906"/><w:pgMar w:left="1417" w:right="1417"/></w:sectPr>'
        self.assertEqual(finalize_docx.get_tab_pos(sample_standard), 9072)
        sample_4433 = '<w:sectPr><w:pgSz w:w="11906"/><w:pgMar w:left="2268" w:right="1701"/></w:sectPr>'
        self.assertEqual(finalize_docx.get_tab_pos(sample_4433), 7937)
        self.assertEqual(finalize_docx.get_tab_pos(""), 9072)

    def test_fix_daftar_isi_title(self):
        raw = '<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:outlineLvl w:val="-1"/></w:pPr><w:r><w:t>DAFTAR ISI</w:t></w:r></w:p>'
        fixed = finalize_docx.fix_daftar_isi_title(raw)
        self.assertIn('w:val="TOCHeading"', fixed)
        self.assertNotIn('w:val="Heading1"', fixed)

    def test_fix_toc_styles(self):
        styles = '<w:styles></w:styles>'
        res = finalize_docx.fix_toc_styles(styles, 7937)
        self.assertIn('w:styleId="TOCHeading"', res)
        self.assertIn('w:styleId="TOC1"', res)
        self.assertIn('w:styleId="TOC2"', res)
        self.assertIn('w:styleId="TOC3"', res)
        self.assertIn('w:pos="7937"', res)
        self.assertIn('w:left="360"', res)
        self.assertIn('w:left="720"', res)

    def test_no_regex_xml_mutation_in_finalize_docx(self):
        with open(os.path.join(SCRIPTS_DIR, "finalize-docx.py"), "r", encoding="utf-8") as f:
            src = f.read()
        self.assertIn("xml.etree.ElementTree", src)
        self.assertNotIn("re.sub", src, "finalize-docx.py must not use re.sub for XML mutation")

    def test_classify_english_headings(self):
        self.assertEqual(finalize_docx.classify("APPROVAL SHEET"), "cover")
        self.assertEqual(finalize_docx.classify("PREFACE"), "cover")
        self.assertEqual(finalize_docx.classify("ABSTRACT"), "cover")
        self.assertEqual(finalize_docx.classify("TABLE OF CONTENTS"), "cover")
        self.assertEqual(finalize_docx.classify("LIST OF FIGURES"), "cover")
        self.assertEqual(finalize_docx.classify("CHAPTER I"), "roman")
        self.assertEqual(finalize_docx.classify("CHAPTER I INTRODUCTION"), "roman")
        self.assertEqual(finalize_docx.classify("CHAPTER 1 INTRODUCTION"), "roman")
        self.assertEqual(finalize_docx.classify("INTRODUCTION"), "roman")
        self.assertEqual(finalize_docx.classify("CHAPTER II"), "decimal-start")
        self.assertEqual(finalize_docx.classify("CHAPTER 2 LITERATURE REVIEW"), "decimal-start")
        self.assertEqual(finalize_docx.classify("METHODOLOGY"), "decimal-start")
        self.assertEqual(finalize_docx.classify("CHAPTER III RESULTS"), "body")
        self.assertEqual(finalize_docx.classify("REFERENCES"), "body")

    def test_fix_toc_title_english(self):
        raw = '<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:outlineLvl w:val="-1"/></w:pPr><w:r><w:t>TABLE OF CONTENTS</w:t></w:r></w:p>'
        fixed = finalize_docx.fix_toc_title(raw)
        self.assertIn('w:val="TOCHeading"', fixed)
        self.assertNotIn('w:val="Heading1"', fixed)

    def test_full_ooxml_preserves_all_namespaces_and_mc_ignorable(self):
        full_doc = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<w:document '
            'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
            'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
            'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" '
            'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" '
            'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" '
            'xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" '
            'xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" '
            'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" '
            'mc:Ignorable="w14 w15 wp14">'
            '<w:body>'
            '<w:p><w:r><w:drawing><wp:inline><a:graphic><a:graphicData><pic:pic/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgSz w:w="11906"/><w:pgMar w:top="2268" w:right="1701" w:bottom="1701" w:left="2268"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>PREFACE</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgMar w:top="1134" w:right="1417" w:bottom="1701" w:left="1417"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>CHAPTER I INTRODUCTION</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>CHAPTER II LITERATURE REVIEW</w:t></w:r></w:p>'
            '</w:body></w:document>'
        )
        out, changed = finalize_docx.process(full_doc)
        self.assertEqual(changed, 3)
        self.assertNotIn("ns0:", out)
        self.assertNotIn("ns1:", out)
        for prefix in ("w", "r", "wp", "a", "pic", "mc", "w14", "w15", "wp14", "m"):
            self.assertIn(f"xmlns:{prefix}=", out, f"Root xmlns:{prefix} declaration was dropped")
        self.assertIn('mc:Ignorable="w14 w15 wp14"', out)
        self.assertIn("<wp:inline>", out)
        self.assertIn("<pic:pic", out)
        self.assertIn('w:fmt="lowerRoman"', out)
        self.assertIn('w:fmt="decimal"', out)
        self.assertEqual(out.count('w:top="2268"'), 2)


report_stats = __import__("report-stats")


class TestReportStats(unittest.TestCase):
    def test_count_file_stats_structure(self):
        sample_md = os.path.join(get_project_root(), "cover.md")
        if os.path.exists(sample_md):
            stats = report_stats.count_file_stats(sample_md)
            self.assertIsInstance(stats, dict)
            self.assertIsInstance(stats["words"], int)
            self.assertIsInstance(stats["chars"], int)
            self.assertGreaterEqual(stats["words"], 0)

    def test_json_stats_execution(self):
        proj_root = get_project_root()
        cmd = [sys.executable, os.path.join(SCRIPTS_DIR, "report-stats.py"), proj_root, "--json"]
        proc = subprocess.run(cmd, capture_output=True, text=True, cwd=proj_root)
        self.assertEqual(proc.returncode, 0)
        data = json.loads(proc.stdout)
        self.assertIn("total_words", data)
        self.assertIn("preset", data)
        self.assertIn("target_dir", data)


class TestReportDoctor(unittest.TestCase):
    def test_running_python_runtime_is_detected_without_python3_command(self):
        with mock.patch.object(report_doctor.shutil, "which", return_value=None):
            dependencies, _ = report_doctor.check_dependencies()
        python_runtime = next(item for item in dependencies if item[1] == "Python 3 Runtime")
        self.assertTrue(python_runtime[3])

    def test_json_doctor_execution(self):
        proj_root = get_project_root()
        cmd = [sys.executable, os.path.join(SCRIPTS_DIR, "report-doctor.py"), proj_root, "--json"]
        proc = subprocess.run(cmd, capture_output=True, text=True, cwd=proj_root)
        data = json.loads(proc.stdout)
        self.assertIn("status", data)
        self.assertIn("dependencies", data)
        self.assertIn("required_files", data)
        self.assertIn("citations", data)
        dep_by_cmd = {d["command"]: d for d in data["dependencies"]}
        self.assertIn("version", dep_by_cmd["typst"])
        self.assertEqual(dep_by_cmd["typst"]["min_version"], "0.14.0")
        self.assertIn("version", dep_by_cmd["pandoc"])
        self.assertEqual(dep_by_cmd["pandoc"]["min_version"], "3.7.0")

    def test_parse_version_tuple(self):
        self.assertEqual(report_doctor.parse_version_tuple("typst 0.14.2 (abcdef0)"), ((0, 14, 2), "0.14.2"))
        self.assertEqual(report_doctor.parse_version_tuple("pandoc 3.7.0.2"), ((3, 7, 0, 2), "3.7.0.2"))
        self.assertEqual(report_doctor.parse_version_tuple("pandoc 3.7"), ((3, 7, 0), "3.7"))
        self.assertEqual(report_doctor.parse_version_tuple("no-version-here"), (None, None))
        self.assertEqual(report_doctor.parse_version_tuple(""), (None, None))

    def test_evaluate_tool_version_thresholds(self):
        self.assertEqual(report_doctor.evaluate_tool_version("typst", "0.15.1")[0], "ok")
        self.assertEqual(report_doctor.evaluate_tool_version("typst", "0.14.2")[0], "ok")
        self.assertEqual(report_doctor.evaluate_tool_version("typst", "0.14.0")[0], "ok")

        status, min_v, msg = report_doctor.evaluate_tool_version("typst", "0.13.1")
        self.assertEqual(status, "warn")
        self.assertEqual(min_v, "0.14.0")
        self.assertIn("0.14.0", msg)
        self.assertIn("nyerast setup", msg)

        status, _, msg = report_doctor.evaluate_tool_version("typst", "0.12.0")
        self.assertEqual(status, "error")
        self.assertIn("0.13.0", msg)

        status, _, _ = report_doctor.evaluate_tool_version("typst", None)
        self.assertEqual(status, "unknown")

        self.assertEqual(report_doctor.evaluate_tool_version("pandoc", "3.8.3")[0], "ok")
        self.assertEqual(report_doctor.evaluate_tool_version("pandoc", "3.7.0.2")[0], "ok")

        status, min_v, msg = report_doctor.evaluate_tool_version("pandoc", "3.6.4")
        self.assertEqual(status, "warn")
        self.assertEqual(min_v, "3.7.0")
        self.assertIn("3.7.0", msg)

        status, _, msg = report_doctor.evaluate_tool_version("pandoc", "3.1.1")
        self.assertEqual(status, "error")
        self.assertIn("3.1.2", msg)

    def test_get_tool_version_handles_timeout_and_oserror(self):
        with mock.patch.object(
            report_doctor.subprocess,
            "run",
            side_effect=subprocess.TimeoutExpired(cmd=["typst", "--version"], timeout=5),
        ):
            self.assertIsNone(report_doctor.get_tool_version("typst"))

        with mock.patch.object(
            report_doctor.subprocess,
            "run",
            side_effect=OSError("binary not executable"),
        ):
            self.assertIsNone(report_doctor.get_tool_version("pandoc"))

    def test_doctor_main_version_status_outcomes(self):
        import io
        from contextlib import redirect_stdout

        tpl_dir = os.path.join(get_project_root(), "templates", "default")
        fake_deps = [
            ("pandoc", "Pandoc Document Engine", True, True),
            ("typst", "Typst Typesetting Engine", True, True),
            ("python3", "Python 3 Runtime", True, True),
            ("magick", "ImageMagick 7", False, True),
            ("convert", "ImageMagick 6", False, False),
            ("pdftotext", "Poppler PDF Utils", False, True),
            ("soffice", "LibreOffice", False, False),
        ]

        def run_doctor_with_versions(ver_map, extra_args=None):
            args = ["report-doctor.py", tpl_dir] + (extra_args or [])
            buf = io.StringIO()
            with mock.patch.object(report_doctor, "check_dependencies", return_value=(fake_deps, True)), \
                 mock.patch.object(report_doctor, "get_tool_version", side_effect=lambda cmd: ver_map.get(cmd)), \
                 mock.patch.object(sys, "argv", args), \
                 redirect_stdout(buf):
                rc = report_doctor.main()
            return rc, buf.getvalue()

        rc_ok, out_ok = run_doctor_with_versions({"typst": "0.14.2", "pandoc": "3.8.3"}, ["--json"])
        data_ok = json.loads(out_ok)
        self.assertEqual(rc_ok, 0)
        self.assertEqual(data_ok["status"], "HEALTHY")
        self.assertEqual(data_ok["warnings_count"], 0)
        self.assertEqual(data_ok["errors_count"], 0)
        dep_ok = {d["command"]: d for d in data_ok["dependencies"]}
        self.assertEqual(dep_ok["typst"]["version"], "0.14.2")
        self.assertEqual(dep_ok["typst"]["min_version"], "0.14.0")
        self.assertEqual(dep_ok["typst"]["version_status"], "ok")

        rc_warn, out_warn = run_doctor_with_versions({"typst": "0.13.1", "pandoc": "3.8.3"}, ["--json"])
        data_warn = json.loads(out_warn)
        self.assertEqual(rc_warn, 0)
        self.assertEqual(data_warn["status"], "WARNING")
        self.assertEqual(data_warn["errors_count"], 0)
        self.assertGreaterEqual(data_warn["warnings_count"], 1)

        rc_err, out_err = run_doctor_with_versions({"typst": "0.12.0", "pandoc": "3.8.3"}, ["--json"])
        data_err = json.loads(out_err)
        self.assertEqual(rc_err, 1)
        self.assertEqual(data_err["status"], "ERROR")
        self.assertGreaterEqual(data_err["errors_count"], 1)

        rc_cli, out_cli = run_doctor_with_versions({"typst": "0.13.1", "pandoc": "3.7.0.2"})
        self.assertEqual(rc_cli, 0)
        self.assertIn("typst 0.13.1", out_cli)
        self.assertIn("pandoc 3.7.0.2", out_cli)
        self.assertIn("[WARN]", out_cli)

    def test_template_typ_uses_ns_pos_for_typst_014_compat(self):
        tpl_path = os.path.join(get_project_root(), "templates", "default", "template.typ")
        with open(tpl_path, "r", encoding="utf-8") as f:
            content = f.read()
        self.assertIn("let nums = ns.pos()", content)
        self.assertNotIn("ns.len()", content)
        self.assertNotIn("ns.at(", content)


class TestFrontMatterOptIn(unittest.TestCase):
    def test_default_metadata_structure(self):
        root = get_project_root()
        meta_path = os.path.join(root, "templates", "default", "metadata.yml")
        if not os.path.exists(meta_path):
            meta_path = os.path.join(root, "metadata.yml")
        with open(meta_path, "r", encoding="utf-8") as f:
            content = f.read()
        self.assertNotIn("\nabstract_id: |", content, "abstract_id should not be active by default in metadata.yml")
        self.assertNotIn("\nabstract_en: |", content, "abstract_en should not be active by default in metadata.yml")
        self.assertIn('lang: "en"', content, "metadata.yml must default to lang: \"en\"")
        self.assertIn("list_of_figures: false", content, "metadata.yml must explicitly specify list_of_figures: false by default")
        self.assertIn("list_of_tables: false", content, "metadata.yml must explicitly specify list_of_tables: false by default")

    def test_cover_md_gated_outlines(self):
        root = get_project_root()
        cover_path = os.path.join(root, "templates", "default", "cover.md")
        if not os.path.exists(cover_path):
            cover_path = os.path.join(root, "cover.md")
        with open(cover_path, "r", encoding="utf-8") as f:
            content = f.read()
        self.assertNotIn("let imgs = query(figure.where(kind: image))\n  if imgs.len() > 0", content,
                         "cover.md must not unconditionally emit List of Figures outline")
        self.assertNotIn("let tbls = query(figure.where(kind: table))\n  if tbls.len() > 0", content,
                         "cover.md must not unconditionally emit List of Tables outline")
        self.assertIn("opt-list-of-figures", content, "cover.md must gate List of Figures with opt-list-of-figures")
        self.assertIn("opt-list-of-tables", content, "cover.md must gate List of Tables with opt-list-of-tables")
        self.assertIn("#toc-title", content, "cover.md must use localized #toc-title")
        self.assertIn("#lof-title", content, "cover.md must use localized #lof-title")
        self.assertIn("#lot-title", content, "cover.md must use localized #lot-title")

    def test_lua_meta_bool_coercion(self):
        """Verify docx.lua handles YAML boolean scalars and string equivalents safely."""
        import shutil
        lua_bin = (
            shutil.which("lua")
            or shutil.which("luajit")
            or shutil.which("lua5.4")
            or shutil.which("lua5.3")
            or shutil.which("lua5.2")
            or shutil.which("lua5.1")
        )
        if not lua_bin:
            self.skipTest("Standalone Lua interpreter not found in PATH")

        lua_code = """
        local pandoc = {
          utils = {
            stringify = function(x)
              if type(x) ~= 'string' and type(x) ~= 'table' then
                error('pandoc.utils.stringify expects table or string, got ' .. type(x))
              end
              return tostring(x)
            end
          }
        }
        local function meta_str(meta, key)
          local v = meta[key]
          if v == nil then return "" end
          if type(v) == "boolean" then return tostring(v) end
          return pandoc.utils.stringify(v)
        end
        local function meta_bool(meta, key)
          local v = meta[key]
          if v == nil then return false end
          if type(v) == "boolean" then return v end
          local s = meta_str(meta, key):lower():gsub("%s+", "")
          return s == "true" or s == "1" or s == "yes"
        end

        local meta = {
          dg_bool_false = false,
          dg_bool_true = true,
          dg_str_false = "false",
          dg_str_true = "true",
          dg_nil = nil
        }

        assert(meta_str(meta, "dg_bool_false") == "false")
        assert(meta_bool(meta, "dg_bool_false") == false)
        assert(meta_str(meta, "dg_bool_true") == "true")
        assert(meta_bool(meta, "dg_bool_true") == true)
        assert(meta_bool(meta, "dg_str_false") == false)
        assert(meta_bool(meta, "dg_str_true") == true)
        assert(meta_bool(meta, "dg_nil") == false)
        print("LUA_OK")
        """
        proc = subprocess.run([lua_bin, "-e", lua_code], capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, f"Lua helper test failed: {proc.stderr}")
        self.assertIn("LUA_OK", proc.stdout)

    def test_init_project_boolean_coercion(self):
        """Verify lib/init.js does not treat string 'false' as truthy."""
        import shutil
        import tempfile
        if not shutil.which("node"):
            self.skipTest("Node.js runtime not found in PATH")

        with tempfile.TemporaryDirectory() as tmpdir:
            init_module = json.dumps(os.path.join(ROOT_DIR, "lib", "init.js"))
            temp_root = json.dumps(tmpdir)
            node_code = f"""
            const path = require('path');
            const {{ initProject }} = require({init_module});
            const tempRoot = {temp_root};
            initProject({{ targetDir: path.join(tempRoot, 'test_f'), daftar_gambar: 'false', daftar_tabel: false, silent: true }});
            initProject({{ targetDir: path.join(tempRoot, 'test_t'), daftar_gambar: 'true', daftar_tabel: true, silent: true }});
            """
            proc = subprocess.run(["node", "-e", node_code], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, f"Node initProject failed: {proc.stderr}")
            with open(os.path.join(tmpdir, "test_f", "metadata.yml"), "r", encoding="utf-8") as f:
                meta_f = f.read()
            with open(os.path.join(tmpdir, "test_t", "metadata.yml"), "r", encoding="utf-8") as f:
                meta_t = f.read()
            self.assertIn("daftar_gambar: false", meta_f)
            self.assertIn("daftar_tabel: false", meta_f)
            self.assertIn("daftar_gambar: true", meta_t)
            self.assertIn("daftar_tabel: true", meta_t)


class TestAuditForensics(unittest.TestCase):
    def test_audit_forensics_execution(self):
        chapters_dir = os.path.join(ROOT_DIR, "templates/default/chapters")
        expected_md = [
            f for f in os.listdir(chapters_dir)
            if f.endswith(".md") and os.path.isfile(os.path.join(chapters_dir, f))
        ]
        proc = subprocess.run(
            [sys.executable, os.path.join(ROOT_DIR, "scripts/audit-forensics.py"), chapters_dir, "--json"],
            capture_output=True,
            text=True
        )
        self.assertEqual(proc.returncode, 0, f"audit-forensics.py failed: {proc.stderr}")
        data = json.loads(proc.stdout)
        self.assertIn("summary", data)
        self.assertGreaterEqual(len(expected_md), 1)
        self.assertEqual(data["summary"]["total_files"], len(expected_md))
        self.assertIn("files", data)

    def test_writing_pattern_score(self):
        sample_human = (
            "Penelitian ini dilakukan secara sistematis melalui pengujian lapangan bertahap. "
            "Hasil menunjukkan bahwa latensi menurun secara konsisten dari dua puluh milidetik menjadi lima milidetik. "
            "Namun demikian, pengujian beban puncak masih memerlukan analisis lanjutan terhadap kestabilan memori sistem. "
            "Secara umum arsitektur ini membuktikan keandalan tinggi."
        )
        with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False, encoding="utf-8") as f:
            f.write(sample_human)
            tmp_path = f.name
        try:
            proc = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/audit-forensics.py"), tmp_path, "--json"],
                capture_output=True,
                text=True
            )
            self.assertEqual(proc.returncode, 0)
            data = json.loads(proc.stdout)
            file_res = data["files"][tmp_path]
            self.assertIn(file_res["verdict"], ["FEW PATTERN FLAGS", "SOME PATTERN FLAGS"])
            self.assertIn("pattern_score", file_res)
            self.assertEqual(data["summary"]["score_interpretation"], "Heuristic writing-pattern score; not an estimate of authorship or AI use.")
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)


class TestVerifyCitations(unittest.TestCase):
    def test_verify_citations_offline(self):
        proc = subprocess.run(
            [
                sys.executable,
                os.path.join(ROOT_DIR, "scripts/verify-citations.py"),
                "--bib",
                os.path.join(ROOT_DIR, "templates/default/references.bib"),
                "--offline",
                "--json",
            ],
            capture_output=True,
            text=True
        )
        self.assertEqual(proc.returncode, 0, f"verify-citations.py failed: {proc.stderr}")
        data = json.loads(proc.stdout)
        self.assertIn("total_entries", data)
        self.assertEqual(data["total_entries"], 13)
        self.assertEqual(data["non_doi_entries"], 12)

    def test_parse_bib_commas_and_nested_braces(self):
        sample_bib = """@article{doe2024,
  author = {Doe, John and Smith, Jane},
  title = {Deep Learning with {CNN}, A Survey},
  year = {2024},
  doi = {10.1000/test-doi}
}
@book{quoted2025,
  author = "Santoso, Budi",
  title = "Systems Design, Part {II}",
  year = 2025
}
"""
        with tempfile.NamedTemporaryFile("w", suffix=".bib", delete=False, encoding="utf-8") as f:
            f.write(sample_bib)
            tmp_path = f.name
        try:
            entries = verify_citations.parse_bib_file(tmp_path)
            self.assertEqual(len(entries), 2)
            self.assertEqual(entries[0]["author"], "Doe, John and Smith, Jane")
            self.assertEqual(entries[0]["title"], "Deep Learning with {CNN}, A Survey")
            self.assertEqual(entries[0]["doi"], "10.1000/test-doi")
            self.assertEqual(entries[0]["year"], "2024")
            self.assertEqual(entries[1]["author"], "Santoso, Budi")
            self.assertEqual(entries[1]["title"], "Systems Design, Part {II}")
            self.assertEqual(entries[1]["year"], "2025")
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    def test_verify_citations_offline_statuses_and_messages(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            bib_path = os.path.join(tmpdir, "refs.bib")
            cache_path = os.path.join(tmpdir, "cache.json")

            with open(bib_path, "w", encoding="utf-8") as f:
                f.write(
                    "@article{ok2024, title={Ok}, year={2024}, doi={10.1000/ok}}\n"
                    "@article{uncached2024, title={Uncached}, year={2024}, doi={10.1000/uncached}}\n"
                )
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"10.1000/ok": {"valid": True, "status_code": 200}}, f)

            proc_json = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/verify-citations.py"), "--bib", bib_path, "--offline", "--json", "--cache", cache_path],
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc_json.returncode, 0)
            data = json.loads(proc_json.stdout)
            self.assertEqual(data["status"], "INCOMPLETE")
            self.assertEqual(data["unverified_dois"], 1)
            self.assertEqual(data["verified_dois"], 1)
            self.assertEqual(data["failed_dois"], 0)

            proc_cli = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/verify-citations.py"), "--bib", bib_path, "--offline", "--cache", cache_path],
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc_cli.returncode, 0, f"verify-citations CLI failed: {proc_cli.stderr}")
            self.assertNotIn("INVALID / HALLUCINATED", proc_cli.stdout)
            self.assertNotIn("100% SITASI DOI TERVERIFIKASI REAL", proc_cli.stdout)
            self.assertIn("UNVERIFIED", proc_cli.stdout)

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({
                    "10.1000/ok": {"valid": True, "status_code": 200},
                    "10.1000/uncached": {"valid": True, "status_code": 200},
                }, f)
            proc_healthy = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/verify-citations.py"), "--bib", bib_path, "--offline", "--json", "--cache", cache_path],
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc_healthy.returncode, 0)
            self.assertEqual(json.loads(proc_healthy.stdout)["status"], "HEALTHY")

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump({"10.1000/ok": {"valid": False, "status_code": 404, "error": "HTTP 404"}}, f)
            proc_degraded = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/verify-citations.py"), "--bib", bib_path, "--offline", "--json", "--cache", cache_path],
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc_degraded.returncode, 1)
            degraded_data = json.loads(proc_degraded.stdout)
            self.assertEqual(degraded_data["status"], "DEGRADED")
            self.assertEqual(degraded_data["failed_dois"], 1)
            self.assertEqual(degraded_data["unverified_dois"], 1)


class TestAuditRegressionFixes(unittest.TestCase):
    def test_doctor_ignores_emails_and_fenced_code_citations(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            bib_path = os.path.join(tmpdir, "references.bib")
            md_path = os.path.join(tmpdir, "bab1.md")
            with open(bib_path, "w", encoding="utf-8") as f:
                f.write("@article{realkey2024, title={Real}, year={2024}}\n@article{suppress2024, title={Sup}, year={2024}}\n")
            with open(md_path, "w", encoding="utf-8") as f:
                f.write(
                    "Kontak mahasiswa@ui.ac.id dan first-last@kampus.org.\n"
                    "Sitasi valid [@realkey2024] dan [-@suppress2024].\n"
                    "```python\n@decorator_example\n```\n"
                )
            _, cited_keys, missing_keys, orphan_keys = report_doctor.check_citations(bib_path, [md_path])
            self.assertEqual(missing_keys, {})
            self.assertEqual(orphan_keys, set())
            self.assertIn("realkey2024", cited_keys)
            self.assertIn("suppress2024", cited_keys)
            self.assertNotIn("ui", cited_keys)
            self.assertNotIn("kampus", cited_keys)
            self.assertNotIn("decorator_example", cited_keys)

    def test_finalize_docx_fallback_for_unnumbered_english_headings(self):
        sample_xml = (
            '<w:document>'
            '<w:p><w:pPr><w:sectPr><w:footerReference r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>KATA PENGANTAR</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Introduction</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Research Methodology</w:t></w:r></w:p>'
            '</w:document>'
        )
        new_xml, changed = finalize_docx.process(sample_xml)
        self.assertEqual(changed, 3)
        self.assertRegex(new_xml, r'<w:pgNumType w:fmt="lowerRoman" w:start="1"\s*/>')
        self.assertRegex(new_xml, r'<w:pgNumType w:fmt="decimal" w:start="1"\s*/>')

    def test_doctor_ignores_remote_images_and_fenced_code_anomalies(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            md_path = os.path.join(tmpdir, "bab1.md")
            with open(md_path, "w", encoding="utf-8") as f:
                f.write(
                    "![Remote](https://example.com/diagram.png)\n"
                    "```markdown\n![Fake](missing-in-code.png)\n## 1.1 Heading Dalam Code Block\n```\n"
                )
            total_imgs, broken_imgs = report_doctor.check_images([md_path])
            anomalies = report_doctor.check_style_anomalies([md_path])
            self.assertEqual(total_imgs, 1)
            self.assertEqual(broken_imgs, [])
            self.assertEqual(anomalies, [])

    def test_report_stats_ignores_emails_fenced_code_and_counts_table_blocks(self):
        report_stats = __import__("report-stats")
        rows = "\n".join(f"| r{i} | v{i} |" for i in range(10))
        sample_md = (
            "# Bab 1\n\n"
            "Hubungi mahasiswa@kampus.ac.id dan sitasi [@valid2024].\n\n"
            "```python\n"
            "@decorator_in_code\n"
            "def f():\n"
            "    return '| not | a table |'\n"
            "```\n\n"
            "~~~python\n"
            "@tilde_decorator\n"
            "~~~\n\n"
            "<!-- @comment_citation -->\n\n"
            "| Kolom A | Kolom B |\n"
            "| --- | --- |\n"
            f"{rows}\n\n"
            "Paragraf pemisah.\n\n"
            "| X | Y |\n"
            "| --- | --- |\n"
            "| 1 | 2 |\n"
        )
        with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False, encoding="utf-8") as f:
            f.write(sample_md)
            tmp_path = f.name
        try:
            st = report_stats.count_file_stats(tmp_path)
            self.assertEqual(set(st["citations"]), {"valid2024"})
            self.assertEqual(st["tables"], 2)
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)


class TestReleaseAndManifestAlignment(unittest.TestCase):
    def test_versions_and_manifests_aligned(self):
        with open(os.path.join(ROOT_DIR, "package.json"), "r", encoding="utf-8") as f:
            pkg_ver = json.load(f)["version"]
        with open(os.path.join(ROOT_DIR, ".claude-plugin", "plugin.json"), "r", encoding="utf-8") as f:
            plugin_ver = json.load(f)["version"]
        self.assertEqual(plugin_ver, pkg_ver)

        proc = subprocess.run(
            [sys.executable, os.path.join(ROOT_DIR, "scripts", "ingest.py"), "--help"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode, 0)
        self.assertIn(pkg_ver, proc.stdout)

        with open(os.path.join(ROOT_DIR, "Dockerfile"), "r", encoding="utf-8") as f:
            dockerfile = f.read()
        self.assertIn("FROM node:22-bookworm-slim", dockerfile)

        import shutil
        with tempfile.TemporaryDirectory() as tmpdir:
            with open(os.path.join(tmpdir, "package.json"), "w", encoding="utf-8") as f:
                json.dump({"name": "unrelated-app", "version": "0.0.1"}, f)
            sub = os.path.join(tmpdir, "nested")
            os.makedirs(sub)
            copied_ingest = os.path.join(sub, "ingest.py")
            shutil.copy2(os.path.join(ROOT_DIR, "scripts", "ingest.py"), copied_ingest)
            proc_copy = subprocess.run([sys.executable, copied_ingest, "--help"], capture_output=True, text=True)
            self.assertEqual(proc_copy.returncode, 0)
            self.assertIn(pkg_ver, proc_copy.stdout)
            self.assertNotIn("0.0.1", proc_copy.stdout)

    def test_examples_metadata_coherence_and_schema(self):
        with open(os.path.join(ROOT_DIR, "docs", "metadata.schema.json"), "r", encoding="utf-8") as f:
            schema = json.load(f)
        required_keys = schema["required"]

        skripsi_meta_path = os.path.join(ROOT_DIR, "examples", "01-Skripsi-Nasional", "metadata.yml")
        with open(skripsi_meta_path, "r", encoding="utf-8") as f:
            skripsi_raw = f.read()
        for key in required_keys:
            self.assertRegex(skripsi_raw, rf"(?m)^{key}:")
        self.assertNotIn("MIKROSERVIS", skripsi_raw.upper())
        self.assertIn("TYPST", skripsi_raw.upper())
        self.assertIn("PANDOC", skripsi_raw.upper())

        jurnal_meta_path = os.path.join(ROOT_DIR, "examples", "03-Jurnal-UAJY-IEEE", "metadata.yml")
        with open(jurnal_meta_path, "r", encoding="utf-8") as f:
            jurnal_raw = f.read()
        self.assertNotIn("24903460014", jurnal_raw)
        self.assertNotIn("muadz@students.uajy.ac.id", jurnal_raw)

    def test_release_workflow_samples_and_action_v2(self):
        wf_path = os.path.join(ROOT_DIR, ".github", "workflows", "release.yml")
        with open(wf_path, "r", encoding="utf-8") as f:
            wf = f.read()
        self.assertIn("softprops/action-gh-release@v2", wf)
        self.assertNotIn("softprops/action-gh-release@v1", wf)
        self.assertIn("actions/checkout@v7", wf)
        self.assertIn("actions/setup-node@v7", wf)
        self.assertIn("actions/setup-python@v7", wf)
        self.assertNotIn("actions/checkout@v4", wf)
        self.assertNotIn("actions/setup-node@v4", wf)
        self.assertNotIn("actions/setup-python@v5", wf)
        self.assertNotIn("laporan.ps1", wf)
        self.assertNotIn("bin/laporan-generator.js", wf)
        self.assertNotIn("./build.sh", wf)
        self.assertNotIn("./build-docx.sh", wf)
        self.assertNotIn("Laporan.pdf", wf)
        self.assertNotIn("npm install -g laporan-generator", wf)
        self.assertIn("node bin/nyerast.js", wf)
        self.assertIn("Document.pdf", wf)
        self.assertIn("Document.docx", wf)
        self.assertIn("sample-thesis-en-", wf)
        self.assertIn("sample-ieee-en-", wf)
        self.assertIn("sample-skripsi-", wf)
        self.assertIn("sample-makalah-", wf)
        self.assertIn("sample-jurnal-ieee-", wf)
        self.assertIn("npm install -g nyerast", wf)

        build_wf_path = os.path.join(ROOT_DIR, ".github", "workflows", "build.yml")
        with open(build_wf_path, "r", encoding="utf-8") as f:
            build_wf = f.read()
        self.assertIn("actions/checkout@v7", build_wf)
        self.assertIn("actions/setup-node@v7", build_wf)
        self.assertIn("actions/setup-python@v7", build_wf)
        self.assertIn("actions/upload-artifact@v7", build_wf)
        self.assertNotIn("actions/checkout@v4", build_wf)
        self.assertNotIn("actions/setup-node@v4", build_wf)
        self.assertNotIn("actions/setup-python@v5", build_wf)
        self.assertNotIn("actions/upload-artifact@v4", build_wf)

    def test_global_presets_schema_and_flagship_indonesian_presets(self):
        validate_mod = validate_preset
        presets_dir = os.path.join(ROOT_DIR, "presets")

        global_presets = ["academic-standard", "thesis", "ieee-paper", "apa7-paper"]
        for pid in global_presets:
            pfile = os.path.join(presets_dir, f"{pid}.yml")
            self.assertTrue(os.path.isfile(pfile), f"Missing global preset: {pid}.yml")
            errs = validate_mod.validate_preset_file(pfile)
            self.assertEqual(errs, [], f"Validation errors in {pid}.yml: {errs}")
            data = validate_mod.parse_simple_yaml(pfile)
            self.assertEqual(data.get("lang"), "en", f"{pid}.yml must explicitly set lang: en")

        ieee_data = validate_mod.parse_simple_yaml(os.path.join(presets_dir, "ieee-paper.yml"))
        self.assertEqual(ieee_data.get("doc_type"), "journal")
        self.assertEqual(ieee_data.get("citation_style"), "ieee")
        self.assertEqual(ieee_data.get("csl"), "ieee.csl")

        apa7_data = validate_mod.parse_simple_yaml(os.path.join(presets_dir, "apa7-paper.yml"))
        self.assertEqual(apa7_data.get("citation_style"), "apa")
        self.assertEqual(apa7_data.get("csl"), "apa.csl")

        flagship_expected = {
            "ui-skripsi": {
                "lang": "id",
                "margin_top": "3cm",
                "margin_bottom": "3cm",
                "margin_left": "4cm",
                "margin_right": "3cm",
                "font_size": "12pt",
                "line_spacing": "0.75em",
                "heading_chapter_prefix": "BAB ",
                "heading_sub_dot": "true",
                "cover_show_lecturer": "true",
            },
            "itb-ta": {
                "lang": "id",
                "margin_top": "4cm",
                "margin_bottom": "3cm",
                "margin_left": "4cm",
                "margin_right": "3cm",
                "font_size": "12pt",
                "line_spacing": "0.75em",
                "heading_chapter_prefix": "BAB ",
                "heading_sub_dot": "true",
                "cover_show_lecturer": "false",
            },
            "ugm-skripsi": {
                "lang": "id",
                "margin_top": "4cm",
                "margin_bottom": "3cm",
                "margin_left": "4cm",
                "margin_right": "3cm",
                "font_size": "12pt",
                "line_spacing": "0.75em",
                "heading_chapter_prefix": "BAB ",
                "heading_sub_dot": "true",
                "cover_show_lecturer": "true",
            },
            "its-skripsi": {
                "lang": "id",
                "margin_top": "3cm",
                "margin_bottom": "2.5cm",
                "margin_left": "3cm",
                "margin_right": "2cm",
                "font_size": "12pt",
                "line_spacing": "0.75em",
                "heading_chapter_prefix": "BAB ",
                "heading_sub_dot": "true",
                "cover_show_lecturer": "true",
            },
            "ipb-ppki": {
                "lang": "id",
                "margin_top": "3cm",
                "margin_bottom": "3cm",
                "margin_left": "4cm",
                "margin_right": "3cm",
                "font_size": "12pt",
                "line_spacing": "0.75em",
                "heading_chapter_prefix": "BAB ",
                "heading_sub_dot": "false",
                "cover_show_lecturer": "false",
            },
        }
        for pid, expected in flagship_expected.items():
            pfile = os.path.join(presets_dir, f"{pid}.yml")
            data = validate_mod.parse_simple_yaml(pfile)
            for k, v in expected.items():
                self.assertEqual(str(data.get(k)).lower(), v.lower(), f"{pid}.{k} mismatch")

        with open(os.path.join(ROOT_DIR, "docs", "metadata.schema.json"), "r", encoding="utf-8") as f:
            schema_raw = f.read()
        schema = json.loads(schema_raw)
        enum_vals = schema["properties"]["preset"]["enum"]
        self.assertEqual(len(enum_vals), 18)
        for pid in global_presets:
            self.assertIn(pid, enum_vals)
        for leaked in ["Judul utama", "Daftar penulis", "Nama lengkap", "Aktifkan halaman DAFTAR"]:
            self.assertNotIn(leaked, schema_raw)

        with open(os.path.join(ROOT_DIR, "docs", "preset-sources.md"), "r", encoding="utf-8") as f:
            sources_md = f.read()
        for pid in enum_vals:
            self.assertIn(f"`{pid}`", sources_md)

    def test_prompt_humanizer_and_english_docs_integrity(self):
        with open(os.path.join(ROOT_DIR, "docs", "prompt.md"), "r", encoding="utf-8") as f:
            prompt_md = f.read()
        for required_phrase in [
            "Pass 1",
            "Pass 2",
            "Pass 3",
            "Pass 4",
            "Voice Calibration",
            "Checkability",
            "Academic Soul",
            "Rule of Three",
            "Negative Parallelism",
            "Synonym Cycling",
            "Self-Critique",
            "nyerast_init",
            "nyerast_audit",
            "nyerast_verify_citations",
            "--strict",
            "--json",
            "pattern_score",
            "15",
        ]:
            self.assertIn(required_phrase, prompt_md, f"docs/prompt.md missing '{required_phrase}'")

        mig_path = os.path.join(ROOT_DIR, "docs", "migrations", "from-laporan-generator.md")
        self.assertTrue(os.path.isfile(mig_path), "docs/migrations/from-laporan-generator.md missing")
        with open(mig_path, "r", encoding="utf-8") as f:
            mig_md = f.read()
        for token in ["output_name", "lang", "--eject-template", "nyerast_build"]:
            self.assertIn(token, mig_md)

        active_docs = [
            "README.md",
            "docs/getting-started.md",
            "CONTRIBUTING.md",
            "AGENTS.md",
            "docs/preset-guide.md",
            "docs/preset-schema.md",
            "docs/preset-sources.md",
            "docs/metadata-schema.md",
            "docs/template-guide.md",
            "docs/syntax-cheatsheet.md",
            "docs/testing-matrix.md",
            "docs/troubleshooting.md",
            "docs/npm-publishing.md",
            "docs/prompt.md",
            ".agents/skills/nyerast/SKILL.md",
            ".agents/workflows/nyerast.md",
            ".github/ISSUE_TEMPLATE/bug_report.yml",
            ".github/ISSUE_TEMPLATE/preset_request.yml",
            ".github/ISSUE_TEMPLATE/feature_request.yml",
            ".github/ISSUE_TEMPLATE/question.yml",
        ]
        legacy_patterns = [
            "./laporan ",
            "laporan.ps1",
            "bin/laporan-generator.js",
            "build-docx.sh",
            "laporan_init",
            "laporan_build",
            "laporan_doctor",
            "laporan_audit",
        ]
        indonesian_headings = [
            "# Panduan",
            "## Mulai cepat",
            "## Alur Kontribusi",
            "# Spesifikasi",
            "# Sumber dan Cakupan",
            "# Cheatsheet",
            "# Matriks Verifikasi",
            "# Rilis ke npm",
            "## PROTOKOL EKSEKUSI",
        ]
        for rel in active_docs:
            full = os.path.join(ROOT_DIR, rel)
            self.assertTrue(os.path.isfile(full), f"Missing active doc: {rel}")
            with open(full, "r", encoding="utf-8") as f:
                content = f.read()
            for pat in legacy_patterns:
                self.assertNotIn(pat, content, f"Legacy command '{pat}' found in {rel}")
            for ih in indonesian_headings:
                self.assertNotIn(ih, content, f"Untranslated heading '{ih}' found in {rel}")

        self.assertFalse(os.path.exists(os.path.join(ROOT_DIR, "docs", "campus-guide.md")))
        self.assertFalse(os.path.exists(os.path.join(ROOT_DIR, ".github", "ISSUE_TEMPLATE", "campus_preset.yml")))
        self.assertFalse(
            os.path.exists(os.path.join(ROOT_DIR, ".agents", "skills", "nyerast", "references", "campus-guide.md"))
        )
        self.assertTrue(
            os.path.isfile(os.path.join(ROOT_DIR, ".agents", "skills", "nyerast", "references", "preset-guide.md"))
        )

    def test_repo_wide_rebrand_tooling_and_urls_clean(self):
        tooling_files = [
            "Dockerfile",
            "docker-compose.yml",
            "flake.nix",
            "examples/01-Skripsi-Nasional/chapters/bab4-hasil-dan-pembahasan.md",
        ]
        for rel in tooling_files:
            with open(os.path.join(ROOT_DIR, rel), "r", encoding="utf-8") as f:
                content = f.read()
            for forbidden in ["./build.sh", "make watch", "Laporan.pdf", "Laporan.docx", "laporan-generator"]:
                self.assertNotIn(forbidden, content, f"Forbidden '{forbidden}' found in {rel}")

        with open(os.path.join(ROOT_DIR, "docker-compose.yml"), "r", encoding="utf-8") as f:
            compose = f.read()
        self.assertRegex(compose, r"(?m)^\s+nyerast:")

        all_18 = [
            "standard", "academic-standard", "thesis", "ieee-paper", "apa7-paper",
            "skripsi-4433", "ui-skripsi", "itb-ta", "ugm-skripsi", "its-skripsi",
            "unpad-skripsi", "ub-skripsi", "undip-skripsi", "unair-skripsi",
            "ipb-ppki", "telkom-ta", "jurnal-uajy", "jurnal-standar",
        ]
        for ext in ("bash", "zsh", "fish"):
            cpath = os.path.join(ROOT_DIR, "completions", f"nyerast.{ext}")
            with open(cpath, "r", encoding="utf-8") as f:
                ctext = f.read()
            self.assertNotIn("Laporan.pdf", ctext, f"completions/nyerast.{ext} mentions Laporan.pdf")
            for pid in all_18:
                self.assertIn(pid, ctext, f"completions/nyerast.{ext} missing preset {pid}")

        for rel in ("README.md", "CONTRIBUTING.md", "docs/metadata.schema.json", "docs/npm-publishing.md"):
            with open(os.path.join(ROOT_DIR, rel), "r", encoding="utf-8") as f:
                text = f.read()
            self.assertNotIn("muadzhdz/laporan-generator", text, f"{rel} still points to muadzhdz/laporan-generator")
            self.assertNotIn("/laporan-generator.git", text, f"{rel} still uses laporan-generator.git")
        with open(os.path.join(ROOT_DIR, "docs", "npm-publishing.md"), "r", encoding="utf-8") as f:
            pub_md = f.read()
        self.assertIn("**Repository**: `nyerast`", pub_md)

        self.assertFalse(os.path.exists(os.path.join(ROOT_DIR, "examples", "Laporan-Akademik-Example.pdf")))
        self.assertFalse(os.path.exists(os.path.join(ROOT_DIR, "examples", "generate_examples.sh")))

        for rel in ("README.md", "docs/getting-started.md"):
            with open(os.path.join(ROOT_DIR, rel), "r", encoding="utf-8") as f:
                self.assertIn("pip install markitdown", f.read(), f"{rel} must document pip install markitdown")

    def test_finalize_docx_ordinal_chapter2_fallback_and_boundaries(self):
        xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>KATA PENGANTAR</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>ABSTRAK</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>PENDAHULUAN</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>DASAR TEORI</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>PROFIL INSTANSI</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>DAFTAR PUSTAKA</w:t></w:r></w:p>'
            '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'
            '</w:body></w:document>'
        )
        roles = finalize_docx.classify_document_headings(xml)
        self.assertEqual(roles["KATA PENGANTAR"], "cover")
        self.assertEqual(roles["ABSTRAK"], "cover")
        self.assertEqual(roles["PENDAHULUAN"], "roman")
        self.assertEqual(roles["DASAR TEORI"], "decimal-start")
        self.assertEqual(roles["PROFIL INSTANSI"], "body")
        self.assertEqual(roles["DAFTAR PUSTAKA"], "body")

        xml_en = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>PREFACE</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>ABSTRACT</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>OVERVIEW</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>ORGANIZATION PROFILE</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>REFERENCES</w:t></w:r></w:p>'
            '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'
            '</w:body></w:document>'
        )
        roles_en = finalize_docx.classify_document_headings(xml_en)
        self.assertEqual(roles_en["ABSTRACT"], "cover")
        self.assertEqual(roles_en["OVERVIEW"], "roman")
        self.assertEqual(roles_en["ORGANIZATION PROFILE"], "decimal-start")
        self.assertEqual(roles_en["REFERENCES"], "body")

    def test_docx_pagenum_single_pass_pdftotext(self):
        fake_out = "Cover\n\x0cTABLE OF CONTENTS\ni\n\x0cCHAPTER I\n1\n\x0c"
        with mock.patch.object(docx_pagenum.subprocess, "check_output", return_value=fake_out) as m_co:
            pages = docx_pagenum.page_texts("dummy.pdf")
        self.assertEqual(m_co.call_count, 1)
        self.assertEqual(pages[1], ["Cover"])
        self.assertEqual(pages[2], ["TABLE OF CONTENTS", "i"])
        self.assertEqual(pages[3], ["CHAPTER I", "1"])

    def test_report_doctor_no_chdir_and_metadata_schema_warnings(self):
        with open(os.path.join(ROOT_DIR, "scripts", "report-doctor.py"), "r", encoding="utf-8") as f:
            src = f.read()
        self.assertNotIn("os.chdir(", src)

        orig_cwd = os.getcwd()
        with tempfile.TemporaryDirectory() as tmpdir:
            os.makedirs(os.path.join(tmpdir, "chapters"), exist_ok=True)
            with open(os.path.join(tmpdir, "metadata.yml"), "w", encoding="utf-8") as f:
                f.write(
                    '---\n'
                    'title: "Test"\n'
                    'author:\n  - name: "Alice"\n'
                    'institution: "Uni"\n'
                    'year: "2026"\n'
                    'daftar_gambar: false\n'
                    'daftar_tabel: false\n'
                    'doc_type: "thesis"\n'
                    'output_name: "Document"\n'
                    'margin_preset: "standard"\n'
                    'listoffigures: true\n'
                    '...\n'
                )
            with open(os.path.join(tmpdir, "cover.md"), "w", encoding="utf-8") as f:
                f.write("# PREFACE {-}\n")
            with open(os.path.join(tmpdir, "references.bib"), "w", encoding="utf-8") as f:
                f.write("@book{k1,title={T},year={2026}}\n")
            with open(os.path.join(tmpdir, "chapters", "chapter1.md"), "w", encoding="utf-8") as f:
                f.write("# INTRODUCTION\n\nSee [@k1].\n")

            unknown = report_doctor.check_metadata_keys(os.path.join(tmpdir, "metadata.yml"))
            self.assertIn("listoffigures", unknown)
            for valid_key in ("daftar_gambar", "daftar_tabel", "doc_type", "output_name", "margin_preset"):
                self.assertNotIn(valid_key, unknown)

            proc = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts", "report-doctor.py"), tmpdir, "--json"],
                capture_output=True,
                text=True,
                cwd=ROOT_DIR,
            )
            payload = json.loads(proc.stdout)
            self.assertEqual(os.path.realpath(payload["target_dir"]), os.path.realpath(tmpdir))
            self.assertIn("listoffigures", payload.get("unknown_metadata_keys", []))
            self.assertEqual(os.getcwd(), orig_cwd)

    def test_verify_citations_default_cache_outside_cwd_and_pacing(self):
        default_cache = verify_citations.default_cache_path()
        self.assertNotEqual(default_cache, ".cache/doi_cache.json")
        self.assertTrue(os.path.isabs(default_cache))
        with open(os.path.join(ROOT_DIR, "scripts", "verify-citations.py"), "r", encoding="utf-8") as f:
            vsrc = f.read()
        self.assertIn("time.sleep", vsrc)

    def test_ael_living_context_and_skill_sync_parity(self):
        with open(os.path.join(ROOT_DIR, ".ai-engineering-loop", "architecture.md"), "r", encoding="utf-8") as f:
            arch = f.read()
        self.assertNotIn("Confidence: LOW", arch)
        self.assertNotIn("Discovered architecture for laporan-generator", arch)
        self.assertIn("Nyerast", arch)

        docs_dir = os.path.join(ROOT_DIR, "docs")
        refs_dir = os.path.join(ROOT_DIR, ".agents", "skills", "nyerast", "references")
        for root, _, files in os.walk(docs_dir):
            for fname in files:
                src = os.path.join(root, fname)
                rel = os.path.relpath(src, docs_dir)
                dst = os.path.join(refs_dir, rel)
                self.assertTrue(os.path.isfile(dst), f"Missing synced reference: {rel}")
                with open(src, "rb") as fs, open(dst, "rb") as fd:
                    self.assertEqual(fs.read(), fd.read(), f"Drift in synced reference: {rel}")


class TestMilestone6Hardening(unittest.TestCase):
    def test_dockerfile_uses_node22_bookworm(self):
        with open(os.path.join(ROOT_DIR, "Dockerfile"), "r", encoding="utf-8") as f:
            docker = f.read()
        self.assertIn("FROM node:22-bookworm-slim", docker)
        self.assertNotIn("FROM ubuntu:22.04", docker)
        self.assertNotRegex(docker, r"apt-get install[\s\S]*?\bnodejs\b")

    def test_finalize_docx_explicit_indonesian_chapter2_keywords(self):
        for heading in ("DASAR TEORI", "KAJIAN PUSTAKA", "TINJAUAN TEORI", "KAJIAN TEORI"):
            self.assertEqual(
                finalize_docx.classify(heading),
                "decimal-start",
                f"Expected {heading} to classify directly as decimal-start",
            )

    def test_legacy_compat_outputs_named_explicitly(self):
        for rel in ("lib/clean.js", "lib/view.js", "lib/watch.js"):
            with open(os.path.join(ROOT_DIR, rel), "r", encoding="utf-8") as f:
                src = f.read()
            self.assertIn("LEGACY_COMPAT_OUTPUTS", src, f"{rel} should name LEGACY_COMPAT_OUTPUTS")

    def test_test_sh_t30_and_example01_and_mcp_prefixes(self):
        with open(os.path.join(ROOT_DIR, "tests", "test.sh"), "r", encoding="utf-8") as f:
            test_sh = f.read()
        for ex in (
            "examples/01-Skripsi-Nasional",
            "examples/02-Makalah-Kuliah",
            "examples/03-Jurnal-UAJY-IEEE",
            "examples/04-Global-Thesis-EN",
            "examples/05-IEEE-Paper-EN",
        ):
            self.assertIn(ex, test_sh, f"test.sh T30 must check {ex}")

        with open(
            os.path.join(ROOT_DIR, "examples", "01-Skripsi-Nasional", "chapters", "bab3-metodologi.md"),
            "r",
            encoding="utf-8",
        ) as f:
            bab3 = f.read()
        self.assertNotIn("Laporan.pdf", bab3)
        self.assertNotIn("Laporan.docx", bab3)
        self.assertIn("Document.pdf", bab3)
        self.assertIn("Document.docx", bab3)

        with open(os.path.join(ROOT_DIR, "tests", "test_mcp.js"), "r", encoding="utf-8") as f:
            mcp_test = f.read()
        for legacy in ("laporan-mcp-test-", "laporan-hosts-test-", "laporan-cwd-test-", "laporan-claude-"):
            self.assertNotIn(legacy, mcp_test, f"tests/test_mcp.js still uses legacy prefix {legacy}")

    def test_mcp_protocol_docs_and_ael_memory(self):
        for rel in ("README.md", "docs/troubleshooting.md"):
            with open(os.path.join(ROOT_DIR, rel), "r", encoding="utf-8") as f:
                txt = f.read()
            for ver in ("2024-11-05", "2025-03-26", "2025-06-18"):
                self.assertIn(ver, txt, f"{rel} must document MCP protocol version {ver}")

        with open(os.path.join(ROOT_DIR, ".ai-engineering-loop", "lessons.md"), "r", encoding="utf-8") as f:
            lessons = f.read()
        self.assertRegex(lessons, r"\|\s*202\d-\d{2}-\d{2}\s*\|")

        with open(os.path.join(ROOT_DIR, ".ai-engineering-loop", "verification.md"), "r", encoding="utf-8") as f:
            verif = f.read()
        for cmd_part in ("scripts/test_scripts.py", "tests/test_engine.js", "tests/test_mcp.js", "validate-preset.py"):
            self.assertIn(cmd_part, verif)

    def test_nyerast_logo_assets_readme_and_sync(self):
        required_svgs = (
            "assets/nyerast-icon-light.svg",
            "assets/nyerast-icon-dark.svg",
            "assets/nyerast-lockup-light.svg",
            "assets/nyerast-lockup-dark.svg",
        )
        for rel in required_svgs:
            full = os.path.join(ROOT_DIR, rel)
            self.assertTrue(os.path.isfile(full), f"Missing SVG asset: {rel}")
            with open(full, "r", encoding="utf-8") as f:
                svg = f.read()
            self.assertIn("<svg", svg)
            self.assertNotIn("<rect", svg, f"Transparent SVG asset {rel} must not embed a background rect")

        with open(os.path.join(ROOT_DIR, "README.md"), "r", encoding="utf-8") as f:
            readme = f.read()
        self.assertIn("<picture>", readme)
        self.assertIn("assets/nyerast-lockup-dark.svg", readme)
        self.assertIn("assets/nyerast-lockup-light.svg", readme)

        with open(os.path.join(ROOT_DIR, "templates/default/logo.jpg"), "rb") as f:
            tpl_logo = f.read()
        with open(os.path.join(ROOT_DIR, "examples/04-Global-Thesis-EN/logo.jpg"), "rb") as f:
            ex4_logo = f.read()
        with open(os.path.join(ROOT_DIR, ".agents/skills/nyerast/resources/logo.jpg"), "rb") as f:
            skill_logo = f.read()
        self.assertEqual(tpl_logo, ex4_logo)
        self.assertEqual(tpl_logo, skill_logo)


class TestMilestone7Hardening(unittest.TestCase):
    def test_verify_citations_skips_bibtex_meta_entries(self):
        bib_content = (
            '@comment{Exported from Zotero 7, ignore this block}\n'
            '@PREAMBLE{"\\newcommand{\\noop}[1]{}"}\n'
            '@string{IEEE = "IEEE Transactions"}\n'
            '@article{real2025,\n'
            '  title = {Deterministic Academic Publishing},\n'
            '  author = {Doe, Jane},\n'
            '  year = {2025},\n'
            '  doi = {10.1000/real}\n'
            '}\n'
        )
        with tempfile.NamedTemporaryFile("w", suffix=".bib", delete=False, encoding="utf-8") as f:
            f.write(bib_content)
            bib_path = f.name
        try:
            entries = verify_citations.parse_bib_file(bib_path)
            self.assertEqual(len(entries), 1, f"Expected 1 real entry, got: {entries}")
            self.assertEqual(entries[0]["key"], "real2025")
            self.assertEqual(entries[0]["type"], "article")

            with tempfile.TemporaryDirectory() as tmpdir:
                os.makedirs(os.path.join(tmpdir, "chapters"), exist_ok=True)
                with open(os.path.join(tmpdir, "metadata.yml"), "w", encoding="utf-8") as f:
                    f.write('---\ntitle: "Bib Meta Test"\n...\n')
                dst_bib = os.path.join(tmpdir, "references.bib")
                with open(dst_bib, "w", encoding="utf-8") as f:
                    f.write(bib_content)
                md_path = os.path.join(tmpdir, "chapters", "ch1.md")
                with open(md_path, "w", encoding="utf-8") as f:
                    f.write("# Intro\n\nSee [@real2025].\n")
                bib_keys, _, missing, orphan = report_doctor.check_citations(dst_bib, [md_path])
                self.assertEqual(bib_keys, {"real2025"})
                self.assertEqual(missing, {})
                self.assertEqual(orphan, set())
                proc = subprocess.run(
                    [sys.executable, os.path.join(ROOT_DIR, "scripts", "report-stats.py"), tmpdir, "--json"],
                    capture_output=True,
                    text=True,
                )
                self.assertEqual(proc.returncode, 0, proc.stderr)
                stats_json = json.loads(proc.stdout)
                self.assertEqual(stats_json["citations"]["bib_entries"], 1)
        finally:
            if os.path.exists(bib_path):
                os.remove(bib_path)

    def test_example_brand_logos_and_changelog_hygiene(self):
        ex1_chapters = os.path.join(ROOT_DIR, "examples", "01-Skripsi-Nasional", "chapters")
        for fname in sorted(os.listdir(ex1_chapters)):
            if not fname.endswith(".md"):
                continue
            with open(os.path.join(ex1_chapters, fname), "r", encoding="utf-8") as f:
                txt = f.read()
            self.assertNotIn("Laporan Generator", txt, f"Example 01 {fname} still references Laporan Generator")

        with open(os.path.join(ROOT_DIR, "templates/default/logo.jpg"), "rb") as f:
            canonical_logo = f.read()
        for ex_rel in (
            "examples/01-Skripsi-Nasional/logo.jpg",
            "examples/02-Makalah-Kuliah/logo.jpg",
            "examples/03-Jurnal-UAJY-IEEE/logo.jpg",
            "examples/04-Global-Thesis-EN/logo.jpg",
        ):
            with open(os.path.join(ROOT_DIR, ex_rel), "rb") as f:
                self.assertEqual(f.read(), canonical_logo, f"{ex_rel} must match templates/default/logo.jpg")

        with open(os.path.join(ROOT_DIR, "CHANGELOG.md"), "r", encoding="utf-8") as f:
            changelog = f.read()
        self.assertNotIn("100% English Codebase", changelog)
        self.assertIn("English-First Codebase", changelog)

    def test_prompt_md_full_humanizer_v2_coverage_and_guardrails(self):
        with open(os.path.join(ROOT_DIR, "docs/prompt.md"), "r", encoding="utf-8") as f:
            prompt = f.read()
        self.assertNotIn("Laporan Generator", prompt)
        self.assertIn("not an AI detector", prompt)
        self.assertIn("blader/humanizer", prompt)
        required_patterns = [
            "Not X but Y",
            "One-line closers",
            "Sayings that sound deep",
            "Staged run-up",
            "Arguing with no one",
            "Forced triads",
            "Repeated sentence openings",
            "Dashes",
            "Stacked qualifiers",
            "Hyphenated pairs",
            "Passive voice",
            "Overused AI words",
            "Inflated significance",
            "Vague connection",
            "Shallow -ing",
            "Sales language",
            "Borrowed authority",
            "Avoiding is, are, and has",
            "Bold as decoration",
            "Decorative headings",
            "Curly quotation marks",
            "Chatbot residue",
            "Knowledge-limit disclaimers",
            "heading repeated in the first sentence",
            "Writing about the document",
            "Re-explaining what the reader knows",
            "False ranges",
            "Challenges and Future Prospects",
            "Self-Audit",
            "Academic Soul",
        ]
        prompt_lower = prompt.lower()
        for pat in required_patterns:
            self.assertIn(pat.lower(), prompt_lower, f"docs/prompt.md missing Humanizer v2 topic: {pat}")

    def test_audit_forensics_structural_detectors_en_and_id(self):
        en_slop = (
            "The system serves as a groundbreaking platform that stands as a breathtaking milestone. "
            "It is not merely a compiler, but a game-changing paradigm shifting from theory to practice and from syntax to soul. "
            "Latency dropped by 12%, highlighting the importance of optimization and underscoring its value. "
            "It is worth noting that the results are strong. In conclusion, it can be stated that it works.\n\n"
            "- **Speed**: The tool runs quickly.\n"
            "- **Reliability**: The tool avoids crashes.\n"
            "- **Clarity**: The tool formats text.\n"
        )
        res_en = audit_forensics.analyze_text(en_slop)
        self.assertEqual(res_en["status"], "AUDITED")
        self.assertGreater(res_en["pattern_score"], 15, f"EN slop must fail strict threshold: {res_en}")
        tells_en = res_en.get("structural_tells", {})
        for key in (
            "copula_avoidance",
            "negative_parallelism",
            "shallow_participial",
            "false_ranges",
            "promotional_buzzwords",
            "bold_bullet_spam",
            "over_signposting",
        ):
            self.assertGreater(tells_en.get(key, 0), 0, f"EN structural tell '{key}' not detected: {tells_en}")

        id_slop = (
            "Sistem ini berfungsi sebagai terobosan luar biasa yang berperan sebagai pilar revolusioner. "
            "Pendekatan ini bukan sekadar alat bantu, melainkan paradigma tiada tanding mulai dari konsep hingga implementasi serta dari teori hingga masa depan. "
            "Latensi menurun 15%, menyoroti pentingnya efisiensi dan menggarisbawahi perlunya skala besar. "
            "Perlu dicatat bahwa hasil ini konsisten. Sebagai penutup, dapat disimpulkan bahwa model berjalan baik.\n\n"
            "- **Kecepatan**: Proses berjalan cepat.\n"
            "- **Keamanan**: Data terlindungi.\n"
            "- **Skalabilitas**: Beban tinggi tertangani.\n"
        )
        res_id = audit_forensics.analyze_text(id_slop)
        self.assertEqual(res_id["status"], "AUDITED")
        self.assertGreater(res_id["pattern_score"], 15, f"ID slop must fail strict threshold: {res_id}")
        tells_id = res_id.get("structural_tells", {})
        for key in (
            "copula_avoidance",
            "negative_parallelism",
            "shallow_participial",
            "false_ranges",
            "promotional_buzzwords",
            "bold_bullet_spam",
            "over_signposting",
        ):
            self.assertGreater(tells_id.get(key, 0), 0, f"ID structural tell '{key}' not detected: {tells_id}")

        code_and_frontmatter = (
            "---\n"
            "title: \"Test\"\n"
            "notes:\n"
            "- **Alpha**: ignored in yaml\n"
            "- **Beta**: ignored in yaml\n"
            "- **Gamma**: ignored in yaml\n"
            "---\n\n"
            "# Methodology\n\n"
            "Three indexes were tested. "
            "After flushing operating system page caches across five warm runs on 1.2 million synthetic PostgreSQL order rows, median read latency dropped from 42 ms to 9 ms while bulk inserts slowed by 14%. "
            "Peak RAM stayed below 180 MB. "
            "Because each write still updated two secondary B-tree pages on a single NVMe SSD, write amplification doubled whenever concurrent clients saturated the WAL buffer.\n\n"
            "```markdown\n"
            "- **One**: inside fenced code\n"
            "- **Two**: inside fenced code\n"
            "- **Three**: inside fenced code\n"
            "```\n"
        )
        res_clean = audit_forensics.analyze_text(code_and_frontmatter)
        self.assertEqual(res_clean["status"], "AUDITED")
        self.assertEqual(res_clean.get("structural_tells", {}).get("bold_bullet_spam", 0), 0, "Fenced code and frontmatter must not trigger bold_bullet_spam")
        self.assertLessEqual(res_clean["pattern_score"], 15, f"Clean technical prose must pass strict threshold: {res_clean}")

        crlf_fenced = "```markdown\r\n- **One**: a\r\n- **Two**: b\r\n- **Three**: c\r\n```\r\n"
        self.assertEqual(audit_forensics.count_bold_bullet_spam(crlf_fenced), 0, "CRLF fenced code blocks must not trigger bold_bullet_spam")

    def test_assets_slim_and_readme_lockup_only(self):
        assets_dir = os.path.join(ROOT_DIR, "assets")
        actual = sorted(os.listdir(assets_dir))
        expected = [
            "nyerast-icon-dark.svg",
            "nyerast-icon-light.svg",
            "nyerast-lockup-dark.svg",
            "nyerast-lockup-light.svg",
        ]
        self.assertEqual(actual, expected, f"assets/ should only keep canonical icon and lockup SVGs, got: {actual}")
        self.assertFalse(os.path.exists(os.path.join(ROOT_DIR, ".devcontainer")), ".devcontainer should be removed")

        with open(os.path.join(ROOT_DIR, "README.md"), "r", encoding="utf-8") as f:
            readme = f.read()
        self.assertNotIn("nyerast-readme-banner.png", readme)
        self.assertIn("assets/nyerast-lockup-dark.svg", readme)
        self.assertIn("assets/nyerast-lockup-light.svg", readme)

    def test_audit_forensics_short_preface_passes_and_monotony_fails(self):
        short_preface = (
            "# KATA PENGANTAR {-}\n\n"
            'Puji syukur ke hadirat Tuhan Yang Maha Esa atas terselesaikannya penyusunan dokumen berjudul **"Uji Sistem"**.\n\n'
            "Dokumen ini disusun menggunakan pipeline Nyerast berbasis Markdown modular, Pandoc, Typst, dan OpenXML untuk menghasilkan keluaran PDF serta DOCX yang konsisten.\n\n"
            "Ucapan terima kasih disampaikan kepada dosen pembimbing, rekan sejawat, serta pihak institusi yang telah memberikan dukungan dan masukan selama penyusunan naskah ini.\n"
        )
        res_preface = audit_forensics.analyze_text(short_preface)
        self.assertEqual(res_preface["status"], "AUDITED")
        self.assertLessEqual(res_preface["pattern_score"], 15, f"Short 3-sentence preface with 0 tells must pass strict: {res_preface}")

        robotic_monotony = " ".join([
            "The system processes each input file through a fixed parser stage cleanly.",
            "The module validates every output field against a static schema definition daily.",
            "The runner executes each build target inside a clean temporary folder safely.",
            "The filter converts every heading node into a numbered section element quickly.",
            "The script updates every page reference inside the final archive package reliably.",
            "The tester checks every sample project across the local build pipeline regularly.",
            "The packer writes every source artifact into a single release bundle neatly.",
        ])
        res_mono = audit_forensics.analyze_text(robotic_monotony)
        self.assertEqual(res_mono["status"], "AUDITED")
        self.assertGreater(res_mono["pattern_score"], 15, f"7 uniform-length robotic sentences must exceed strict threshold: {res_mono}")

    def test_report_doctor_journal_mode_does_not_require_cover_md(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            os.makedirs(os.path.join(tmpdir, "chapters"), exist_ok=True)
            with open(os.path.join(tmpdir, "metadata.yml"), "w", encoding="utf-8") as f:
                f.write('---\ntitle: "IEEE Paper"\npreset: "ieee-paper"\ndoc_type: "journal"\nauthor:\n  - name: "Ada"\ninstitution: "MIT"\nyear: "2026"\n...\n')
            with open(os.path.join(tmpdir, "references.bib"), "w", encoding="utf-8") as f:
                f.write("@book{k1, title={Book}, year={2026}}\n")
            with open(os.path.join(tmpdir, "chapters", "chapter1.md"), "w", encoding="utf-8") as f:
                f.write("# INTRODUCTION\n\nSee [@k1].\n")
            self.assertEqual(report_doctor.detect_doc_type(os.path.join(tmpdir, "metadata.yml"), ROOT_DIR), "journal")
            proc = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts", "report-doctor.py"), tmpdir, "--json"],
                capture_output=True,
                text=True,
            )
            payload = json.loads(proc.stdout)
            req_names = [item["file"] for item in payload["required_files"]]
            self.assertNotIn("cover.md", req_names, "Journal workspace must not require cover.md in report-doctor.py")

    def test_template_typ_top_level_page_numbering_and_table_caption_docs(self):
        with open(os.path.join(ROOT_DIR, "templates", "default", "template.typ"), "r", encoding="utf-8") as f:
            tpl = f.read()
        self.assertIn('numbering: if is-journal { "1" } else { "i" }', tpl)
        self.assertIn("#page(numbering: none)[", tpl)
        self.assertNotIn('#set page(numbering: "1")', tpl)
        self.assertNotIn('#set page(numbering: "i")', tpl)
        self.assertIn("trim()) $it.nip$", tpl, "Approval sheet must keep a space between ID prefix and supervisor number")
        self.assertIn("trim()) $approval.dean.nip$", tpl, "Approval sheet must keep a space between ID prefix and dean number")
        self.assertNotIn("#set par(leading: 0.75em)", tpl, "template.typ must not clobber preset line_spacing")
        self.assertEqual(tpl.count("#show raw.where(block: true):"), 1, "template.typ must not duplicate raw block show rule")

        for rel in ("docs/prompt.md", "docs/syntax-cheatsheet.md"):
            with open(os.path.join(ROOT_DIR, rel), "r", encoding="utf-8") as f:
                txt = f.read()
            self.assertNotIn("{#tbl:", txt, f"{rel} should not instruct pandoc-crossref {{#tbl:...}} table captions")


class TestSecurityAndReleaseAudit(unittest.TestCase):
    def test_docx_lua_escapes_toc_xml_and_clears_journal_meta(self):
        with open(os.path.join(ROOT_DIR, "templates", "default", "docx.lua"), "r", encoding="utf-8") as f:
            lua = f.read()
        self.assertLess(lua.index("local function xml_escape"), lua.index("local function toc_entry"))
        self.assertIn("xml_escape(e.id", lua)
        self.assertIn("xml_escape(e.text", lua)
        journal_block = lua[lua.index("if is_journal then"):lua.index("if title ~= \"\" then\n    local tlines")]
        self.assertIn("meta.title = nil", journal_block)
        self.assertIn("keywords_id", journal_block)
        self.assertIn("keywords_en", journal_block)

    def test_output_name_rejects_reserved_and_shell_chars(self):
        import output_name as oname
        with tempfile.TemporaryDirectory() as tmp:
            meta = os.path.join(tmp, "metadata.yml")
            for bad in ("CON", "nul", "COM1", "-flag", "foo.", "bad&name", "bad|pipe", "a<b>c"):
                with open(meta, "w", encoding="utf-8") as f:
                    f.write(f'output_name: "{bad}"\n')
                with self.assertRaises(ValueError, msg=f"Expected rejection for {bad}"):
                    oname.resolve_output_name(tmp)
            with open(meta, "w", encoding="utf-8") as f:
                f.write('output_name: "MyThesis_2026"\n')
            self.assertEqual(oname.resolve_output_name(tmp), "MyThesis_2026")

    def test_verify_citations_strict_bib_and_doi_validation(self):
        self.assertIsNone(verify_citations.find_bib_file("/nonexistent/does_not_exist.bib"))
        self.assertIsNone(verify_citations.clean_doi("10.1000/../admin"))
        self.assertIsNone(verify_citations.clean_doi("not-a-doi"))
        self.assertIsNone(verify_citations.clean_doi("10.1000/abc?x=1"))
        self.assertEqual(verify_citations.clean_doi("https://doi.org/10.1037/0000165-000"), "10.1037/0000165-000")

        with tempfile.TemporaryDirectory() as tmp:
            bad_cache = os.path.join(tmp, "list_cache.json")
            with open(bad_cache, "w", encoding="utf-8") as f:
                f.write("[1, 2, 3]")
            self.assertEqual(verify_citations.load_cache(bad_cache), {})

    def test_report_doctor_explicit_missing_dir_and_empty_image(self):
        proc = subprocess.run(
            [sys.executable, os.path.join(ROOT_DIR, "scripts/report-doctor.py"), "/nonexistent/nyerast_missing_dir", "--json"],
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(proc.returncode, 0)
        with tempfile.TemporaryDirectory() as tmp:
            md = os.path.join(tmp, "ch1.md")
            with open(md, "w", encoding="utf-8") as f:
                f.write("# Intro\n\n![](   )\n![Alt](<sub dir/pic.png>)\n")
            total, broken = report_doctor.check_images([md], base_dir=tmp)
            self.assertEqual(total, 2)
            self.assertEqual(len(broken), 2)
            self.assertEqual(broken[1][0], "sub dir/pic.png")

    def test_audit_forensics_does_not_glob_arbitrary_nonexistent_pattern(self):
        self.assertEqual(audit_forensics.collect_files("/nonexistent/*.md"), [])

    def test_scan_preset_rejects_traversal_id_and_emits_lang(self):
        with tempfile.TemporaryDirectory() as tmp:
            txt = os.path.join(tmp, "guide.txt")
            with open(txt, "w", encoding="utf-8") as f:
                f.write("Pedoman Penulisan Skripsi Universitas Contoh Margin 4-4-3-3 BAB I\n")
            bad = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/scan-preset.py"), txt, "--preset-id", "../evil", "--output-dir", tmp, "--non-interactive"],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(bad.returncode, 0)
            ok = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/scan-preset.py"), txt, "--preset-id", "contoh-skripsi", "--output-dir", tmp, "--non-interactive"],
                capture_output=True,
                text=True,
            )
            self.assertEqual(ok.returncode, 0, ok.stderr)
            with open(os.path.join(tmp, "contoh-skripsi.yml"), "r", encoding="utf-8") as f:
                yml = f.read()
            self.assertIn('lang: "id"', yml)

    def test_ingest_rejects_oversized_docx_xml(self):
        import zipfile
        with tempfile.TemporaryDirectory() as tmp:
            zpath = os.path.join(tmp, "bomb.docx")
            with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as zf:
                zf.writestr("word/document.xml", "A" * (51 * 1024 * 1024))
            proc = subprocess.run(
                [sys.executable, os.path.join(ROOT_DIR, "scripts/ingest.py"), zpath],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("safety limit", proc.stderr.lower())

    def test_audit_forensics_abbreviation_word_boundary_and_new_tells(self):
        en = audit_forensics.split_into_sentences(
            "We evaluated this approach. Latency remained high. Throughput was optimal. Results matched our model."
        )
        self.assertEqual(len(en), 4, en)
        id_s = audit_forensics.split_into_sentences(
            "Pengujian ini telah selesai. Hasilnya sangat mudah. Data ini cukup rasional. Sistem berjalan stabil."
        )
        self.assertEqual(len(id_s), 4, id_s)
        abbr = audit_forensics.split_into_sentences("Ditulis oleh Dr. Budi di Hal. 5. Selesai diuji.")
        self.assertEqual(len(abbr), 2, abbr)
        res = audit_forensics.analyze_text(
            "Great question! Here is the revised paragraph for your paper. "
            "As an AI language model, experts widely agree that the method works well. "
            "🚀 Results are shown below in detail with clear metrics across five trials."
        )
        tells = res.get("structural_tells", {})
        self.assertGreaterEqual(tells.get("chatbot_residue", 0), 1)
        self.assertGreaterEqual(tells.get("knowledge_disclaimers", 0), 1)
        self.assertGreaterEqual(tells.get("borrowed_authority", 0), 1)
        self.assertGreaterEqual(tells.get("decorative_emojis", 0), 1)

    def test_finalize_docx_linebreak_and_multi_front_matter_footers(self):
        xml = (
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<w:body>'
            '<w:p><w:r><w:t>COVER</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>LEMBAR PENGESAHAN</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>ABSTRAK</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>KATA PENGANTAR</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>BAB I</w:t><w:br/><w:t>PENDAHULUAN</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>BAB II</w:t><w:br/><w:t>TINJAUAN PUSTAKA</w:t></w:r></w:p>'
            '</w:body></w:document>'
        )
        kinds = finalize_docx.classify_document_headings(xml)
        self.assertEqual(kinds["BAB I PENDAHULUAN"], "roman")
        self.assertEqual(kinds["BAB II TINJAUAN PUSTAKA"], "decimal-start")
        out, _ = finalize_docx.process(xml)
        self.assertEqual(out.count("footerReference"), 4, "Only the cover sectPr should drop footerReference")
        self.assertIn('w:fmt="lowerRoman" w:start="1"', out)
        self.assertIn('w:fmt="decimal" w:start="1"', out)

    def test_docx_pagenum_unescapes_xml_entities(self):
        para = (
            '<w:p w14:paraId="1234"><w:hyperlink w:anchor="r-d">'
            '<w:r><w:t>RESEARCH &amp; </w:t></w:r><w:r><w:t>DEVELOPMENT</w:t></w:r>'
            '</w:hyperlink><w:r><w:instrText xml:space="preserve"> PAGEREF r-d \\h </w:instrText></w:r></w:p>'
        )
        entries = docx_pagenum.parse_entries(para)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0][2], "RESEARCH & DEVELOPMENT")

    def test_output_name_rejects_dot_suffixed_reserved_names(self):
        import output_name
        for bad_name in ("CON.backup", "NUL.foo", "com1.v2"):
            with tempfile.TemporaryDirectory() as tmp:
                with open(os.path.join(tmp, "metadata.yml"), "w", encoding="utf-8") as f:
                    f.write(f'title: "Test"\noutput_name: "{bad_name}"\n')
                with self.assertRaises(ValueError):
                    output_name.resolve_output_name(tmp)

    def test_fish_completion_no_chained_long_flags(self):
        import re
        fish_path = os.path.join(ROOT_DIR, "completions", "nyerast.fish")
        with open(fish_path, "r", encoding="utf-8") as f:
            for idx, line in enumerate(f, 1):
                if line.strip().startswith("complete "):
                    long_flags = re.findall(r"(?:^|\s)-l\s+", line)
                    self.assertLessEqual(len(long_flags), 1, f"nyerast.fish:{idx} chains multiple -l flags")

    def test_finalize_docx_dedupes_adjacent_empty_sectpr_and_applies_margins(self):
        xml = (
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body>'
            '<w:p><w:r><w:t>COVER</w:t></w:r></w:p>'
            '<w:p><w:pPr><w:sectPr><w:pgMar w:top="1134" w:right="1417" w:bottom="1701" w:left="1417"/></w:sectPr></w:pPr></w:p>'
            '<w:bookmarkStart w:id="1" w:name="preface"/>'
            '<w:p><w:pPr><w:sectPr><w:pgMar w:top="1134" w:right="1417" w:bottom="1701" w:left="1417"/></w:sectPr></w:pPr></w:p>'
            '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>PREFACE</w:t></w:r></w:p>'
            '<w:sectPr><w:pgMar w:top="1134" w:right="1417" w:bottom="1701" w:left="1417"/></w:sectPr>'
            '</w:body></w:document>'
        )
        root, is_frag, decl, ns = finalize_docx._parse_xml_or_fragment(xml)
        finalize_docx.apply_explicit_margins_tree(root, (1077, 1077, 1440, 1077))
        removed = finalize_docx._dedupe_adjacent_empty_sectpr(root)
        self.assertEqual(removed, 1)
        out = finalize_docx._serialize_xml_or_fragment(root, is_frag, decl, ns)
        self.assertIn('w:top="1077"', out)
        self.assertIn('w:bottom="1440"', out)
        self.assertEqual(out.count("w:sectPr"), 4)

    def test_docx_pagenum_case_insensitive_and_excludes_toc_page(self):
        pages = {
            1: ["Cover Title"],
            2: ["Kata Pengantar", "Isi pengantar.", "i"],
            3: ["DAFTAR ISI", "KATA PENGANTAR ..... ii", "ii"],
        }
        self.assertEqual(docx_pagenum.find_page(pages, "KATA PENGANTAR", 1, 3, exclude_pages={3}), 2)
        self.assertIsNone(docx_pagenum.find_page({3: ["DAFTAR ISI", "LIST OF FIGURES ..... iii"]}, "LIST OF FIGURES", 3, 3, exclude_pages={3}))

    def test_audit_forensics_avoids_scholarly_symbol_and_draft_false_positives(self):
        res = audit_forensics.analyze_text(
            "Berikut adalah draft awal arsitektur sistem pengujian yang dirancang secara bertahap. "
            "Kolom tabel menandai hasil lolos dengan ✓, gagal dengan ✗, bintang ✦, dan notasi musik ♯ atau ♭. "
            "Contoh simbol di inline code `🚀` juga diabaikan pada evaluasi heuristik."
        )
        tells = res.get("structural_tells", {})
        self.assertEqual(tells.get("decorative_emojis", 0), 0, tells)
        self.assertEqual(tells.get("chatbot_residue", 0), 0, tells)


if __name__ == "__main__":
    unittest.main(verbosity=2)

