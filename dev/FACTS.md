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

- 2026-12-18: bluefin has libadwaita 1.10.0 and gtk4 4.24.2 (`rpm -q`).
- 2026-12-18: bluefin's secret service is oo7-daemon 0.7.3
  (`/usr/libexec/oo7-daemon`, systemd user unit), not gnome-keyring; there is
  no `gnome-keyring-daemon` binary. `oo7-daemon --login` reads a password on
  stdin and unlocks the login keyring. Started with `HOME` and
  `XDG_DATA_HOME` in a temp dir on a private bus, the extension's keyring
  store, lookup and clear all worked.
- 2026-12-18: on a private `dbus-run-session` bus with no secret service,
  libsecret fails with `The name org.freedesktop.secrets was not provided by
  any .service files`.
- 2026-12-18: a fresh headless shell on bluefin starts in the overview and
  shows "Welcome to Bluefin (Version: 45.20261215)", which keeps panel menus
  from showing. `gsettings set org.gnome.shell
  welcome-dialog-last-shown-version 999` plus `Main.overview.hide()` clears
  both.
- 2026-12-18: `Main.extensionManager.disableExtension(uuid)` also disables,
  then re-enables, every extension enabled after it: the test helper's
  `enable()` ran twice.
- 2026-12-18: GNOME 51, long-text cut-off root cause. With `min-height: 60px`
  on the result St.Label, the label reported min/natural height 80/970 for a
  50-line text, and the scroll adjustment showed upper=300 page=300: no
  scrolling. `st_theme_node_adjust_preferred_height` replaces the minimum by
  the CSS min-height, and `St.Viewport` sizes content by
  `MAX(min_height, available)`. With min-height moved to the scroll view,
  the content scrolls (screenshot in the smoke run).
- 2026-12-18: inside the private bus, `dbus-update-activation-environment
  WAYLAND_DISPLAY=apt-smoke` then `gnome-extensions prefs UUID` opens the
  Preferences window inside the headless shell, never on Juan's screen.
- 2026-12-18: `Adw.PasswordEntryRow` with `show_apply_button` shows the
  apply button after a programmatic text set; turning `show_apply_button` off
  and on around the set hides it (screenshot).
- 2026-12-18: `Main.wm.addKeybinding` with a settings key rebinds when the
  key changes while the extension runs (Super+U pressed through a Clutter
  virtual keyboard, after changing the setting at runtime, translated).
- 2026-12-18: GNOME 51 removed `Clutter.get_default_backend()`;
  `global.stage.context.get_backend()` works (port guide and smoke helper).
- 2026-12-18: `St.Clipboard.get_default()` returns the same JS wrapper each
  call, so a test can wrap its `get_text` and `set_text` to count reads and
  writes.

- 2026-12-18: bluefin binds `<Shift><Super>t` (a tiling extension's
  `con-tabbed-layout-toggle`) and nothing on plain `<Super>t` (`dconf dump /`).
- 2026-12-18: Plus and the EGO edition enabled together in a headless
  GNOME 51.1 shell: both ACTIVE, two panel icons, each shortcut opens only
  its own popup, the EGO popup still reads nothing on open, both read the
  one keyring key, and Super+T still works after the EGO edition is
  disabled (`tools/smoke-headless.sh PLUS.zip --with EGO.zip`, 47/47).
- 2026-12-18: re-enabling an extension moves it to the end of the enable
  order: after Plus was disabled and enabled again, disabling the EGO
  edition also disabled and re-created Plus's indicator.
- 2026-12-18: inside `dbus-run-session` with temp `HOME`,
  `XDG_CONFIG_HOME` and `XDG_STATE_HOME`, `dconf load` writes only the temp
  database; the real `~/.config/dconf/user` mtime did not change. gvfsd,
  started on that bus, tried to mount in `/run/user/1000/gvfs` and got
  "Permission denied" (harmless; set `XDG_RUNTIME_DIR` too next time).

## Older GNOME versions (podman on bluefin)

Run with `tools/smoke-versions.sh`, rootless podman on bluefin, one run per
version on the final script (floating tags, so the minor versions will drift). Each
image is a base image plus the distro packages for the headless shell; the
extension zip is the 1.4.0 build from `79fb267`.

- 2026-12-18: GNOME Shell 48.7, image `debian:trixie`: 40/40 checks, state
  ACTIVE, no JS error.
- 2026-12-18: GNOME Shell 49.10, image `fedora:43`: 40/40 checks, state
  ACTIVE, no JS error. The log shows `Requiring Soup but it has 2 versions
  available` (Fedora ships the Soup 2.4 and 3.0 typelibs); a warning only
  (the extension and the helper import `gi://Soup` with no version; the
  extension state stayed ACTIVE).
