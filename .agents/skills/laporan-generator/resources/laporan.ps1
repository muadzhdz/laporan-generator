# ==============================================================================
# Laporan Generator CLI Helper for Windows PowerShell (.\laporan.ps1)
# ==============================================================================
param (
    [Parameter(Position=0)]
    [string]$Command = "help",
    [Parameter(Position=1)]
    [string]$SubCommand = "",
    [Parameter(Position=2)]
    [string]$Arg1 = "",
    [Parameter(Position=3)]
    [string]$Arg2 = "",
    [Parameter(ValueFromRemainingArguments=$true)]
    [string[]]$RemainingArgs
)

$ErrorActionPreference = "Stop"
$env:PYTHONUTF8 = "1"

# Pastikan folder localBin ada di PATH sesi saat ini jika ada
$localBin = Join-Path $env:LOCALAPPDATA "laporan-generator\bin"
if ((Test-Path $localBin) -and ($env:Path -notlike "*$localBin*")) {
    $env:Path = "$localBin;$env:Path"
}

function Get-PythonCommand {
    foreach ($cmd in @("python", "python3")) {
        $c = Get-Command $cmd -ErrorAction SilentlyContinue
        if ($c) {
            if ($c.Source -match "WindowsApps\\python") {
                continue
            }
            return $c.Source
        }
    }
    $fallback = Get-Command "python" -ErrorAction SilentlyContinue
    if ($fallback) { return $fallback.Source }
    return ""
}

function Show-Banner {
    Write-Host "  ========================================================" -ForegroundColor Cyan
    Write-Host "                 LAPORAN GENERATOR CLI v4.0.3             " -ForegroundColor Cyan
    Write-Host "     Otomatisasi Dokumen Akademik (Typst + DOCX Engine)   " -ForegroundColor Cyan
    Write-Host "  ========================================================" -ForegroundColor Cyan
    Write-Host ""
}

function Show-Help {
    Show-Banner
    Write-Host "Penggunaan:" -ForegroundColor White
    Write-Host "  .\laporan.ps1 <perintah> [opsi]" -ForegroundColor White
    Write-Host ""
    Write-Host "KOMPILASI & PRATINJAU:" -ForegroundColor Cyan
    Write-Host "  build               Kompilasi PDF dan DOCX sekaligus" -ForegroundColor Green
    Write-Host "  pdf                 Kompilasi dokumen PDF via Typst engine" -ForegroundColor Green
    Write-Host "  docx                Kompilasi dokumen Microsoft Word (.docx)" -ForegroundColor Green
    Write-Host "  view                Buka dokumen Laporan.pdf pada viewer sistem" -ForegroundColor Green
    Write-Host "  watch               Pantau perubahan berkas dan auto-rebuild live" -ForegroundColor Green
    Write-Host "  clean               Bersihkan berkas keluaran dan direktori temporer" -ForegroundColor Green
    Write-Host ""
    Write-Host "DIAGNOSTIK & KUALITAS AKADEMIK:" -ForegroundColor Cyan
    Write-Host "  doctor | check      Audit kesehatan dokumen (gambar, sitasi, sintaks)" -ForegroundColor Green
    Write-Host "  audit               Tinjau heuristik variasi dan pola tulisan" -ForegroundColor Green
    Write-Host "  citations verify    Verifikasi keabsahan tautan DOI via Crossref API" -ForegroundColor Green
    Write-Host "  stats               Analisis statistik kata, bab, dan estimasi halaman" -ForegroundColor Green
    Write-Host "  test                Jalankan automated test suite" -ForegroundColor Green
    Write-Host ""
    Write-Host "MANAJEMEN PROYEK & PRESET:" -ForegroundColor Cyan
    Write-Host "  init                Inisialisasi template dokumen laporan di folder aktif" -ForegroundColor Green
    Write-Host "  import              Konversi berkas (DOCX, PDF, PPTX, XLSX) ke Markdown" -ForegroundColor Green
    Write-Host "  preset list         Tampilkan seluruh 14 preset kampus & jurnal" -ForegroundColor Green
    Write-Host "  preset show <id>    Tampilkan rincian konfigurasi preset kampus" -ForegroundColor Green
    Write-Host "  preset apply <id>   Terapkan konfigurasi preset ke metadata.yml lokal" -ForegroundColor Green
    Write-Host "  preset diff <id>    Bandingkan konfigurasi metadata lokal dengan preset" -ForegroundColor Green
    Write-Host "  bundle              Kemas laporan (PDF, DOCX, MD) menjadi arsip zip rilis" -ForegroundColor Green
    Write-Host ""
    Write-Host "INTEGRASI AI AGENT & LINGKUNGAN:" -ForegroundColor Cyan
    Write-Host "  mcp                 Jalankan native MCP Server untuk AI Agent" -ForegroundColor Green
    Write-Host "  sync-skills         Sinkronkan MCP & skills ke Antigravity, Claude, OpenCode" -ForegroundColor Green
    Write-Host "  setup               Pasang dependensi otomatis Windows (Typst, Pandoc, Magick)" -ForegroundColor Green
    Write-Host "  uninstall           Hapus integrasi skills & symlinks dari sistem" -ForegroundColor Green
    Write-Host ""
    Write-Host "Opsi Tambahan:" -ForegroundColor Yellow
    Write-Host "  --preset <id>       Tentukan preset saat init/build" -ForegroundColor Yellow
    Write-Host "  --strict            Gagal jika skor pola tulisan heuristik > 15 (bukan detektor AI)" -ForegroundColor Yellow
    Write-Host "  --json              Keluarkan output dalam format JSON terstruktur" -ForegroundColor Yellow
    Write-Host "  --all               Audit seluruh berkas Markdown di dalam proyek" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Contoh:" -ForegroundColor Yellow
    Write-Host "  .\laporan.ps1 init skripsi-ku --preset ui-skripsi" -ForegroundColor White
    Write-Host "  .\laporan.ps1 preset apply itb-ta" -ForegroundColor White
    Write-Host "  .\laporan.ps1 doctor" -ForegroundColor White
    Write-Host "  .\laporan.ps1 audit --strict" -ForegroundColor White
    Write-Host "  .\laporan.ps1 build" -ForegroundColor White
}

