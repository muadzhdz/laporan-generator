## Catatan Sebelum Membuka Pull Request
Pull Request ini ditujukan untuk perbaikan bug, penambahan fitur, preset kampus/jurnal, atau pembaruan dokumentasi pada `laporan-generator`. Jangan membuka PR ke repositori upstream untuk menyimpan tugas kuliah atau dokumen laporan pribadi pada fork Anda.

## Deskripsi Perubahan
Jelaskan perubahan yang dilakukan dan alasannya.

## Issue Terkait
Fixes #

## Checklist Verifikasi Kontributor
- [ ] Seluruh pengujian lokal lulus (`./test.sh` atau `make test`).
- [ ] Unit test Python lulus (`python3 scripts/test_scripts.py`).
- [ ] Pengujian integrasi MCP lulus (`node tests/test_mcp.js`).
- [ ] Jika mengubah berkas kanonik (`scripts/`, `presets/`, `docs/`, `templates/default/`, `build*.sh`, `laporan*`), sinkronisasi resource internal sudah dijalankan (`node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"`).
- [ ] Dokumentasi terkait (`README.md`, `docs/`, atau `docs/preset-sources.md`) sudah diperbarui bila relevan.
- [ ] Perubahan tidak mematahkan paritas lintas platform (Linux, macOS, Windows PowerShell).
