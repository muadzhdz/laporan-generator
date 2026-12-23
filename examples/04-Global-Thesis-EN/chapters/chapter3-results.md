# RESULTS AND CONCLUSION

## Empirical Findings

Across test manuscripts containing 3 to 5 chapters and structured tables, PDF compilation completes in under 300 milliseconds after Pandoc conversion. Both PDF and DOCX outputs preserve Roman front-matter numerals (`i, ii`) and reset Arabic body numbering (`1, 2`) at Chapter I.

## Limitations and Future Work

DOCX pagination still depends on the target word processor refreshing cached `PAGEREF` fields unless LibreOffice headless post-processing is installed. Future iterations will add automated visual diffing between rendered PDF pages and LibreOffice-exported DOCX snapshots.