function Cmd-Check {
    Show-Banner
    Write-Host "[1/2] Memeriksa Dependensi Sistem..." -ForegroundColor Blue

    $pyPath = Get-PythonCommand
    $pyFound = if ($pyPath) { Get-Command $pyPath -ErrorAction SilentlyContinue } else { $null }

    $imFound = Get-Command "magick" -ErrorAction SilentlyContinue
    if (-not $imFound -and -not ($env:OS -match "Windows")) {
        $imFound = Get-Command "convert" -ErrorAction SilentlyContinue
    }

    $deps = @(
        @{ Name="Pandoc"; Cmd="pandoc"; Found=(Get-Command "pandoc" -ErrorAction SilentlyContinue); Req=$true },
        @{ Name="Typst"; Cmd="typst"; Found=(Get-Command "typst" -ErrorAction SilentlyContinue); Req=$true },
        @{ Name="ImageMagick"; Cmd="magick/convert"; Found=$imFound; Req=$false },
        @{ Name="Python 3"; Cmd="python/python3"; Found=$pyFound; Req=$true },
        @{ Name="LibreOffice"; Cmd="soffice"; Found=(Get-Command "soffice" -ErrorAction SilentlyContinue); Req=$false }
    )

    $allOk = $true
    foreach ($d in $deps) {
        if ($d.Found) {
            Write-Host "  [OK] $($d.Name) ($($d.Cmd)) terpasang: $($d.Found.Source)" -ForegroundColor Green
        } else {
            if ($d.Req) {
                Write-Host "  [FAIL] $($d.Name) ($($d.Cmd)) TIDAK DITEMUKAN (Wajib)" -ForegroundColor Red
                $allOk = $false
            } else {
                Write-Host "  [INFO] $($d.Name) ($($d.Cmd)) tidak ditemukan (Opsional)" -ForegroundColor Yellow
            }
        }
    }

    Write-Host ""
    Write-Host "[2/2] Memeriksa Berkas Proyek..." -ForegroundColor Blue
    $tplPrefix = ""
    if (-not (Test-Path "metadata.yml") -and (Test-Path "templates/default/metadata.yml")) {
        $tplPrefix = "templates/default/"
    }
    $files = @("metadata.yml", "cover.md", "template.typ", "reference.docx", "references.bib", "docx.lua")
    foreach ($f in $files) {
        $targetPath = Join-Path $tplPrefix $f
        if (Test-Path $targetPath) {
            Write-Host "  [OK] Berkas $f ditemukan ($targetPath)" -ForegroundColor Green
        } else {
            Write-Host "  [FAIL] Berkas $f tidak ditemukan" -ForegroundColor Red
            $allOk = $false
        }
    }

    $dirs = @("presets", "${tplPrefix}chapters")
    foreach ($d in $dirs) {
        if (Test-Path $d) {
            Write-Host "  [OK] Direktori $d ditemukan" -ForegroundColor Green
        } else {
            Write-Host "  [FAIL] Direktori $d tidak ditemukan" -ForegroundColor Red
            $allOk = $false
        }
    }

    Write-Host ""
    if ($allOk) {
        Write-Host "Semua dependensi dan berkas proyek lengkap dan siap digunakan!" -ForegroundColor Green
    } else {
        Write-Host "Ada beberapa komponen yang kurang. Gunakan Docker jika ingin bebas instalasi lokal." -ForegroundColor Yellow
    }
}

