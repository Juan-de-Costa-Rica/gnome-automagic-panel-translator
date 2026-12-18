# EGO checklist for 1.4.0 (branch `main`)

How the code meets every past review item (`dev/EGO-REVIEWS.md`) and every
rule of the review guidelines and best practices, read 2026-12-18 from
https://gjs.guide/extensions/review-guidelines/review-guidelines.html and
`docs/extensions/review-guidelines/best-practices.md` in the gjs-guide repo.
Line numbers are for the 1.4.2 commit.

Real-shell proof: `tools/smoke-headless.sh` on bluefin (GNOME Shell 51.1),
and `tools/smoke-versions.sh` in podman containers (GNOME Shell 48.7, 49.10
and 50.6): 40 of 40 checks passed once on each; 48 missed one shortcut
check on its first run before the helper got a 500 ms wait. Details in `dev/FACTS.md`.

## New in the guidelines since 2026-01

From the gjs-guide git history (`World/javascript/gjs-guide`):

- 2026-06-11 `4349a9b6`: metadata.json must not carry unnecessary keys.
  We dropped `version` (EGO sets it) and have no `session-modes`.
- 2026-07-28 `1c7e7cf6`: a Best Practices page. Its items are below.
- 2026-08-10 `9257a236`: files that still carry the "Generated with AI"
  notice are flagged. None of ours carries it.
- 2026-10-14 `e12290ac`: standalone GJS scripts start with `#!@GJS@ -m`.
  We ship no scripts.
- 2026-11-07 `881c20a0`: use `constructor()` instead of `_init()` for
  GObject subclasses. `indicator.js:71` does.
- GNOME 51 port guide (`be398fd3`, `42035876`): `vertical` removed, actor
  event signals deprecated, async `disable()` throws. We use `orientation`,
  only `St.Button` `clicked`, and a sync `disable()` (`extension.js:31`).

## Past reviews

| Review item | How 1.4.0 meets it |
|---|---|
| 65675.1 remove `stylesheet` from metadata | not in `metadata.json` |
| 65675.2 `Soup.Session.abort()` on disable | `lib/translator.js:129`, reached from `indicator.js:113` on disable |
| 65675.3 declare clipboard use | `metadata.json` description, "Clipboard:" bullet |
| 65941.1 no `gschemas.compiled` | `tools/package.sh` never adds it and asserts it is absent |
| 65941.2 no objects in global scope (`lib/keyring.js`) | `lib/keyring.js:19-20` holds a string and a plain object; the `Secret.Schema` is built per call, `lib/keyring.js:28` |
| 65941.3 copyright notice for code from another extension | `lib/keyring.js:1-6` names Andy Holmes and GSConnect, GPL-2.0-or-later |
| 65941.4 no clipboard read or send on menu open | the menu has no open handler; reads happen only at `indicator.js:340`, called from the button (`indicator.js:185`) and the user's shortcut (`indicator.js:331`). Smoke check "opening the menu reads nothing" |
| 65941.5 how users know the button uses their clipboard | button "Translate selected text" (`indicator.js:179`) and the hint under it, "Sends your selection (primary clipboard) to DeepL." (`indicator.js:188`) |
| 67908.1 mention the clipboard in the description | `metadata.json` description, first paragraph and "Clipboard:" bullet |
| 67908.2 data sent without user knowledge | no auto-copy and no auto-translate; a send needs the click or the user-set shortcut. The language pill only changes the target and sends nothing (`indicator.js:504`); smoke check "cycle changes the language, reads and sends nothing" |
| 67908.3 label must say it uses the clipboard | same as 65941.5; the result label is no longer clickable, copy is a "Copy to clipboard" button (`indicator.js:268`, write at `indicator.js:276`) |

## Rules

