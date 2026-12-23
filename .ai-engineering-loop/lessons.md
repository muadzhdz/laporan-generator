# Lessons

Confirmed by a human. One row per lesson. Not a chat transcript. Not a glossary.

Route elsewhere when it fits: term → glossary.md, code ban → conventions.md, load-bearing design → adrs/.

| Date | Lesson | Do not |
|---|---|---|
| 2026-12-23 | In `templates/default/template.typ`, pass Pandoc metadata through Typst content blocks `[$field$]` plus `content-to-str(...)` instead of `"$field$"` string literals so double quotes and Typst syntax chars never crash PDF compilation. | Never interpolate free-text Pandoc metadata directly inside Typst `"..."` quotes. |
| 2026-12-23 | Always run `syncInternalResources` and pass explicit `--follow-up` or `--no-follow-ups` plus full review-pack verification before AEL delivery to avoid `delivery:delivery-gate-refused` or skill mirror drift. | Never edit `.agents/skills/nyerast/` directly or call `deliver` without recording follow-ups. |
| 2026-12-23 | When updating `lib/init.js`, snapshot pre-existing `cover.md`/`chapters/` before writing localized templates and guard `--force` so author prose is only overwritten with `--overwrite-author-files`. | Never overwrite existing author files on `--force` alone or clobber partial workspaces. |
| 2026-12-23 | Preserve JSONC comments and string URLs (`https://...`) with a character-level scanner in `lib/sync-hosts.js`, and skip internal resource sync when `packageRoot` is read-only. | Never strip JSONC comments with naive regexes or assume `packageRoot` is writable. |