function Resolve-BuildDir {
    param ([string]$TargetDir = "")
    if ($TargetDir -and (Test-Path $TargetDir)) {
        return (Resolve-Path $TargetDir).Path
    }
    if ((Test-Path "metadata.yml") -and (Test-Path "chapters")) {
        return (Get-Location).Path
    }
    $tplDir = Join-Path $PSScriptRoot "templates\default"
    if ((Test-Path (Join-Path $tplDir "metadata.yml")) -and (Test-Path (Join-Path $tplDir "chapters"))) {
        return $tplDir
    }
    return (Get-Location).Path
}

function Get-YamlScalar {
    param ([string]$FilePath, [string]$KeyPattern)
    if (-not (Test-Path $FilePath)) { return "" }
    $lines = Get-Content $FilePath -ErrorAction SilentlyContinue
    foreach ($line in $lines) {
        if ($line -match "^\s*(?:$KeyPattern)\s*:\s*(.*)$") {
            $val = $matches[1] -replace "\s*#.*$", ""
            $val = $val.Trim().Trim('"').Trim("'")
            return $val
        }
    }
    return ""
}

function Resolve-BuildConfig {
    $presetName = Get-YamlScalar "metadata.yml" "preset|margin_preset"
    $presetFile = ""
    if ($presetName -and (Test-Path "presets\$presetName.yml")) {
        $presetFile = "presets\$presetName.yml"
    } elseif ($presetName -and (Test-Path (Join-Path $PSScriptRoot "presets\$presetName.yml"))) {
        $presetFile = Join-Path $PSScriptRoot "presets\$presetName.yml"
    } elseif (Test-Path "presets\standard.yml") {
        $presetFile = "presets\standard.yml"
    } elseif (Test-Path (Join-Path $PSScriptRoot "presets\standard.yml")) {
        $presetFile = Join-Path $PSScriptRoot "presets\standard.yml"
    }

    $docType = Get-YamlScalar "metadata.yml" "doc_type"
    if (-not $docType -and $presetFile) {
        $docType = Get-YamlScalar $presetFile "doc_type"
    }

    $reqCsl = Get-YamlScalar "metadata.yml" "csl|citation_style"
    if (-not $reqCsl -and $presetFile) {
        $reqCsl = Get-YamlScalar $presetFile "csl|citation_style"
    }
    $cslFile = "apa.csl"
    if ($reqCsl -eq "ieee" -or $reqCsl -eq "ieee.csl") {
        $cslFile = "ieee.csl"
    }
    if (-not (Test-Path $cslFile)) {
        $fallbackCsl = Join-Path $PSScriptRoot "templates\default\$cslFile"
        if (Test-Path $fallbackCsl) { $cslFile = $fallbackCsl }
    }

    $topDiv = if ($docType -eq "journal") { "section" } else { "chapter" }
    $naturalKey = { [regex]::Replace($_.Name, '\d+', { param($m) $m.Value.PadLeft(10, '0') }) }

    if ($docType -eq "journal") {
        $chapters = Get-ChildItem -Path "chapters" -Filter "*.md" | Where-Object { $_.Name -ne "cover.md" } | Sort-Object $naturalKey | ForEach-Object { $_.FullName }
        $inputFiles = @($chapters)
    } else {
        $chapters = Get-ChildItem -Path "chapters" -Filter "bab*.md" | Sort-Object $naturalKey | ForEach-Object { $_.FullName }
        if (-not $chapters) {
            throw "Tidak ada berkas bab*.md di direktori chapters/."
        }
        $inputFiles = @("cover.md") + @($chapters)
    }

    return @{
        PresetOpt  = if ($presetFile) { "--metadata-file=$presetFile" } else { "" }
        DocType    = $docType
        CslFile    = $cslFile
        TopDiv     = $topDiv
        InputFiles = $inputFiles
    }
}

function Cmd-Build-PDF {
    param ([string]$TargetDir = "")
    Show-Banner
    Write-Host "Membangun Dokumen PDF (Typst Engine)..." -ForegroundColor Blue

    if (-not (Get-Command "pandoc" -ErrorAction SilentlyContinue)) {
        throw "Pandoc tidak ditemukan di PATH. Jalankan '.\laporan.ps1 setup' atau pasang Pandoc terlebih dahulu."
    }
    if (-not (Get-Command "typst" -ErrorAction SilentlyContinue)) {
        throw "Typst tidak ditemukan di PATH. Jalankan '.\laporan.ps1 setup' atau pasang Typst terlebih dahulu."
    }

    $workDir = Resolve-BuildDir $TargetDir
    Push-Location $workDir
    try {
        if (-not (Test-Path "chapters")) {
            throw "Direktori chapters/ tidak ditemukan di $workDir."
        }

        $cfg = Resolve-BuildConfig
        $pandocArgs = @()
        $pandocArgs += $cfg.InputFiles
        $pandocArgs += "--template=template.typ"
        if ($cfg.PresetOpt) { $pandocArgs += $cfg.PresetOpt }
        $pandocArgs += "--metadata-file=metadata.yml"
        $pandocArgs += "--citeproc"
        $pandocArgs += "--bibliography=references.bib"
        $pandocArgs += "--csl=$($cfg.CslFile)"
        $pandocArgs += "--metadata=reference-section-title=DAFTAR PUSTAKA"
        $pandocArgs += "--top-level-division=$($cfg.TopDiv)"
        $pandocArgs += "--pdf-engine=typst"
        $pandocArgs += "--no-highlight"
        $pandocArgs += @("-o", "Laporan.pdf")

        & pandoc $pandocArgs
        if ($LASTEXITCODE -eq 0) {
            Write-Host ""
            Write-Host "=== PDF BERHASIL DIBUAT ===" -ForegroundColor Green
            Write-Host "Lokasi: $(Get-Location)\Laporan.pdf" -ForegroundColor Cyan
        } else {
            throw "Kompilasi PDF gagal (exit code $LASTEXITCODE)."
        }
    } finally {
        Pop-Location
    }
}

