# EGO checklist for the CTT Edition 1.5.0 (branch `ctt`)

How the code meets every past review item (`dev/EGO-REVIEWS.md`) and every
rule of the review guidelines and best practices, read 2026-12-18 from
https://gjs.guide/extensions/review-guidelines/review-guidelines.html and
`docs/extensions/review-guidelines/best-practices.md` in the gjs-guide repo.
Line numbers are for the 1.5.0 commit.

1.5.0 renamed this edition "Automagic Panel Translator (CTT Edition)", CTT
for Click To Translate, with its own uuid
`automagic-panel-translator-ctt@juan-de-costa-rica`, schema, gettext domain
and shortcut key. It goes to EGO as a new listing; listing 8709 keeps the old
uuid, which now belongs to the GitHub-only main edition. The behaviour that
the reviews below judged did not change in the rename.

Real-shell proof: `tools/smoke-headless.sh` on a GNOME Shell 51.1 desktop,
and `tools/smoke-versions.sh` in podman containers (GNOME Shell 48.7, 49.10
and 50.6), every check passing on each.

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
  GObject subclasses. `indicator.js:101` does.
- GNOME 51 port guide (`be398fd3`, `42035876`): `vertical` removed, actor
  event signals deprecated, async `disable()` throws. We use `orientation`,
  only `St.Button` `clicked`, and a sync `disable()` (`extension.js:31`).

## Past reviews

| Review item | How 1.4.0 meets it |
|---|---|
| 65675.1 remove `stylesheet` from metadata | not in `metadata.json` |
| 65675.2 `Soup.Session.abort()` on disable | `lib/translator.js:129`, reached from `indicator.js:143` on disable |
| 65675.3 declare clipboard use | `metadata.json` description, "Clipboard:" bullet |
| 65941.1 no `gschemas.compiled` | `tools/package.sh` never adds it and asserts it is absent |
| 65941.2 no objects in global scope (`lib/keyring.js`) | `lib/keyring.js:19-20` holds a string and a plain object; the `Secret.Schema` is built per call, `lib/keyring.js:28` |
| 65941.3 copyright notice for code from another extension | `lib/keyring.js:1-6` names Andy Holmes and GSConnect, GPL-2.0-or-later |
| 65941.4 no clipboard read or send on menu open | the menu has no open handler; reads happen only at `indicator.js:470`, called from the button (`indicator.js:192`) and the user's shortcut (`indicator.js:461`). Smoke check "opening the menu reads nothing" |
| 65941.5 how users know the button uses their clipboard | button "Translate selected text" (`indicator.js:186`) and the caption under it, "Translates your current selection (primary clipboard) with DeepL." (`indicator.js:195`), shown until the first answer; the metadata description says the same |
| 67908.1 mention the clipboard in the description | `metadata.json` description, first paragraph and "Clipboard:" bullet |
| 67908.2 data sent without user knowledge | no auto-copy and no auto-translate; a send needs the click or the user-set shortcut. A language chip only changes the target and sends nothing (`indicator.js:682`). "Open DeepL account", shown only on a quota error, opens the account page in the browser on click and sends no data (`indicator.js:335`); smoke check "cycle changes the language, reads and sends nothing" |
| 67908.3 label must say it uses the clipboard | same as 65941.5; the result label is no longer clickable, copy is a "Copy to clipboard" button (`indicator.js:340`, write at `indicator.js:344`) |

## Rules

