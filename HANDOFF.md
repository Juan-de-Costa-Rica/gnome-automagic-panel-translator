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

- `main` is the EGO edition 1.4.0: reads and sends only on a click or a
  user-set shortcut, copies only on "Copy to clipboard", style notes per
  language, long results scroll. Proven in a headless GNOME 51.1 shell on
  bluefin (`tools/smoke-headless.sh`, 40 of 40 checks).
- Real DeepL: the 1.4.0 keyring and translator modules ran under gjs on
  bluefin with Juan's key; translations with style notes answered 200, `EN`
  included (`dev/FACTS.md`).
- Unproven: GNOME 48, 49 and 50 on a real shell; the 400 retry without the
  note against DeepL itself; typing in Preferences (the window opens and
  renders, nothing types into it); Juan's live session.
- Juan's live session still runs 1.3.1 (`e1d5fa6`) until someone installs
  1.4.0 there and he logs out and in.
- Branch `plus` (Forgejo) is Plus 1.4.0: `main` plus a stack of Plus-only
  commits (`dev/BRANCHES.md`). Proven in a headless GNOME 51.1 shell alone
  (41/41) and with the EGO edition enabled too (47/47). Not installed on
  bluefin; Juan deploys it, then runs `tools/migrate-settings-to-plus.sh`
  from `plus` to carry his settings over.
- Next: Juan's Plus deploy, site, GitHub release, EGO upload.

## How to build and test

- `tools/package.sh [OUT_DIR]` builds `<uuid>.v<version-name>.zip`
  (default `dist/`). On the box, use the chat's scratch folder.
- Copy the zip, `tools/smoke-headless.sh` and `tools/smoke-helper/` to a
  `/tmp/apt-*` dir on bluefin, then run `tools/smoke-headless.sh ZIP`. It
  runs a throwaway headless shell with a private bus, keyring and fake
  DeepL; it never touches Juan's session, settings or keyring. Add
  `--load-only` to check loading alone, `--with OTHER.zip` to enable a
  second extension next to it. The uuid comes from the zip; a Plus zip uses
  `tools/smoke-helper-plus/` (on `plus` only).
- ESLint (`eslint.config.mjs`, GNOME rules) needs node_modules, which the
  box does not have.