function Cmd-Build-DOCX {
    param ([string]$TargetDir = "")
    Show-Banner
    Write-Host "Membangun Dokumen Microsoft Word (DOCX Multi-Pass)..." -ForegroundColor Blue

    if (-not (Get-Command "pandoc" -ErrorAction SilentlyContinue)) {
        throw "Pandoc tidak ditemukan di PATH. Jalankan '.\laporan.ps1 setup' atau pasang Pandoc terlebih dahulu."
    }

    $pyCmd = Get-PythonCommand
    if (-not $pyCmd) {
        throw "Python 3 dibutuhkan untuk memproses DOCX."
    }

    $workDir = Resolve-BuildDir $TargetDir
    Push-Location $workDir
    try {
        if (-not (Test-Path "chapters")) {
            throw "Direktori chapters/ tidak ditemukan di $workDir."
        }

        $cfg = Resolve-BuildConfig
        $tmpDocx = [System.IO.Path]::GetTempFileName() + ".docx"
        $sectDocx = [System.IO.Path]::GetTempFileName() + ".docx"

        $finalizeScript = if (Test-Path "scripts\finalize-docx.py") { "scripts\finalize-docx.py" } else { Join-Path $PSScriptRoot "scripts\finalize-docx.py" }
        $pagenumScript = if (Test-Path "scripts\docx-pagenum.py") { "scripts\docx-pagenum.py" } else { Join-Path $PSScriptRoot "scripts\docx-pagenum.py" }

        try {
            $pandocArgs = @()
            $pandocArgs += $cfg.InputFiles
            if ($cfg.PresetOpt) { $pandocArgs += $cfg.PresetOpt }
            $pandocArgs += "--metadata-file=metadata.yml"
            $pandocArgs += "--citeproc"
            $pandocArgs += "--bibliography=references.bib"
            $pandocArgs += "--csl=$($cfg.CslFile)"
            $pandocArgs += "--metadata=reference-section-title=DAFTAR PUSTAKA"
            $pandocArgs += "--top-level-division=$($cfg.TopDiv)"
            $pandocArgs += "--reference-doc=reference.docx"
            $pandocArgs += "--lua-filter=docx.lua"
            $pandocArgs += @("-o", $tmpDocx)

            & pandoc $pandocArgs
            if ($LASTEXITCODE -ne 0) {
                throw "Kompilasi Pandoc ke DOCX gagal (exit code $LASTEXITCODE)."
            }

            & $pyCmd $finalizeScript $tmpDocx $sectDocx
            if ($LASTEXITCODE -ne 0) {
                throw "Pemrosesan struktur DOCX gagal (exit code $LASTEXITCODE)."
            }
            & $pyCmd $pagenumScript $sectDocx Laporan.docx
            if ($LASTEXITCODE -ne 0) {
                throw "Finalisasi nomor halaman DOCX gagal (exit code $LASTEXITCODE)."
            }

            if (Test-Path "Laporan.docx") {
                Write-Host ""
                Write-Host "=== DOCX BERHASIL DIBUAT ===" -ForegroundColor Green
                Write-Host "Lokasi: $(Get-Location)\Laporan.docx" -ForegroundColor Cyan
            } else {
                throw "Build DOCX berakhir tanpa menghasilkan Laporan.docx."
            }
        } finally {
            Remove-Item -Force -ErrorAction SilentlyContinue $tmpDocx, $sectDocx
        }
    } finally {
        Pop-Location
    }
}

function Cmd-Build {
    param ([string]$TargetDir = "")
    Show-Banner
    Write-Host "[1/2] Membangun Dokumen PDF (Typst Engine)..." -ForegroundColor Blue
    Cmd-Build-PDF $TargetDir
    Write-Host ""
    Write-Host "[2/2] Membangun Dokumen Microsoft Word (DOCX Multi-Pass)..." -ForegroundColor Blue
    Cmd-Build-DOCX $TargetDir
    $workDir = Resolve-BuildDir $TargetDir
    if (-not (Test-Path (Join-Path $workDir "Laporan.pdf")) -or -not (Test-Path (Join-Path $workDir "Laporan.docx"))) {
        throw "Build belum menghasilkan PDF dan DOCX yang diperlukan."
    }
    Write-Host ""
    Write-Host "Dokumen PDF dan DOCX berhasil diproses!" -ForegroundColor Green
}