| Rule | How the code meets it |
|---|---|
| Only static resources at init | `extension.js` has no constructor; module scope holds only constants, functions and the `ResultScrollView` class registration (`indicator.js:32-99`, `lib/translator.js:17-24`, `lib/keyring.js:19-20`, `lib/languageMap.js:13`) |
| Destroy all objects | `extension.js:31` destroys the indicator; `indicator.js:139` removes the keybinding, cancels, destroys the DeepL client, then `super.destroy()` |
| Disconnect all signals | settings signal `indicator.js:141`; button signals live on the indicator's own children and go with them; prefs settings signal `prefs.js:237` on window close |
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
| No sharing clipboard data without explicit interaction | `indicator.js:192` (click) and `indicator.js:130` (shortcut the user sets) |
| No default shortcut for clipboard data | `ctt-translate-shortcut` defaults to `[]` (schema line 47); smoke check "shortcut empty by default" |
| Privileged subprocess | none |
| Functional | smoke test, every check passing on GNOME 48 to 51, including the panel icon, both 400 cases and typing into Preferences |
| Not AI-generated in style | no prompt-like comments, no AI notice, no unused code; reviewers judge this by reading |
| metadata.json well-formed | uuid, name, description, version-name, shell-version 48-51 (stable only), url, gettext-domain, settings-schema, donations.custom; no `version`, no `session-modes` |
| Session modes | user mode only |
| GSettings schema | id and path under `org.gnome.shell.extensions`; file `schemas/org.gnome.shell.extensions.automagic-panel-translator-ctt.gschema.xml` ships; `glib-compile-schemas --strict` passes in the smoke test |
| No telemetry | none; DeepL is called only for the user's translation or usage check (prefs: only from the "Check usage" button, `prefs.js:400`). The About rows open the website, source or issues in the browser only when clicked (`prefs.js:435`); smoke check "prefs: About links open …" records each opened address in a stand-in browser |
| Licensing | GPL-2.0-or-later; `LICENSE` ships in the zip; SPDX line in every JS file |
| Copyrights and trademarks | "DeepL" names the service the extension calls, in the description and labels. No DeepL logo. Risk: a reviewer may ask to reword; the name stays out of the extension name |
| Unnecessary files | zip holds only runtime files, `icons/*.svg` and `LICENSE` (`tools/package.sh`) |
| Linter | `eslint.config.mjs` uses GNOME's extension rules (eslint 9.39.5, `@eslint/config-helpers` 0.7.0, eslint-config-gnome from GitLab at `c479d059`; install command in the config header). It ran on `e439edd`: shipped files clean; its one error, `no-await-in-loop` in the test helper, is fixed with a reasoned disable |

## Best practices (2026-07)

| Practice | How the code meets it |
|---|---|
| No needless try/catch | only around `*_finish()` calls and the DeepL and keyring promises, where errors are real |
| No needless checks | `?.` only where the value can be null: `extension.js:32` (guideline example), `indicator.js:143` (no request yet), DeepL JSON |
| No destroyed flags | stale async work is dropped by `Gio.Cancellable` (`indicator.js:472`, `indicator.js:539`, `indicator.js:570`) |
| Icons, not emojis | `St.Icon` for the panel and gear; no emoji; the "→" in the direction label is text. The panel icon is our own symbolic SVG, `icons/automagic-translate-symbolic.svg` (original art, filled paths only so the shell recolors it), loaded with `Gio.icon_new_for_string` from the extension folder (`indicator.js`, `PANEL_ICON`). EGO allows bundled icons. The other icons are the theme's: `emblem-system-symbolic` (gear; `preferences-system-symbolic` where the theme lacks it, as on GNOME 48 and 49), `preferences-system-symbolic` (Open Preferences), `edit-copy-symbolic` and `object-select-symbolic` (Copy, Copied), `dialog-warning-symbolic` (errors), `send-to-symbolic` (Open DeepL account) and `input-mouse-symbolic` (nothing selected); the smoke test checks each resolves on GNOME 48 to 51 |
| Lines under 200 characters | longest shipped line is 140 |
| No trivial comments | comments only state a why |
| Process isolation | `lib/` is shared and imports neither toolkit; `indicator.js` is shell only; `prefs.js` is prefs only |
| Small entry point | `extension.js` is 35 lines; `enable()` and `disable()` sit together |
| Each class cleans up its own | the indicator owns keybinding, settings signal, cancellable and DeepL client; the translator owns its Soup session |
| Settings schema in metadata | `this.getSettings()` without arguments |
| `constructor()` over `_init()` | `indicator.js:107` |
