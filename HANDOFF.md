# Handoff: gnome-automagic-panel-translator

Current state only; rewrite it, do not append. History lives in git.

## Where things are

- Box Project `gnome-automagic-panel-translator` (Workspace Work), repo
  `chepe/gnome-automagic-panel-translator` on langosta Forgejo. Land to `main`.
- Juan's old copies on bluefin: `~/Code/gnome-automagic-panel-translator`
  (has a `github` remote) and `~/Forgejo/juan/gnome-automagic-panel-translator`
  (Forgejo `juan/`). Do not edit them; this repo supersedes them.
- Public: github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator, at
  `07fc8a9`. Pushing there leaves the box: Juan approves first.
- Read first: `dev/DESIGN.md` (editions, decisions), `dev/EGO-REVIEWS.md`
  (every reviewer comment), `dev/EGO-CHECKLIST.md` (how 1.4.0 meets each
  rule), `dev/FACTS.md` (facts from real runs).

## State (2026-12-18)

- `main` of this repo is Plus 1.4.1: core `718041a` (the EGO edition 1.4.1)
  plus the Plus commits. It has its own panel icon,
  `icons/automagic-translate-symbolic.svg`, the core glyph with a small plus
  sign. A 400 drops the style note only when DeepL's message matches
  `/instruction/i`; the hint shows DeepL's words.
- 1.4.1 also has a style note for all languages (`style-note-all`, first row
  of the Style notes group); the request sends `custom_instructions:
  [allNote, languageNote]`, empty ones left out, and a refusal drops both.
  Never sent to the real DeepL with two instructions (`dev/FACTS.md`).
- Proven in headless shells, 2026-12-18 (`tools/smoke-headless.sh`, 55 of 55
  checks; 61 of 61 with `--with` the EGO 1.4.1 zip, both ACTIVE): GNOME 51.1
  on the bluefin host, 48.7, 49.10 and 50.6 in podman
  (`tools/smoke-versions.sh`, Plus zip alone). The checks include typing into
  Preferences with a virtual keyboard (paste a key and Enter, capture a
  shortcut, type a style note, Check usage against the fake DeepL) and both
  400 cases with DeepL's real bodies (`dev/FACTS.md`).
- Real DeepL: the 1.4.0 keyring and translator modules ran under gjs on
  bluefin with Juan's key; translations with style notes answered 200, `EN`
  included. 13 target languages took a note without a 400.
- Unproven on the real thing: a 400 that refuses a note for a language
  (never seen); the 1.4.1 icon and flow in Juan's live session; a light
  panel (the stock panel is dark).
- Plus 1.4.0 (not 1.4.1; 1.4.1 is not deployed; no all-languages note) is deployed on bluefin (2026-12-18 18:10 UTC): zip sha256
  `26112c07`, installed in `~/.local/share/gnome-shell/extensions`, settings
  migrated with `tools/migrate-settings-to-plus.sh` (Super+W, ES,
  prefer_less, auto-copy to secondary). Plus is enabled; the EGO uuid is
  disabled (its install is the 1.3.1 GNOME 51 build). Live at Juan's next
  login: unproven on the real thing until he logs in and uses it. Rollback:
  `~/.archive/2026-12-18/apt-rollback.sh` on bluefin.
- Plus lives in its own repo of this Project, not a branch: on the box
  `chepe/gnome-automagic-panel-translator-plus` (Project repo `plus`, land by
  push). Its `main` is Plus: 10 Plus commits on core `79fb267`. On GitHub it
  will be the branch `plus`. The box refused a session push to
  `refs/heads/plus`, and `chepe-agent land` lands only `main`. See
  `dev/BRANCHES.md`.
- Next: Juan logs in and checks Plus; site, GitHub release, EGO upload.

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
