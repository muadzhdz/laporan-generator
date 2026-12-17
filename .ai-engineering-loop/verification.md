# Project Verification Commands

## Discovered Verification Commands
- **primary_suite**: `./test.sh`
- **python_unit**: `python3 scripts/test_scripts.py`
- **mcp_integration**: `node tests/test_mcp.js`
- **examples**: `./examples/build_examples.sh`
- **nix_suite**: `nix develop --command bash -lc './test.sh'`
- **pdf_build**: `./build.sh templates/default`
- **docx_build**: `./build-docx.sh templates/default`
- **windows_cli**: `pwsh -File ./laporan.ps1 preset validate`

## Verification Protocol
- For code changes, run the targeted check first, then the relevant full suite and build command.
- Before a release, require Linux, Nix, Windows, and macOS CI jobs; run Python and MCP suites plus examples on supported runners.
- Do not run autofix commands unless explicitly defined and requested; this project has no TypeScript check or `npm run build` script.
- Check platform parity with native PowerShell on Windows and Bash on Linux/macOS.
- 100% deterministic checks must pass before Devil's Advocate review.

## AC binding
- **ac_binding**: T1
- At this tier and above, every AC needs verify.command, verify.key or verify.layer, a rubric, or verify.waiveBinding: "<reason>". `goal draft` refuses an unbound AC (`GOAL_AC_UNBOUND`) and Judge refuses PASS (`AC_UNBOUND`). Set `off` to disable, `T0` to widen.

## Fail-once proof
- **fail_once**: T2
- At this tier and above, Judge PASS needs `ael verify mutate`: each AC command must fail with the change reverted, and planted bugs on the changed lines must be caught (`ael docs proof-ledger`). Set `off` to disable, `T1` to widen.

## Property checks
- **property_checks**: off
- Name the project's property-test command with the catalog key property in the command list above. At this tier and above, `goal draft` needs an AC bound to `"verify": { "key": "property" }` (or `propertyWaiver`); a failing run shows its counterexample (`ael docs property`). Set `T2` to require it.