| Rule | How the code meets it |
|---|---|
| Only static resources at init | `extension.js` has no constructor; module scope holds only constants and functions (`indicator.js:31-67`, `lib/translator.js:17-24`, `lib/keyring.js:19-20`, `lib/languageMap.js:13`) |
| Destroy all objects | `extension.js:31` destroys the indicator; `indicator.js:109` removes the keybinding, cancels, destroys the DeepL client, then `super.destroy()` |
| Disconnect all signals | settings signal `indicator.js:111`; button signals live on the indicator's own children and go with them; prefs settings signal `prefs.js:231` on window close |
| Remove main loop sources | none in shipped code |
| No deprecated modules | no ByteArray, Lang or Mainloop; TextEncoder and TextDecoder |
| No GTK in the shell | `extension.js`, `indicator.js` and `lib/` import no Gtk, Gdk or Adw |
| No shell libraries in prefs | `prefs.js` and `lib/` import no Clutter, Meta, St or Shell |
| No interference with the extension system | none |
| Not obfuscated | plain ESM, 4-space indent |
| No excessive logging | no `console` or `log` calls in shipped files |
| No `run_dispose()` | none |
| Scripts and binaries | none shipped |
| Clipboard declared | `metadata.json` description |
| No sharing clipboard data without explicit interaction | `indicator.js:185` (click) and `indicator.js:100` (shortcut the user sets) |
| No default shortcut for clipboard data | `translate-shortcut` defaults to `[]` (schema line 41); smoke check "shortcut empty by default" |
| Privileged subprocess | none |
| Functional | smoke test 54/54 on GNOME 51.1 (1.4.1; 40/40 for 1.4.0), including the panel icon, both 400 cases and typing into Preferences |
| Not AI-generated in style | no prompt-like comments, no AI notice, no unused code; reviewers judge this by reading |
| metadata.json well-formed | uuid, name, description, version-name, shell-version 48-51 (stable only), url, gettext-domain, settings-schema, donations.custom; no `version`, no `session-modes` |
| Session modes | user mode only |
| GSettings schema | id and path under `org.gnome.shell.extensions`; file `schemas/org.gnome.shell.extensions.automagic-panel-translator.gschema.xml` ships; `glib-compile-schemas --strict` passes in the smoke test |
| No telemetry | none; DeepL is called only for the user's translation or usage check (prefs: only from the "Check usage" button, `prefs.js:379`). The About rows open the website, source or issues in the browser only when clicked (`prefs.js:432`); smoke check "prefs: About links open …" records each opened address in a stand-in browser |
| Licensing | GPL-2.0-or-later; `LICENSE` ships in the zip; SPDX line in every JS file |
| Copyrights and trademarks | "DeepL" names the service the extension calls, in the description and labels. No DeepL logo. Risk: a reviewer may ask to reword; the name stays out of the extension name |
| Unnecessary files | zip holds only runtime files, `icons/*.svg` and `LICENSE` (`tools/package.sh`) |
| Linter | `eslint.config.mjs` uses GNOME's extension rules (eslint 9.39.5, `@eslint/config-helpers` 0.7.0, eslint-config-gnome from GitLab at `c479d059`; install command in the config header). The site peer ran it on `e439edd`: shipped files clean; its one error, `no-await-in-loop` in the test helper, is fixed with a reasoned disable |

## Best practices (2026-07)

| Practice | How the code meets it |
|---|---|
| No needless try/catch | only around `*_finish()` calls and the DeepL and keyring promises, where errors are real |
| No needless checks | `?.` only where the value can be null: `extension.js:32` (guideline example), `indicator.js:113` (no request yet), DeepL JSON |
| No destroyed flags | stale async work is dropped by `Gio.Cancellable` (`indicator.js:342`, `indicator.js:407`, `indicator.js:438`) |
| Icons, not emojis | `St.Icon` for the panel and gear; no emoji; the "→" in the direction label is text. The panel icon is our own symbolic SVG, `icons/automagic-translate-symbolic.svg` (original art, filled paths only so the shell recolors it), loaded with `Gio.icon_new_for_string` from the extension folder (`indicator.js`, `PANEL_ICON`). EGO allows bundled icons. The gear, the language pill's cycle icon and the Copied check are the theme's `preferences-system-symbolic`, `media-playlist-repeat-symbolic` and `object-select-symbolic`; the smoke test checks all three resolve on GNOME 48 to 51 |
| Lines under 200 characters | longest shipped line is 140 |
| No trivial comments | comments only state a why |
| Process isolation | `lib/` is shared and imports neither toolkit; `indicator.js` is shell only; `prefs.js` is prefs only |
| Small entry point | `extension.js` is 35 lines; `enable()` and `disable()` sit together |
| Each class cleans up its own | the indicator owns keybinding, settings signal, cancellable and DeepL client; the translator owns its Soup session |
| Settings schema in metadata | `this.getSettings()` without arguments |
| `constructor()` over `_init()` | `indicator.js:77` |
