#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$DIR")"

echo "=== Verifying Compilation of All Sample Documents ==="
echo ""

EXAMPLES=(
  "01-Skripsi-Nasional:id:thesis"
  "02-Makalah-Kuliah:id:thesis"
  "03-Jurnal-UAJY-IEEE:id:journal"
  "04-Global-Thesis-EN:en:thesis"
  "05-IEEE-Paper-EN:en:journal"
)

for entry in "${EXAMPLES[@]}"; do
  IFS=":" read -r ex lang mode <<< "$entry"
  EX_DIR="$DIR/$ex"
  echo "--> Building: $ex ($lang / $mode, PDF + DOCX)..."

  if [ -f "$EX_DIR/template.typ" ] || [ -f "$EX_DIR/docx.lua" ]; then
    echo "ERROR: $ex contains stale local template.typ or docx.lua copy."
    exit 1
  fi

  node "$ROOT_DIR/bin/nyerast.js" build "$EX_DIR"

  PDF_FILE="$EX_DIR/Document.pdf"
  DOCX_FILE="$EX_DIR/Document.docx"
  if [ ! -f "$PDF_FILE" ]; then
    echo "ERROR: $PDF_FILE was not generated."
    exit 1
  fi
  if [ ! -f "$DOCX_FILE" ]; then
    echo "ERROR: $DOCX_FILE was not generated."
    exit 1
  fi

  PDF_SIZE=$(stat -c%s "$PDF_FILE" 2>/dev/null || stat -f%z "$PDF_FILE" 2>/dev/null)
  DOCX_SIZE=$(stat -c%s "$DOCX_FILE" 2>/dev/null || stat -f%z "$DOCX_FILE" 2>/dev/null)
  if [ "$PDF_SIZE" -lt 10000 ]; then
    echo "ERROR: $PDF_FILE is too small ($PDF_SIZE bytes)."
    exit 1
  fi
  if [ "$DOCX_SIZE" -lt 10000 ]; then
    echo "ERROR: $DOCX_FILE is too small ($DOCX_SIZE bytes)."
    exit 1
  fi

  if command -v pdftotext >/dev/null 2>&1; then
    PDF_TEXT=$(pdftotext "$PDF_FILE" - 2>/dev/null)
    if [ "$lang" = "id" ]; then
      if echo "$PDF_TEXT" | grep -qE "TABLE OF CONTENTS|CHAPTER I"; then
        echo "ERROR: $ex leaked English headings into Indonesian regional PDF."
        exit 1
      fi
      if [ "$mode" = "journal" ]; then
        if ! echo "$PDF_TEXT" | grep -q "Abstrak" || ! echo "$PDF_TEXT" | grep -q "DAFTAR PUSTAKA"; then
          echo "ERROR: $ex PDF missing Indonesian journal labels (Abstrak / DAFTAR PUSTAKA)."
          exit 1
        fi
      else
        if ! echo "$PDF_TEXT" | grep -q "DAFTAR ISI" || ! echo "$PDF_TEXT" | grep -q "BAB I"; then
          echo "ERROR: $ex PDF missing Indonesian thesis labels (DAFTAR ISI / BAB I)."
          exit 1
        fi
      fi
    else
      if echo "$PDF_TEXT" | grep -qE "DAFTAR ISI|BAB I|DAFTAR PUSTAKA|Abstrak"; then
        echo "ERROR: $ex leaked Indonesian headings into English PDF."
        exit 1
      fi
      if [ "$mode" = "journal" ]; then
        if ! echo "$PDF_TEXT" | grep -q "Abstract" || ! echo "$PDF_TEXT" | grep -q "REFERENCES"; then
          echo "ERROR: $ex PDF missing English journal labels (Abstract / REFERENCES)."
          exit 1
        fi
      else
        if ! echo "$PDF_TEXT" | grep -q "TABLE OF CONTENTS" || ! echo "$PDF_TEXT" | grep -q "CHAPTER I" || ! echo "$PDF_TEXT" | grep -q "REFERENCES"; then
          echo "ERROR: $ex PDF missing English thesis labels (TABLE OF CONTENTS / CHAPTER I / REFERENCES)."
          exit 1
        fi
      fi
    fi
  fi

  if command -v unzip >/dev/null 2>&1; then
    DOC_XML=$(unzip -p "$DOCX_FILE" word/document.xml 2>/dev/null)
    if [ "$lang" = "id" ]; then
      if echo "$DOC_XML" | grep -qE "TABLE OF CONTENTS|CHAPTER I"; then
        echo "ERROR: $ex leaked English headings into Indonesian regional DOCX."
        exit 1
      fi
      if [ "$mode" = "journal" ]; then
        if ! echo "$DOC_XML" | grep -q "DAFTAR PUSTAKA"; then
          echo "ERROR: $ex DOCX missing DAFTAR PUSTAKA heading."
          exit 1
        fi
      else
        if ! echo "$DOC_XML" | grep -q "DAFTAR ISI"; then
          echo "ERROR: $ex DOCX missing DAFTAR ISI heading."
          exit 1
        fi
      fi
    else
      if echo "$DOC_XML" | grep -qE "DAFTAR ISI|BAB I|DAFTAR PUSTAKA|Abstrak"; then
        echo "ERROR: $ex leaked Indonesian headings into English DOCX."
        exit 1
      fi
      if [ "$mode" = "journal" ]; then
        if ! echo "$DOC_XML" | grep -q "Abstract" || ! echo "$DOC_XML" | grep -q "REFERENCES"; then
          echo "ERROR: $ex DOCX missing English journal labels (Abstract / REFERENCES)."
          exit 1
        fi
      else
        if ! echo "$DOC_XML" | grep -q "TABLE OF CONTENTS" || ! echo "$DOC_XML" | grep -q "CHAPTER I" || ! echo "$DOC_XML" | grep -q "REFERENCES"; then
          echo "ERROR: $ex DOCX missing English thesis labels (TABLE OF CONTENTS / CHAPTER I / REFERENCES)."
          exit 1
        fi
      fi
    fi
  fi

  echo "    [OK] PDF ($PDF_SIZE bytes) + DOCX ($DOCX_SIZE bytes) verified ($lang / $mode)"
done

echo ""
echo "=== All 5 sample projects compiled and verified! ==="
