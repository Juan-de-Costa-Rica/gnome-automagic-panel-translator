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

- `main` of this repo is Plus 1.4.1: core `8b5e5df` (the EGO edition 1.4.1)
  plus the Plus commits. Released on GitHub at 19:50 UTC as `plus-v1.4.1`
  (asset sha256 `813a35c5...`, byte-identical to a zip built from Plus
  `cca067a`). Core's `v1.4.1` is released too. Lint was green on both
  branches before tagging. All four 1.4.x release bodies come from their
  CHANGELOG sections; the Plus 1.4.0 notes were written by hand, and the
  Plus CHANGELOG now has its own 1.4.0 block.
- Plus 1.4.1 is deployed on bluefin (19:57 UTC): release zip `813a35c5`
  (62 of 62 headless on GNOME 51 first), settings kept, live at Juan's next
  login. Rollback: `~/.archive/2026-12-18/apt-rollback-plus-1.4.0.sh`. The EGO
  uuid is disabled there. Unproven on the real thing until Juan logs in and
  uses it.
- Own panel icon `icons/automagic-translate-symbolic.svg` (core glyph plus a
  small plus sign). A 400 drops the style note only when DeepL's message
  matches `/instruction/i`; the hint shows DeepL's words.
- Style note for all languages (`style-note-all`): the request sends
  `custom_instructions: [allNote, languageNote]`, empty ones left out; a
  refusal drops both. Real DeepL, seen 2026-12-18 with Juan's keyring (core
  `lib/translator.js`, the same file): two instructions answered 200, an
  all note with FI target 200, a 301-character note is trimmed (`dev/FACTS.md`).
- Proven in headless shells: Plus zip 62 of 62 on GNOME 51; smoke on 48 to 51
  (`tools/smoke-versions.sh`).
- Unproven on the real thing: Plus 1.4.1 and its icon in Juan's live
  session; a 400 that refuses a note for one language (never seen); a light
  panel.
- Plus lives in its own repo of this Project, not a branch: on the box
  `chepe/gnome-automagic-panel-translator-plus` (Project repo `plus`, land by
  push). On GitHub it is the branch `plus`. See `dev/BRANCHES.md`.
- Next: Juan uploads the standard zip to extensions.gnome.org and checks
  Plus after login; the editions may be renamed.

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
