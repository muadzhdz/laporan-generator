# Publishing `nyerast` to npm

`.github/workflows/release.yml` automatically validates Windows, macOS, and Nix Linux, publishes `nyerast` to npm via **OIDC Trusted Publishing**, builds EN + ID sample release assets, and creates a GitHub Release whenever a `v*` tag is pushed.

---

## 1. One-Time Brand-New Package Bootstrap & npm Trusted Publisher Setup

npm only allows configuring a Trusted Publisher on an **existing** package page. If `nyerast` has never been published to npm yet, run a one-time bootstrap first:

1. Temporarily set `"version"` in `package.json` to a bootstrap prerelease (for example `"0.1.0-alpha.0"`), then claim the package namespace from your local terminal:
   ```sh
   npm login
   npm publish --access public --tag next
   ```
   *(Restore `"version": "0.1.0"` in `package.json` immediately after and do **not** commit the temporary bootstrap version.)*
2. Sign in to [npmjs.com](https://www.npmjs.com/) with the account that owns **`nyerast`**.
3. Open `https://www.npmjs.com/package/nyerast/access` → **Settings** → **Trusted Publisher** → **Add GitHub Actions** and configure (exact case-sensitive match):
   - **Organization or user**: `muadzhdz`
   - **Repository**: `nyerast`
   - **Workflow filename**: `release.yml`
   - **Environment**: *(leave blank)*
4. Save the Trusted Publisher configuration. Once saved, pushing `git tag v0.1.0` publishes the official `0.1.0` release automatically via GitHub Actions with OIDC provenance attestations.

Trusted Publishing authenticates via GitHub Actions OIDC (`id-token: write`), requires no static `NPM_TOKEN`, and automatically emits npm provenance attestations. See the [npm Trusted Publishers documentation](https://docs.npmjs.com/trusted-publishers/) for current policy details.

---

## 2. Pre-Release Checklist

```sh
# 1. Verify package contents and size
npm pack --dry-run

# 2. Verify full test suite & all 5 example builds
python3 scripts/test_scripts.py
python3 scripts/validate-preset.py --all
nix develop --command bash -lc './tests/test.sh && node tests/test_engine.js && node tests/test_mcp.js && ./examples/build_examples.sh'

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
