#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$DIR")"

echo "=== Verifying Compilation of All Sample Documents ==="
echo ""

EXAMPLES=(
  "01-Skripsi-Nasional"
  "02-Makalah-Kuliah"
  "03-Jurnal-UAJY-IEEE"
)

for ex in "${EXAMPLES[@]}"; do
  EX_DIR="$DIR/$ex"
  echo "--> Building: $ex..."
  node "$ROOT_DIR/bin/nyerast.js" pdf "$EX_DIR"
  PDF_FILE="$EX_DIR/Laporan.pdf"
  if [ ! -f "$PDF_FILE" ]; then
    echo "ERROR: $PDF_FILE was not generated."
    exit 1
  fi
  SIZE=$(stat -c%s "$PDF_FILE" 2>/dev/null || stat -f%z "$PDF_FILE" 2>/dev/null)
  if [ "$SIZE" -lt 10000 ]; then
    echo "ERROR: $PDF_FILE is too small ($SIZE bytes)."
    exit 1
  fi
  echo "    [OK] PDF generated ($SIZE bytes)"
done

echo ""
echo "=== All sample projects compiled and verified! ==="
