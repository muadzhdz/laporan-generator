# PENUTUP

## Kesimpulan

Berdasarkan perancangan, implementasi, dan serangkaian pengujian yang telah dilakukan pada proyek **Nyerast**, dapat ditarik beberapa simpulan utama:

1. Efektivitas pemisahan konten dan penyajian: penerapan format teks Markdown memisahkan isi naskah dari kerumitan tata letak visual sehingga pergeseran tata letak tereliminasi dan kolaborasi tim melalui Git menjadi jauh lebih praktis.

2. Keunggulan engine *typesetting* Typst: ukuran instalasi turun dari 4.5 GB menjadi 25 MB dengan waktu kompilasi sub-detik dan kualitas tipografi yang memenuhi standar akademik nasional.

3. Keberhasilan solusi multi-pass DOCX: kombinasi filter Pandoc Lua, injeksi OpenXML, dan sinkronisasi nomor halaman via LibreOffice menghasilkan dokumen Word resmi dengan penomoran Romawi dan Arab yang terpisah rapi.

4. Fleksibilitas sistem preset kampus: preset deklaratif memudahkan sivitas akademika menyesuaikan margin dokumen secara instan tanpa menyunting template inti.

5. Keandalan dan keterulangan sistem: dukungan konfigurasi Nix menjamin lingkungan build identik lintas sistem operasi dengan seluruh pengujian lulus tanpa galat.

## Saran

Beberapa peluang pengembangan lanjutan yang direkomendasikan untuk memperluas manfaat proyek ini meliputi:

1. Antarmuka web interaktif: membangun antarmuka berbasis peramban agar pengguna dapat menyunting naskah tanpa instalasi terminal lokal.

2. Ekspansi koleksi preset kampus: menambahkan format resmi untuk perguruan tinggi lain di Indonesia secara berkala.

3. Penyempurnaan integrasi editor: menyediakan ekstensi editor dengan fitur pelengkapan otomatis sitasi BibTeX dan live preview.
