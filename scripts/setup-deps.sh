#!/usr/bin/env bash
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

echo -e "${CYAN}${BOLD}==========================================================${NC}"
echo -e "${CYAN}${BOLD}   NYERAST - DEPENDENCY SETUP (LINUX/MACOS)               ${NC}"
echo -e "${CYAN}${BOLD}==========================================================${NC}"
echo ""

has_cmd() { command -v "$1" >/dev/null 2>&1; }

echo -e "${YELLOW}[1/3] Checking system dependencies...${NC}"
missing=()

if has_cmd typst; then
    echo -e "  ${GREEN}[OK]${NC} Typst Engine: $(typst --version 2>/dev/null || echo 'installed')"
else
    echo -e "  ${RED}[MISSING]${NC} Typst Engine is not installed."
    missing+=("typst")
fi

if has_cmd pandoc; then
    echo -e "  ${GREEN}[OK]${NC} Pandoc Converter: $(pandoc --version 2>/dev/null | head -n1 || echo 'installed')"
else
    echo -e "  ${RED}[MISSING]${NC} Pandoc Converter is not installed."
    missing+=("pandoc")
fi

if has_cmd magick || has_cmd convert; then
    echo -e "  ${GREEN}[OK]${NC} ImageMagick installed."
else
    echo -e "  ${RED}[MISSING]${NC} ImageMagick is not installed."
    missing+=("imagemagick")
fi

if [ ${#missing[@]} -eq 0 ]; then
    echo ""
    echo -e "${GREEN}[OK] All required dependencies are installed and ready.${NC}"
    exit 0
fi

echo ""
echo -e "${YELLOW}[2/3] Installing missing dependencies: ${missing[*]}...${NC}"

if [[ "$OSTYPE" == "darwin"* ]]; then
    if has_cmd brew; then
        echo -e "${CYAN}--> Using Homebrew (macOS)...${NC}"
        brew install typst pandoc imagemagick
    else
        echo -e "${RED}[ERROR] Homebrew not found. Install Homebrew (https://brew.sh) first.${NC}"
        exit 1
    fi
elif has_cmd nix; then
    echo -e "${CYAN}--> Nix detected. Run:${NC}"
    echo -e "    ${BOLD}nix develop${NC}"
    echo -e "    All dependencies are isolated in flake.nix."
    exit 0
elif has_cmd apt-get; then
    echo -e "${CYAN}--> Using apt-get (Debian/Ubuntu)...${NC}"
    sudo apt-get update -qq
    sudo apt-get install -y imagemagick poppler-utils xz-utils unzip wget

    if ! has_cmd pandoc; then
        echo -e "--> Downloading official Pandoc deb..."
        PANDOC_URL="https://github.com/jgm/pandoc/releases/download/3.7.0.2/pandoc-3.7.0.2-1-amd64.deb"
        wget -q "$PANDOC_URL" -O /tmp/pandoc.deb
        sudo dpkg -i /tmp/pandoc.deb
        rm -f /tmp/pandoc.deb
    fi

    if ! has_cmd typst; then
        echo -e "--> Downloading Typst standalone binary..."
        ARCH=$(uname -m)
        if [ "$ARCH" = "aarch64" ] || [ "$ARCH" = "arm64" ]; then
            TYPST_DIR="typst-aarch64-unknown-linux-musl"
        else
            TYPST_DIR="typst-x86_64-unknown-linux-musl"
        fi
        TYPST_URL="https://github.com/typst/typst/releases/download/v0.15.1/${TYPST_DIR}.tar.xz"
        wget -q "$TYPST_URL" -O /tmp/typst.tar.xz
        tar -xJf /tmp/typst.tar.xz -C /tmp
        sudo mv "/tmp/${TYPST_DIR}/typst" /usr/local/bin/typst
        rm -rf /tmp/typst.tar.xz "/tmp/${TYPST_DIR}"
    fi
elif has_cmd pacman; then
    echo -e "${CYAN}--> Using pacman (Arch Linux)...${NC}"
    sudo pacman -S --noconfirm typst pandoc imagemagick
elif has_cmd dnf; then
    echo -e "${CYAN}--> Using dnf (Fedora)...${NC}"
    sudo dnf install -y typst pandoc ImageMagick
else
    echo -e "${YELLOW}[WARN] Unsupported native package manager.${NC}"
    echo -e "You can use the bundled Docker image:"
    echo -e "    ${BOLD}docker run --rm -v \"\$(pwd):/workspace\" muadzhdz/nyerast${NC}"
    exit 1
fi

echo ""
echo -e "${YELLOW}[3/3] Verifying installation...${NC}"
if has_cmd typst && has_cmd pandoc; then
    echo -e "${GREEN}==========================================================${NC}"
    echo -e "${GREEN}   SETUP COMPLETE! ALL DEPENDENCIES READY!                ${NC}"
    echo -e "${GREEN}==========================================================${NC}"
else
    echo -e "${RED}[WARN] Some dependencies were not detected on PATH.${NC}"
fi
