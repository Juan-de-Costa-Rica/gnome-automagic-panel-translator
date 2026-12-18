# Handoff: gnome-automagic-panel-translator

Current state only; rewrite it, do not append. History lives in git.

## Where things are

- Box Project `gnome-automagic-panel-translator` (Workspace Work), repo
  `chepe/gnome-automagic-panel-translator` on langosta Forgejo. Land to `main`.
- Juan's old copies on bluefin: `~/Code/gnome-automagic-panel-translator`
  (has a `github` remote) and `~/Forgejo/juan/gnome-automagic-panel-translator`
  (Forgejo `juan/`). Do not edit them; this repo supersedes them.
- Public: github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator, with
  releases `v1.4.1` (core `8b5e5df`) and `plus-v1.4.1` (Plus `cca067a`).
  Pushing there leaves the box: Juan approves first.
- Read first: `dev/DESIGN.md` (editions, decisions), `dev/EGO-REVIEWS.md`
  (every reviewer comment), `dev/EGO-CHECKLIST.md` (how 1.4.0 meets each
  rule), `dev/FACTS.md` (facts from real runs).

## State (2026-12-18, evening)

- Released on GitHub, 19:50 UTC: `v1.4.1` (standard, Latest, asset sha256
  `031dadd3...`) and `plus-v1.4.1` (Plus, `813a35c5...`). Both assets are
  byte-identical to zips built from core `8b5e5df` and Plus `cca067a`. Lint
  was green on both branches before tagging. All four 1.4.x release bodies
  were replaced with their CHANGELOG sections; Plus 1.4.0 notes were
  written by hand, because the Plus CHANGELOG held none (now fixed there).
- Downloads at 19:55 UTC: 3 per 1.4.0 asset (our own checks), 0 per 1.4.1.
- `main` is the EGO edition 1.4.1: reads and sends only on a click or a
  user-set shortcut, copies only on "Copy to clipboard", style notes per
  language plus one for all languages (`style-note-all`; request sends
  `custom_instructions: [allNote, languageNote]`, empty ones left out; a
  refusal drops both), long results scroll, own panel icon
  `icons/automagic-translate-symbolic.svg`.
- Proven: headless smoke 60 of 60 on GNOME 48 to 51 (`tools/smoke-headless.sh`,
  `tools/smoke-versions.sh`); Plus 1.4.1 zip 62 of 62 on GNOME 51. Real
  DeepL run of 1.4.1 `lib/translator.js` under gjs on bluefin with Juan's
  keyring: two instructions answered 200, nothing skipped; all-note with FI
  target 200; a 301-character all note is trimmed before sending (no 400).
  See `dev/FACTS.md`.
- Deployed on bluefin: Plus 1.4.1 (zip `813a35c5`), installed 19:57 UTC,
  settings kept, live at Juan's next login. Rollback:
  `~/.archive/2026-12-18/apt-rollback-plus-1.4.0.sh`. The EGO uuid is
  disabled there (its install is the 1.3.1 GNOME 51 build).
- Unproven on the real thing: Plus 1.4.1 and its icon in Juan's live session;
  a 400 that refuses a note for one language (never seen); a light panel.
- extensions.gnome.org: Juan's packet is
  `~/Downloads/Chepe/Automagic-Panel-Translator/` on bluefin (1.4.1 zip and
  `SUBMIT-EGO.md`; 1.4.0 in `old-1.4.0/`). Upload is Juan's step.
- Plus lives in its own repo of this Project (`plus`, land by push), not a
  branch; on GitHub it is the branch `plus`. See `dev/BRANCHES.md`.
- Next: Juan uploads to EGO; Juan logs in and checks Plus; the editions may
  be renamed.

## How to build and test

- `tools/smoke-versions.sh ZIP [48 49 50]` runs the same smoke test in
  podman images (debian:trixie, fedora:43, fedora:44) on bluefin; `--clean`
  removes the images it built, not the pulled
  base images. Needs network to pull, about 1.2 GB per image.
- `tools/package.sh [OUT_DIR]` builds `<uuid>.v<version-name>.zip`
  (default `dist/`). On the box, use the chat's scratch folder.
- Copy the zip, `tools/smoke-headless.sh` and `tools/smoke-helper/` to a
  `/tmp/apt-*` dir on bluefin, then run `tools/smoke-headless.sh ZIP`. It
  runs a throwaway headless shell with a private bus, keyring and fake
  DeepL; it never touches Juan's session, settings or keyring. Add
  `--load-only` to check loading alone, `--with OTHER.zip` to enable a
  second extension next to it. The uuid comes from the zip; a Plus zip uses
  `tools/smoke-helper-plus/` (in the Plus repo only).
- ESLint (`eslint.config.mjs`, GNOME rules) needs node_modules, which the
  box does not have.
