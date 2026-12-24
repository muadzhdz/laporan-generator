[CmdletBinding()]
param (
    [switch]$Force,
    [switch]$CheckOnly
)

$ErrorActionPreference = "Stop"

$localBin = Join-Path $env:LOCALAPPDATA "nyerast\bin"
if ((Test-Path $localBin) -and ($env:Path -notlike "*$localBin*")) {
    $env:Path = "$localBin;$env:Path"
}
if ($env:GITHUB_PATH) {
    Add-Content -Path $env:GITHUB_PATH -Value $localBin
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   NYERAST - WINDOWS DEPENDENCY SETUP                     " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$packages = @(
    @{ Id = "Typst.Typst"; Name = "Typst Typesetting Engine"; Cmd = "typst" },
    @{ Id = "JohnMacFarlane.Pandoc"; Name = "Pandoc Document Converter"; Cmd = "pandoc" },
    @{ Id = "ImageMagick.ImageMagick"; Name = "ImageMagick"; Cmd = "magick" }
)

Write-Host "[1/3] Checking installed dependencies..." -ForegroundColor Yellow
$missing = @()
foreach ($pkg in $packages) {
    $found = Get-Command $pkg.Cmd -ErrorAction SilentlyContinue
    if (-not $found -and $pkg.Cmd -eq "magick" -and -not ($env:OS -match "Windows")) {
        $found = Get-Command "convert" -ErrorAction SilentlyContinue
    }

    if ($found) {
        Write-Host "  [OK] $($pkg.Name) ($($pkg.Cmd)) is installed." -ForegroundColor Green
    } else {
        Write-Host "  [MISSING] $($pkg.Name) is not installed." -ForegroundColor Red
        $missing += $pkg
    }
}

if ($missing.Count -eq 0 -and -not $Force) {
    Write-Host ""
    Write-Host "[OK] All required dependencies are installed and ready." -ForegroundColor Green
    exit 0
}

if ($CheckOnly) {
    Write-Host ""
    Write-Host "$($missing.Count) required dependencies are missing." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[2/3] Installing required dependencies..." -ForegroundColor Yellow

$hasWinget = Get-Command "winget" -ErrorAction SilentlyContinue

if ($hasWinget) {
    Write-Host "Using Windows Package Manager (Winget)..." -ForegroundColor Cyan
    foreach ($pkg in $missing) {
        Write-Host "--> Installing $($pkg.Name) [$($pkg.Id)]..." -ForegroundColor White
        try {
            $process = Start-Process -FilePath "winget" -ArgumentList "install --id $($pkg.Id) --silent --accept-package-agreements --accept-source-agreements" -Wait -PassThru -NoNewWindow
            if ($process.ExitCode -eq 0) {
                Write-Host "    [OK] $($pkg.Name) installed successfully." -ForegroundColor Green
            } else {
                Write-Host "    [INFO] Winget exit code: $($process.ExitCode)." -ForegroundColor Yellow
            }
        } catch {
            Write-Host "    [FAIL] Failed to install $($pkg.Name): $_" -ForegroundColor Red
        }
    }
}

$machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$env:Path = "$localBin;$machinePath;$userPath"

$typstAvailable = (Get-Command "typst" -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $localBin "typst.exe"))
$pandocAvailable = (Get-Command "pandoc" -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $localBin "pandoc.exe"))