function Escape-Yaml {
    param ([string]$Val)
    if (-not $Val) { return "" }
    $Val = $Val -replace "\\", "\\\\"
    $Val = $Val -replace '"', '\"'
    $Val = $Val -replace "`r", ""
    $Val = $Val -replace "`n", " "
    return $Val
}

function Cmd-Init {
    Show-Banner
    Write-Host "Wizard Konfigurasi Laporan Akademik (Windows PowerShell)" -ForegroundColor Cyan
    Write-Host "Isi data di bawah ini (tekan Enter untuk memakai nilai default):"
    Write-Host ""

    $in_title = Read-Host "Judul Laporan [LAPORAN PROYEK AKADEMIK]"
    if (-not $in_title) { $in_title = "LAPORAN PROYEK AKADEMIK" }

    $in_subtitle = Read-Host "Subjudul [DOKUMENTASI DAN ANALISIS IMPLEMENTASI]"
    if (-not $in_subtitle) { $in_subtitle = "DOKUMENTASI DAN ANALISIS IMPLEMENTASI" }

    $in_course = Read-Host "Mata Kuliah [Proyek Perangkat Lunak]"
    if (-not $in_course) { $in_course = "Proyek Perangkat Lunak" }

    $in_lecturer = Read-Host "Dosen Pengampu [Dr. Nama Dosen, M.Kom.]"
    if (-not $in_lecturer) { $in_lecturer = "Dr. Nama Dosen, M.Kom." }

    $in_author = Read-Host "Nama Penulis 1 [Nama Mahasiswa]"
    if (-not $in_author) { $in_author = "Nama Mahasiswa" }

    $in_nim = Read-Host "NIM Penulis 1 [12345678]"
    if (-not $in_nim) { $in_nim = "12345678" }

    $in_institution = Read-Host "Institusi/Universitas [UNIVERSITAS TEKNOLOGI]"
    if (-not $in_institution) { $in_institution = "UNIVERSITAS TEKNOLOGI" }

    $in_faculty = Read-Host "Fakultas [FAKULTAS ILMU KOMPUTER]"
    if (-not $in_faculty) { $in_faculty = "FAKULTAS ILMU KOMPUTER" }

    $in_year = Read-Host "Tahun Akademik [2026/2027]"
    if (-not $in_year) { $in_year = "2026/2027" }

    Write-Host ""
    Write-Host "Pilihan Preset Format Kampus:" -ForegroundColor Blue
    Write-Host "  standard / skripsi-4433 / ui-skripsi / itb-ta / ugm-skripsi / its-skripsi / unpad-skripsi"
    $in_preset = Read-Host "Preset Format [standard]"
    if (-not $in_preset) { $in_preset = "standard" }

    $curDate = (Get-Date -Format "MMMM yyyy")

    $escTitle = Escape-Yaml $in_title
    $escSubtitle = Escape-Yaml $in_subtitle
    $escCourse = Escape-Yaml $in_course
    $escLecturer = Escape-Yaml $in_lecturer
    $escAuthor = Escape-Yaml $in_author
    $escNim = Escape-Yaml $in_nim
    $escInstitution = Escape-Yaml $in_institution
    $escFaculty = Escape-Yaml $in_faculty
    $escYear = Escape-Yaml $in_year
    $escPreset = Escape-Yaml $in_preset

    $yamlContent = @"
title: "$escTitle"
subtitle: "$escSubtitle"
course: "$escCourse"
lecturer: "$escLecturer"
author:
  - name: "$escAuthor"
    nim: "$escNim"
institution: "$escInstitution"
faculty: "$escFaculty"
year: "$escYear"
date: "$curDate"
preset: "$escPreset"
"@

    Set-Content -Path "metadata.yml" -Value $yamlContent
    Write-Host ""
    Write-Host "metadata.yml berhasil diperbarui!" -ForegroundColor Green
    Write-Host "Jalankan '.\laporan.ps1 build' untuk mulai menghasilkan laporan." -ForegroundColor Cyan
}

function Resolve-ScriptPath {
    param ([string]$RelPath)
    if (Test-Path $RelPath) { return $RelPath }
    $fallback = Join-Path $PSScriptRoot $RelPath
    if (Test-Path $fallback) { return $fallback }
    return $RelPath
}

function Resolve-PresetsDir {
    if (Test-Path "presets") { return "presets" }
    $fallback = Join-Path $PSScriptRoot "presets"
    if (Test-Path $fallback) { return $fallback }
    return "presets"
}

