# Publishing `nyerast` to npm

`.github/workflows/release.yml` automatically validates Windows, macOS, and Nix Linux, publishes `nyerast` to npm via **OIDC Trusted Publishing**, builds EN + ID sample release assets, and creates a GitHub Release whenever a `v*` tag is pushed.

---

## 1. One-Time npm Trusted Publisher Setup

1. Sign in to the npm account that owns the **`nyerast`** package.
2. Open the package page → **Settings** → **Trusted Publisher**.
3. Select **GitHub Actions** and configure:
   - **Organization or user**: `muadzhdz`
   - **Repository**: `laporan-generator` *(or updated repo slug if renamed)*
   - **Workflow filename**: `release.yml`
   - **Environment**: *(leave blank)*
4. Enable direct publishing (`npm publish`) for this trusted publisher.
5. Complete the initial publish within the npm trusted-publisher activation window.

Trusted Publishing authenticates via GitHub Actions OIDC (`id-token: write`), requires no static `NPM_TOKEN`, and automatically emits npm provenance attestations. See the [npm Trusted Publishers documentation](https://docs.npmjs.com/trusted-publishers/) for current policy details.

---

## 2. Pre-Release Checklist

```sh
# 1. Verify package contents and size
npm pack --dry-run

# 2. Verify full test suite & all 5 example builds
python3 scripts/test_scripts.py
python3 scripts/validate-preset.py --all
nix develop --command bash -lc './test.sh && node tests/test_engine.js && node tests/test_mcp.js && ./examples/build_examples.sh'

# 3. Check current published version (if already on npm)
npm view nyerast version
```

---

## 3. Cutting a Release

1. Update `package.json` and `.claude-plugin/plugin.json` to the target semantic version (e.g., `0.1.0`).
2. Move release notes under `## [0.1.0] - YYYY-MM-DD` in [CHANGELOG.md](../CHANGELOG.md).
3. Merge changes into `main` and confirm all CI checks in `.github/workflows/build.yml` are green.
4. Create and push the matching `v`-prefixed tag (the workflow aborts if `tag != package.json` version):
   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```
5. Monitor `windows-validation`, `macos-validation`, `nix-validation`, and `release` in GitHub Actions.
