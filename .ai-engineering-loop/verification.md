# Project Verification Commands

## Discovered Verification Commands
- **test_unit**: `python3 scripts/test_scripts.py && python3 scripts/validate-preset.py --all && node tests/test_engine.js`
- **test_integration**: `nix develop --command bash -lc './tests/test.sh && node tests/test_engine.js && node tests/test_mcp.js && ./examples/build_examples.sh'`
- **package_check**: `npm pack --dry-run --cache /tmp/npm-cache-nyerast`






## Verification Protocol
- Default order, cheapest first, stop at the first failure: build -> typecheck -> lint -> test_unit -> security scan (for example `npm audit --omit=dev`) -> e2e (optional).
- 100% deterministic checks must pass before Devil's Advocate review.
- Unit tests must cover boundary cases, null safety, and error paths.

## AC binding
- **ac_binding**: T1
- At this tier and above, every AC needs verify.command, verify.key or verify.layer, a rubric, or verify.waiveBinding: "<reason>". `goal draft` refuses an unbound AC (`GOAL_AC_UNBOUND`) and Judge refuses PASS (`AC_UNBOUND`). Set `off` to disable, `T0` to widen.

## Fail-once proof
- **fail_once**: T2
- At this tier and above, Judge PASS needs `ael verify mutate`: each AC command must fail with the change reverted, and planted bugs on the changed lines must be caught (`ael docs proof-ledger`). Set `off` to disable, `T1` to widen.

## Property checks
- **property_checks**: off
- Name the project's property-test command with the catalog key property in the command list above. At this tier and above, `goal draft` needs an AC bound to `"verify": { "key": "property" }` (or `propertyWaiver`); a failing run shows its counterexample (`ael docs property`). Set `T2` to require it.
