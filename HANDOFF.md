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
  (every reviewer comment), `dev/FACTS.md` (facts from real runs).

## State (2026-12-18)

- `e1d5fa6` fixes GNOME 51. Installed on bluefin; proven ACTIVE in a headless
  GNOME 51 shell. Unproven in Juan's live session until he logs out and in.
- Next: EGO edition on `main` (1.4.0), then Plus on `plus`, site, GitHub
  release. See `dev/DESIGN.md`.

## How to test

- `tools/smoke-headless.sh ZIP` on bluefin (copy both there first) loads the
  zip in a throwaway headless GNOME Shell and exits 0 when it is ACTIVE.
  It never touches Juan's session or settings.
- Juan's live session picks up a new install only after he logs out and in.