- 2026-12-18: GNOME Shell 50.6, image `fedora:44` (not ubuntu:26.04, not
  tried): 40/40 checks, state ACTIVE, no JS error.
- 2026-12-18: in a container the headless shell needs three things the
  smoke script does not give it. Without `/run/systemd/seats` removed it
  picks its systemd login manager and dies connecting to the system bus
  (`loginManager.js` in 48). It also dies in `endSessionDialog.js` without a
  system `dbus-daemon`. Fedora's `gnome-keyring-daemon` aborts with `error
  dropping process capabilities - -5` unless the container has
  `--cap-add=IPC_LOCK`. The Debian image needed none of the cap.
- 2026-12-18: the Debian `gnome-shell` package needs `gir1.2-secret-1`
  added by hand; without it the extension fails with `Typelib file for
  namespace 'Secret' not found` (state ERROR).
- 2026-12-18: on GNOME 48.7 the first run failed one check: a shortcut
  pressed in the same instant the extension re-enabled was missed
  (`open=false`); a later one passed. The helper now waits 500 ms before
  that key press. The wait was added after this failure, and 49 and 50 ran only with it, so the cause (mutter grabs the new binding late) is a guess.
- 2026-12-18: images cost 1.1 GB (48), 1.25 GB (49) and 1.24 GB (50), 4.56
  GB with the base images; each version runs about 1 to 2 minutes after the
  build.

## Chepe box

- 2026-12-18: the box has no `zip` binary. Package with Python's zipfile or
  run `gnome-extensions pack` on bluefin.

## Plus repo and deploy

- 2026-12-18: the box refused a session push to `refs/heads/plus`
  ("refs/heads/plus is not this session's ref"); `chepe-agent land` lands
  only a repo's `main`. Plus is therefore its own repo,
  `chepe/gnome-automagic-panel-translator-plus` (Project repo `plus`, land
  by push); its `main` is `a3043fb`, 10 Plus commits on core `79fb267`.
- 2026-12-18 18:10 UTC, bluefin: Plus 1.4.0 zip sha256 `26112c07` (41/41
  headless on GNOME 51 first) installed in
  `~/.local/share/gnome-shell/extensions`; settings migrated with
  `tools/migrate-settings-to-plus.sh`; Plus enabled, EGO uuid disabled (its
  install is the 1.3.1 GNOME 51 build). Live at Juan's next login. Rollback
  `~/.archive/2026-12-18/apt-rollback.sh`. The live shell still showed the
  EGO uuid as OUT OF DATE: Juan had not logged in since the morning fix.
- 2026-12-18: Plus and EGO share keyring schema
  `org.gnome.shell.extensions.automagic-panel-translator`, attribute
  `api-key=translator`; Juan's key was found through it by the real gjs run
  at 14:40 UTC.
- 2026-12-18: `accessories-character-map-symbolic` exists on GNOME 51 only
  under `/usr/share/icons/Adwaita/symbolic/legacy/`.

- 2026-12-18, 1.4.1 smoke test on GNOME 51.1, bluefin: a virtual keyboard
  (`seat.create_virtual_device(KEYBOARD_DEVICE)`, `notify_keyval`) types into
  a GTK/libadwaita Preferences window in the headless shell. The window has
  keyboard focus on open, with the key row focused. Ctrl+V pastes from the
  shell's `St.Clipboard` CLIPBOARD into the key row. Uppercase letters and
  `:` need no explicit Shift. The first Shift+Tab from the key row wraps to
  the Check usage button; then the stops run backward: usage row, Clear, Set,
  shortcut row, then the note entries (focus selects the entry's text). The
  "API key saved" toast takes one stop while it shows (about 5 s). Pressing
  Check usage disables the button for the call, and GTK then drops the focus,
  so press it last. Capture with Ctrl+Alt+Y gives `<Control><Alt>y`.
  The page has five note entries with the default languages; the first is
  "All languages". Walking from the shortcut row back to it, then forward to
  Check usage, takes about 35 s, so the script waits up to 90 s for the helper.
- 2026-12-18: the Preferences process is a separate gjs process. The smoke
  script rewrites the `FREE_API` constant in the throwaway copy of
  `lib/translator.js` after the shell part ends, so Check usage reaches the
  fake DeepL; nothing leaves the machine. Check usage with the typed key
  showed "7,365 of 500,000 characters (1.5%)" in the screenshot.
- 2026-12-18: the panel icon (`icons/automagic-translate-symbolic.svg`)
  draws in the headless shell and takes the panel's foreground color like the
  Wi-Fi icon beside it, in the default, `prefer-light` and `prefer-dark`
  color schemes. The stock panel is dark in all three, so a light panel was
  not seen; the SVG on a light background shows the dark-on-light form.

- 2026-12-18, after 1.4.1: ESLint 9.39.5 with the GNOME rules ran in a
  `node:22` podman container on bluefin (the box has no node_modules and no
  network for npm). The shipped files were clean. The 1.4.1 smoke helper had 12
  `no-await-in-loop` errors, which the GitHub Lint job would have failed on;
  the keyboard script now carries a scoped, reasoned disable.

## GitHub and the site

- 2026-12-18: github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator is
  public; its main is `07fc8a9` (1.2.1). Releases v3.0 and v4.0 exist.
- 2026-12-18: https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/
  answers 200 (GitHub Pages from `docs/`).
- 2026-12-18: bluefin can push to GitHub as Juan-de-Costa-Rica (ssh key works).

## DeepL
- 2026-12-18, seen by the parent chat with Juan's Free key from bluefin:
  `POST /v2/translate` with JSON `{"text": [...], "target_lang": "ES",
  "custom_instructions": ["..."]}` answers 200 and the tone changes (usted,
  no "tío"). `ES-419` works too but picks Mexican words ("recámara"). Docs:
  up to 10 instructions of 300 characters each.
- 2026-12-18 14:40 UTC, seen by the parent chat: 1.4.0 `lib/keyring.js` and
  `lib/translator.js` run under gjs on bluefin with Juan's real oo7 keyring
  and Free key. Key found. EN to ES with a tico note: 200, "cuarto", usted.
  ES to EN, target `EN`, with a note: 200, styleNoteSkipped=false, so `EN`
  accepts custom instructions. Usage call: 7365 of 500000 characters.
- 2026-12-18 ~18:30 UTC, seen by the parent chat with Juan's Free key:
  `custom_instructions: ["Casual tone."]` answered 200 for FI HU PL TR UK JA
  ZH ID NB EL LT AR KO, so no target language refused a note. Exact 400
  bodies seen: a note over 300 characters gives
  `{"message":"Each custom_instruction can only be 300 characters long."}`;
  a bad target gives
  `{"message":"Bad request. Reason: Value for 'target_lang' not supported."}`.
  1.4.1 retries without the note only when the message matches
  `/instruction/i` (the first body), and the hint shows DeepL's message. The
  smoke test's fake DeepL answers these two real bodies. A 400 for an
  unsupported language with a note has never been seen, so that branch is
  proven only against the fake.
- 2026-12-18, 1.4.1 (all-languages note): the request now sends
  `custom_instructions: [allNote, languageNote]`. Proven at
  about 19:55 UTC the same day, seen by the parent chat: 1.4.1 `lib/translator.js`
  run under gjs on bluefin with Juan's keyring sent `[allNote, languageNote]`
  and got 200, nothing skipped, "cuarto" kept. An all-languages note with
  target FI answered 200. A 301-character all note is trimmed before
  sending, so no 400.
- 2026-12-18 19:50 UTC, GitHub: `v1.4.1` and `plus-v1.4.1` released; GitHub's
  generated notes held only a compare link, so each release body is set from
  its CHANGELOG section (`gh release edit TAG --notes-file`). Downloads at
  19:55: 3 per 1.4.0 asset, 0 per 1.4.1.

- Header auth `Authorization: DeepL-Auth-Key KEY` is required (query-string
  auth stopped working in 2025-11; commit `d4954ae`).
- Free keys end in `:fx` and use api-free.deepl.com.

## Site, screenshots and lint (2026-12-18)

- 2026-12-18: `tools/screenshot.sh` ran on bluefin (GNOME Shell 51.1) in a
  throwaway headless shell. `Shell.Screenshot.screenshot_area` writes a PNG to
  a `Gio.FileOutputStream` after `Gio._promisify` on `screenshot` and
  `screenshot_area`. The popup hides the source line and the Copy button until
  a translation ran, so the helper sets `visible` on them. Output:
  `docs/popup.png`, 522x378.
- 2026-12-18: `eslint-config-gnome` is not on npm. GNOME pins it at
  `git+https://gitlab.gnome.org/World/javascript/eslint-config-gnome.git#c479d059e8d9ea99c3b53c2ea43abf7fdb05eb51`
  (gnome-shell-extensions `tools/package.json`). It works with eslint 9.39.5
  and `@eslint/config-helpers` 0.7.0. With eslint 10, npm prunes it.
- 2026-12-18: the keyring item label is "DeepL API key (Automagic Panel
  Translator)" (`lib/keyring.js`), not "Translation API Key" as the first
  site and SECURITY.md draft said.
- 2026-12-18: headless Chromium on the box (`chromium --headless=new
  --screenshot`) renders `docs/index.html`. A host with no CJK font shows a
  box for CJK glyphs, so the site uses none.
