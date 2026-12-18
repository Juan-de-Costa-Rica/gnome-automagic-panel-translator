# Facts seen on the real thing

Each line: what was seen, where, when. A fact here beats a guess in code or docs.
Add a line whenever a real run shows something new.

## Bluefin (Juan's desktop)

- 2026-12-18: Bluefin 45.20261215 (Fedora Silverblue base), GNOME Shell 51.1.
  Image deployed 2026-12-15; that update broke the extension.
- 2026-12-18: the installed v6 showed `State: OUT OF DATE` in
  `gnome-extensions info` (shell-version listed 48 to 50 only).
- 2026-12-18: with "51" added but the old code, a headless GNOME 51 shell
  reported state 3 (ERROR): `Error: No property vertical on StBoxLayout`.
  With `orientation: Clutter.Orientation.VERTICAL` it reported state 1 (ACTIVE).
  Tool: `tools/smoke-headless.sh`.
- 2026-12-18: GNOME 51 `PopupMenu.open(params = {})` destructures its
  argument, so the old call `menu.open(true)` still works (animate defaults
  to true). Read from the strings in `/usr/lib64/gnome-shell/libshell-51.so`.
- 2026-12-18: bluefin has no `gresource` binary; `gjs`, `python3`,
  `glib-compile-schemas`, `gnome-extensions` and `unzip` are there.
- 2026-12-18: the backup of the pre-fix install is
  `~/.archive/2026-12-18/automagic-panel-translator@juan-de-costa-rica.prev-gnome50`.

## Chepe box

- 2026-12-18: the box has no `zip` binary. Package with Python's zipfile or
  run `gnome-extensions pack` on bluefin.

## GitHub and the site

- 2026-12-18: github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator is
  public; its main is `07fc8a9` (1.2.1). Releases v3.0 and v4.0 exist.
- 2026-12-18: https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/
  answers 200 (GitHub Pages from `docs/`).
- 2026-12-18: bluefin can push to GitHub as Juan-de-Costa-Rica (ssh key works).

## DeepL

- Header auth `Authorization: DeepL-Auth-Key KEY` is required (query-string
  auth stopped working in 2025-11; commit `d4954ae`).
- Free keys end in `:fx` and use api-free.deepl.com.