if (-not $typstAvailable -or -not $pandocAvailable) {
    Write-Host ""
    Write-Host "Starting portable binary installation to $localBin..." -ForegroundColor Cyan
    if (-not (Test-Path $localBin)) {
        New-Item -ItemType Directory -Path $localBin -Force | Out-Null
    }

    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

    if (-not $typstAvailable) {
        Write-Host "--> Downloading Typst standalone release..." -ForegroundColor White
        $typstZip = Join-Path $env:TEMP "typst-x86_64-pc-windows-msvc.zip"
        $typstUrl = "https://github.com/typst/typst/releases/download/v0.15.1/typst-x86_64-pc-windows-msvc.zip"
        try {
            Invoke-WebRequest -Uri $typstUrl -OutFile $typstZip -UseBasicParsing
            Expand-Archive -Path $typstZip -DestinationPath (Join-Path $env:TEMP "typst-extracted") -Force
            $typstExe = Get-ChildItem -Path (Join-Path $env:TEMP "typst-extracted") -Filter "typst.exe" -Recurse | Select-Object -First 1
            if ($typstExe) {
                Copy-Item -Path $typstExe.FullName -Destination (Join-Path $localBin "typst.exe") -Force
                Write-Host "    [OK] Typst saved to $localBin" -ForegroundColor Green
            }
        } catch {
            Write-Host "    [FAIL] Failed to download Typst: $_" -ForegroundColor Red
        } finally {
            Remove-Item -Path $typstZip -Force -ErrorAction SilentlyContinue
            Remove-Item -Path (Join-Path $env:TEMP "typst-extracted") -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    if (-not $pandocAvailable) {
        Write-Host "--> Downloading Pandoc standalone release..." -ForegroundColor White
        $pandocZip = Join-Path $env:TEMP "pandoc-windows-x86_64.zip"
        $pandocUrl = "https://github.com/jgm/pandoc/releases/download/3.7.0.2/pandoc-3.7.0.2-windows-x86_64.zip"
        try {
            Invoke-WebRequest -Uri $pandocUrl -OutFile $pandocZip -UseBasicParsing
            Expand-Archive -Path $pandocZip -DestinationPath (Join-Path $env:TEMP "pandoc-extracted") -Force
            $pandocExe = Get-ChildItem -Path (Join-Path $env:TEMP "pandoc-extracted") -Filter "pandoc.exe" -Recurse | Select-Object -First 1
            if ($pandocExe) {
                Copy-Item -Path $pandocExe.FullName -Destination (Join-Path $localBin "pandoc.exe") -Force
                Write-Host "    [OK] Pandoc saved to $localBin" -ForegroundColor Green
            }
        } catch {
            Write-Host "    [FAIL] Failed to download Pandoc: $_" -ForegroundColor Red
        } finally {
            Remove-Item -Path $pandocZip -Force -ErrorAction SilentlyContinue
            Remove-Item -Path (Join-Path $env:TEMP "pandoc-extracted") -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($userPath -notlike "*$localBin*") {
        [Environment]::SetEnvironmentVariable("Path", "$userPath;$localBin", "User")
        Write-Host "    [OK] Added to User PATH: $localBin" -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "[3/3] Refreshing session Environment PATH..." -ForegroundColor Yellow
$machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$fallbackDirs = @(
    $localBin,
    (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links"),
    (Join-Path $env:LOCALAPPDATA "Pandoc"),
    (Join-Path $env:ProgramFiles "Pandoc")
) | Where-Object { $_ -and (Test-Path $_) }
$env:Path = (($fallbackDirs -join ";") + ";$machinePath;$userPath;$env:Path")

$typstCmd = Get-Command "typst" -ErrorAction SilentlyContinue
$pandocCmd = Get-Command "pandoc" -ErrorAction SilentlyContinue
$magickCmd = Get-Command "magick" -ErrorAction SilentlyContinue

$finalTypst = ($null -ne $typstCmd) -or (Test-Path (Join-Path $localBin "typst.exe"))
$finalPandoc = ($null -ne $pandocCmd) -or (Test-Path (Join-Path $localBin "pandoc.exe"))

if ($env:GITHUB_PATH) {
    $dirsToExport = @()
    foreach ($candidateDir in @($localBin)) {
        if ($candidateDir -and (Test-Path $candidateDir) -and ($dirsToExport -notcontains $candidateDir)) {
            $dirsToExport += $candidateDir
        }
    }
    foreach ($resolvedCmd in @($typstCmd, $pandocCmd, $magickCmd)) {
        if ($resolvedCmd -and $resolvedCmd.Source) {
            $cmdDir = Split-Path -Parent $resolvedCmd.Source
            if ($cmdDir -and (Test-Path $cmdDir) -and ($dirsToExport -notcontains $cmdDir)) {
                $dirsToExport += $cmdDir
            }
        }
    }
    foreach ($dirPath in $dirsToExport) {
        Add-Content -Path $env:GITHUB_PATH -Value $dirPath
    }
}

if (-not $finalTypst -or -not $finalPandoc) {
    Write-Host ""
    Write-Host "[ERROR] Setup incomplete. Missing required dependencies:" -ForegroundColor Red
    if (-not $finalTypst) { Write-Host "  - typst" -ForegroundColor Red }
    if (-not $finalPandoc) { Write-Host "  - pandoc" -ForegroundColor Red }
    exit 1
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "   SETUP COMPLETE! READY TO BUILD DOCUMENTS               " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