function Cmd-Test {
    Show-Banner
    Write-Host "Menjalankan Test Suite..." -ForegroundColor Blue
    $gitBash = "C:\Program Files\Git\bin\bash.exe"
    $bashCmd = if (Test-Path $gitBash) { $gitBash } elseif ((Get-Command "bash" -ErrorAction SilentlyContinue) -and (Get-Command "bash").Source -notmatch "system32\\bash\.exe") { "bash" } else { "" }
    $testSh = Resolve-ScriptPath "test.sh"
    $valScript = Resolve-ScriptPath "scripts\validate-preset.py"
    $unitScript = Resolve-ScriptPath "scripts\test_scripts.py"
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        if ($bashCmd -and (Test-Path $testSh)) {
            & $bashCmd $testSh
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        } else {
            $pyCmd = Get-PythonCommand
            if ($pyCmd) {
                Write-Host "Menjalankan validasi skema preset..." -ForegroundColor Blue
                if (Test-Path $valScript) {
                    & $pyCmd $valScript --all
                    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
                }
                if (Test-Path $unitScript) {
                    Write-Host ""
                    Write-Host "Menjalankan unit test skrip Python..." -ForegroundColor Blue
                    & $pyCmd $unitScript
                    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
                }
            } else {
                Write-Host "Test suite membutuhkan bash atau python3." -ForegroundColor Yellow
            }
        }
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

function Cmd-Preset {
    param ($Sub, $P1, $P2)
    $pyCmd = Get-PythonCommand
    $presetsDir = Resolve-PresetsDir

    switch ($Sub) {
        "list" {
            Show-Banner
            Write-Host "Daftar Preset Format Kampus Tersedia:" -ForegroundColor Blue
            Write-Host ""
            Get-ChildItem -Path $presetsDir -Filter "*.yml" | ForEach-Object {
                $presetId = $_.BaseName
                $name = (Select-String -Path $_.FullName -Pattern "^\s*name:\s*`"?(.*?)`"?\s*$" | Select-Object -First 1).Matches.Groups[1].Value
                $desc = (Select-String -Path $_.FullName -Pattern "^\s*description:\s*`"?(.*?)`"?\s*$" | Select-Object -First 1).Matches.Groups[1].Value
                Write-Host "  * $presetId - $name" -ForegroundColor Green
                if ($desc) { Write-Host "    $desc" -ForegroundColor Gray }
                Write-Host ""
            }
        }
        "show" {
            if (-not $P1) { Write-Host "Error: Sebutkan ID preset. Contoh: .\laporan.ps1 preset show itb-ta" -ForegroundColor Red; return }
            $file = Join-Path $presetsDir "$P1.yml"
            if (Test-Path $file) {
                Show-Banner
                Write-Host "Konfigurasi Preset: $P1" -ForegroundColor Cyan
                Write-Host "--------------------------------------------------------"
                Get-Content $file
                Write-Host "--------------------------------------------------------"
            } else {
                Write-Host "Preset '$P1' tidak ditemukan." -ForegroundColor Red
            }
        }
        "apply" {
            if (-not $P1) { Write-Host "Error: Sebutkan ID preset. Contoh: .\laporan.ps1 preset apply itb-ta" -ForegroundColor Red; return }
            $file = Join-Path $presetsDir "$P1.yml"
            if (-not (Test-Path $file)) { Write-Host "Preset '$P1' tidak ditemukan." -ForegroundColor Red; return }
            if (-not (Test-Path "metadata.yml")) { Write-Host "metadata.yml tidak ditemukan." -ForegroundColor Red; return }

            $content = Get-Content "metadata.yml" -Raw
            if ($content -match "preset\s*:") {
                $content = $content -replace "preset\s*:.*", "preset: `"$P1`""
            } else {
                $content += "`npreset: `"$P1`""
            }
            Set-Content -Path "metadata.yml" -Value $content -NoNewline
            Write-Host "[OK] Preset '$P1' berhasil diterapkan ke metadata.yml!" -ForegroundColor Green
        }
        "validate" {
            if (-not $pyCmd) { Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red; return }
            $valScript = Resolve-ScriptPath "scripts\validate-preset.py"
            if ($P1) {
                $tgt = $P1
                $candidate = Join-Path $presetsDir "$tgt.yml"
                if (Test-Path $candidate) { $tgt = $candidate }
                & $pyCmd $valScript $tgt
            } else {
                & $pyCmd $valScript --all
            }
        }
        "diff" {
            if (-not $P1) { Write-Host "Error: Sebutkan setidaknya 1 preset untuk dibandingkan." -ForegroundColor Red; return }
            $f1 = Join-Path $presetsDir "$P1.yml"
            if (-not (Test-Path $f1)) { Write-Host "Preset '$P1' tidak ditemukan." -ForegroundColor Red; return }
            if ($P2) {
                $f2 = Join-Path $presetsDir "$P2.yml"
                if (-not (Test-Path $f2)) { Write-Host "Preset '$P2' tidak ditemukan." -ForegroundColor Red; return }
                Compare-Object (Get-Content $f1) (Get-Content $f2)
            } else {
                $curr = "standard"
                if (Test-Path "metadata.yml") {
                    $content = Get-Content "metadata.yml" -Raw
                    if ($content -match "(?:preset|margin_preset)\s*:\s*[`"']?([a-zA-Z0-9_-]+)[`"']?") {
                        $curr = $matches[1]
                    }
                }
                $f2 = Join-Path $presetsDir "$curr.yml"
                Compare-Object (Get-Content $f2) (Get-Content $f1)
            }
        }
        "scan" {
            if (-not $pyCmd) { Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red; return }
            if (-not $P1) { Write-Host "Error: Masukkan path file PDF pedoman kampus." -ForegroundColor Red; return }
            $scanScript = Resolve-ScriptPath "scripts\scan-preset.py"
            & $pyCmd $scanScript $P1 $P2
        }
        default {
            Write-Host "Gunakan: .\laporan.ps1 preset [list | show <id> | apply <id> | validate | diff <id> | scan <file>]" -ForegroundColor Yellow
        }
    }
}

function Cmd-Clean {
    Remove-Item -Force -ErrorAction SilentlyContinue Laporan.pdf, Laporan.docx, Laporan.html
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue tmp, dist
    Write-Host "[OK] Berkas output berhasil dibersihkan." -ForegroundColor Green
}

function Cmd-Stats {
    param([string[]]$ArgsList)
    $pyCmd = Get-PythonCommand
    if ($pyCmd) {
        & $pyCmd (Resolve-ScriptPath "scripts\report-stats.py") @ArgsList
    } else {
        Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red
    }
}

function Cmd-Audit {
    param([string[]]$ArgsList)
    $pyCmd = Get-PythonCommand
    if ($pyCmd) {
        & $pyCmd (Resolve-ScriptPath "scripts\audit-forensics.py") @ArgsList
    } else {
        Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red
    }
}

function Cmd-Citations {
    param([string[]]$ArgsList)
    $pyCmd = Get-PythonCommand
    if ($pyCmd) {
        if ($ArgsList -contains "verify") {
            $filtered = $ArgsList | Where-Object { $_ -ne "verify" }
            & $pyCmd (Resolve-ScriptPath "scripts\verify-citations.py") @filtered
        } else {
            Write-Host "Penggunaan: .\laporan.ps1 citations verify [--bib path\to\references.bib]" -ForegroundColor Yellow
        }
    } else {
        Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red
    }
}

function Cmd-Doctor {
    param([string[]]$ArgsList)
    $pyCmd = Get-PythonCommand
    if ($pyCmd) {
        & $pyCmd (Resolve-ScriptPath "scripts\report-doctor.py") @ArgsList
    } else {
        Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red
    }
}

function Cmd-Bundle {
    param([string[]]$ArgsList)
    $pyCmd = Get-PythonCommand
    if ($pyCmd) {
        & $pyCmd (Resolve-ScriptPath "scripts\bundle.py") @ArgsList
    } else {
        Write-Host "Error: Python 3 tidak ditemukan." -ForegroundColor Red
    }
}

function Cmd-View {
    if (Test-Path "Laporan.pdf") {
        Start-Process "Laporan.pdf"
    } else {
        Write-Host "Laporan.pdf belum dibuat. Jalankan '.\laporan.ps1 build' terlebih dahulu." -ForegroundColor Red
    }
}

function Cmd-Watch {
    Show-Banner
    Write-Host "Memantau perubahan berkas dan auto-rebuild... (Tekan Ctrl+C untuk berhenti)" -ForegroundColor Cyan
    $scriptPath = $MyInvocation.MyCommand.Definition
    if (-not $scriptPath) { $scriptPath = $PSCommandPath }
    if (-not $scriptPath) { $scriptPath = ".\laporan.ps1" }

    $watcher = New-Object System.IO.FileSystemWatcher
    $watcher.Path = (Get-Location).Path
    $watcher.IncludeSubdirectories = $true
    $watcher.EnableRaisingEvents = $true
    $watcher.Filter = "*.*"

    $action = {
        $path = $Event.SourceEventArgs.FullPath
        if ($path -notmatch '(\.pdf|\.docx|tmp|dist|\.git)' -and ($path -match '(\.md|\.typ|\.yml|\.bib)')) {
            Write-Host "[Perubahan Terdeteksi] $path -> Membangun ulang..." -ForegroundColor Yellow
            if (Get-Command Cmd-Build -ErrorAction SilentlyContinue) {
                Cmd-Build
            } elseif ($using:scriptPath -and (Test-Path $using:scriptPath)) {
                & powershell -ExecutionPolicy Bypass -File $using:scriptPath build
            } else {
                powershell -ExecutionPolicy Bypass -File ".\laporan.ps1" build
            }
        }
    }

    Register-ObjectEvent $watcher "Changed" -Action $action | Out-Null
    Register-ObjectEvent $watcher "Created" -Action $action | Out-Null

    try {
        while ($true) { Start-Sleep -Seconds 1 }
    } finally {
        Get-EventSubscriber | Unregister-Event
        $watcher.Dispose()
    }
}

$extraArgs = @()
if ($SubCommand) { $extraArgs += $SubCommand }
if ($Arg1) { $extraArgs += $Arg1 }
if ($Arg2) { $extraArgs += $Arg2 }
if ($RemainingArgs) { $extraArgs += $RemainingArgs }

switch ($Command.ToLower()) {
    "build"  { Cmd-Build $SubCommand }
    "pdf"    { Cmd-Build-PDF $SubCommand }
    "docx"   { Cmd-Build-DOCX $SubCommand }
    "init"   { Cmd-Init }
    "import" { & (Get-PythonCommand) (Join-Path $PSScriptRoot "scripts\ingest.py") @extraArgs }
    "ingest" { & (Get-PythonCommand) (Join-Path $PSScriptRoot "scripts\ingest.py") @extraArgs }
    "stats"  { Cmd-Stats $extraArgs }
    "audit"     { Cmd-Audit $extraArgs }
    "citations" { Cmd-Citations $extraArgs }
    "doctor"    { Cmd-Doctor $extraArgs }
    "bundle" { Cmd-Bundle $extraArgs }
    "setup"  { & powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "scripts\setup-deps.ps1") }
    "mcp"    {
        if (Get-Command "node" -ErrorAction SilentlyContinue) {
            $mcpPath = Join-Path $PSScriptRoot "bin\mcp-server.js"
            if (Test-Path $mcpPath) {
                node $mcpPath @extraArgs
            } elseif (Get-Command "npx" -ErrorAction SilentlyContinue) {
                npx -y laporan-generator mcp @extraArgs
            } else {
                Write-Host "bin\mcp-server.js tidak ditemukan dan npx tidak tersedia." -ForegroundColor Red
            }
        } else {
            Write-Host "Node.js diperlukan untuk menjalankan MCP Server." -ForegroundColor Yellow
        }
    }
    "sync-skills" { 
        if (Get-Command "node" -ErrorAction SilentlyContinue) {
            $genPath = Join-Path $PSScriptRoot "bin\laporan-generator.js"
            if (Test-Path $genPath) {
                node $genPath sync-hosts @extraArgs
            } elseif (Get-Command "npx" -ErrorAction SilentlyContinue) {
                npx -y laporan-generator sync-hosts @extraArgs
            } else {
                Write-Host "bin\laporan-generator.js tidak ditemukan dan npx tidak tersedia." -ForegroundColor Red
            }
        } else {
            Write-Host "Node.js diperlukan untuk sinkronisasi multi-host AI agent." -ForegroundColor Yellow
        }
    }
    "sync-hosts"  {
        if (Get-Command "node" -ErrorAction SilentlyContinue) {
            $genPath = Join-Path $PSScriptRoot "bin\laporan-generator.js"
            if (Test-Path $genPath) {
                node $genPath sync-hosts @extraArgs
            } elseif (Get-Command "npx" -ErrorAction SilentlyContinue) {
                npx -y laporan-generator sync-hosts @extraArgs
            } else {
                Write-Host "bin\laporan-generator.js tidak ditemukan dan npx tidak tersedia." -ForegroundColor Red
            }
        } else {
            Write-Host "Node.js diperlukan untuk sinkronisasi multi-host AI agent." -ForegroundColor Yellow
        }
    }
    "uninstall"   {
        if (Get-Command "node" -ErrorAction SilentlyContinue) {
            $genPath = Join-Path $PSScriptRoot "bin\laporan-generator.js"
            if (Test-Path $genPath) {
                node $genPath uninstall @extraArgs
            } elseif (Get-Command "npx" -ErrorAction SilentlyContinue) {
                npx -y laporan-generator uninstall @extraArgs
            } else {
                Write-Host "bin\laporan-generator.js tidak ditemukan dan npx tidak tersedia." -ForegroundColor Red
            }
        } else {
            Write-Host "Node.js diperlukan untuk membersihkan integrasi AI agent." -ForegroundColor Yellow
        }
    }
    "clean-skills" {
        if (Get-Command "node" -ErrorAction SilentlyContinue) {
            $genPath = Join-Path $PSScriptRoot "bin\laporan-generator.js"
            if (Test-Path $genPath) {
                node $genPath uninstall @extraArgs
            } elseif (Get-Command "npx" -ErrorAction SilentlyContinue) {
                npx -y laporan-generator uninstall @extraArgs
            } else {
                Write-Host "bin\laporan-generator.js tidak ditemukan dan npx tidak tersedia." -ForegroundColor Red
            }
        } else {
            Write-Host "Node.js diperlukan untuk membersihkan integrasi AI agent." -ForegroundColor Yellow
        }
    }
    "check"       { Cmd-Doctor $extraArgs }
    "clean"  { Cmd-Clean }
    "view"   { Cmd-View }
    "watch"  { Cmd-Watch }
    "test"   { Cmd-Test }
    "preset" { Cmd-Preset $SubCommand $Arg1 $Arg2 }
    "help"   { Show-Help }
    default  { Show-Help }
}
