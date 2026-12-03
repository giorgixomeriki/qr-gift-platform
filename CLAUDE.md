@AGENTS.md

# Development resource management (8 GB machine)

- Before heavy work (builds, E2E, `npm ci`, new worktrees), check free disk (`df -h /System/Volumes/Data`) and memory pressure (`memory_pressure`). Keep ≥ 20 GB free where possible.
- Don't create worktrees you don't need; reuse a suitable clean existing one (run `npm ci` in it if `node_modules` is missing).
- Never symlink `node_modules` between worktrees.
- Playwright: at most 1 worker. Never run several heavy builds or E2E suites at the same time.
- Reuse an existing local Supabase stack when it is safe and compatible; don't start extra ones.
- Don't leave dev servers, tunnels or browser processes running after a task; stop only the ones you started.
- After a task, clean its disposable caches and temp artifacts (`.next`, test output, scratch files).
- Remove a worktree only when all its work is committed, pushed, merged and recoverable. Use plain `git worktree remove` (no force). Archive its env files first.
- Never delete uncommitted work, local-only commits, env files, backups, credentials or database data.
- Prefer targeted verification over broad test suites, but never skip essential security, payment, database or deployment safety checks.
- Resource housekeeping never justifies changing production or application behaviour.

# Customer-facing copy and localization

- Georgian text → `georgian-copywriter`; brand tone → `qr-starr-brand-voice`; UI strings and product flows → `qr-starr-ux-copywriter`; marketing and partner communication → `qr-starr-marketing-copywriter` (all in `.claude/skills/`). Apply several together when a task spans them.
- Before adding or changing customer-facing text, check `docs/copywriting/TERMINOLOGY_KA_EN.md` and `docs/copywriting/BRAND_VOICE.md`; follow `docs/copywriting/COPY_GUIDELINES.md` and `COPY_QA_CHECKLIST.md`.
- Keep `ka` and `en` catalogs equivalent in meaning, keys and placeholders; never change keys, enum/status values or stored data for wording reasons. No hard-coded prices or product limits.
- Legal, financial, consent, privacy and security wording keeps its meaning; changes to it need separate owner approval. Copy work never changes application behaviour.
