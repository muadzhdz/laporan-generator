# Project Architecture

## System Overview
Discovered architecture for laporan-generator (library).

## Discovered Top-Level Directories
- `bin/`
- `completions/`
- `docs/`
- `examples/`
- `lib/`
- `presets/`
- `scripts/`
- `templates/`
- `tests/`

## Boundary Invariants
- Preserve existing component boundaries and modular encapsulation.
- Zero circular dependencies across packages or modules.
- Changes must be surgical and adhere to existing architecture patterns.

## Evidence & Confidence
- Observed from: Directory scan, package manifests
- Confidence: LOW (no framework evidence; confirm the profile and boundaries in config.md)
