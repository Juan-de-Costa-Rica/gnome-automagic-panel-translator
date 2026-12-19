# Changelog

All notable changes to the Automagic Panel Translator extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.1] - 2026-12-19

### Changed
- **Clearer popup.** The popup now leads with the translation. The Translate button is a compact accent button at the top, with a one-line caption under it that says it sends the text you selected (primary clipboard) to DeepL. Your source text sits under it, muted, with a thin bar on its left. The direction ("English → Spanish") sits right above the result, next to one button per secondary language (ES, FR, DE) when you have two or more; a click picks that language. The gear and the "Copy to clipboard" button share the bottom row.
- **Clearer errors.** Errors show a warning icon on a tinted card instead of an "Error:" prefix. When the key is missing or refused, an "Open Preferences" button appears; when your DeepL quota is used up, an "Open DeepL account" button opens your account page in the browser, only when you click it.
- Nothing changed in what the extension reads or sends.

## [1.5.0] - 2026-12-18

This edition has a new name: **Automagic Panel Translator (CTT Edition)**. CTT means Click To Translate: it reads your selection and contacts DeepL only when you click "Translate selected text" or press a shortcut you set. It is the edition for extensions.gnome.org (not approved yet). The full edition, which translates as soon as you open the menu, now carries the plain name "Automagic Panel Translator" and lives on the `main` branch. What this edition reads and sends has not changed. 1.5.0 also brings the popup and Preferences work of 1.4.2, which was never released on its own.

### Changed
- **New identity:** uuid `automagic-panel-translator-ctt@juan-de-costa-rica`, settings schema and path `org.gnome.shell.extensions.automagic-panel-translator-ctt`, gettext domain `automagic-panel-translator-ctt`, shortcut setting `ctt-translate-shortcut`. The name shows in the metadata and the Preferences window title; the popup header still says "Automagic Panel Translator".
- **Panel icon:** the speech bubbles gain a small pointer, so you can tell this edition from the main one at a glance.
- **Branch and tags:** this edition moved from GitHub branch `main` to `ctt`, and its tags from `v*` to `ctt-v*`.
- **Report a problem** in Preferences opens the issue tracker directly, not a path under this edition's branch.

### What users of 1.4.x must do
- **You used the 1.4.x standard edition** (`automagic-panel-translator@juan-de-costa-rica`): that ID now belongs to the main edition. To keep Click To Translate, run `gnome-extensions uninstall automagic-panel-translator@juan-de-costa-rica`, install the `ctt-v1.5.0` zip, and set your preferences again (languages, formality, style notes, shortcut). Your DeepL key is kept: both editions read the same keyring entry.
- **You used Plus:** see the main edition's changelog on the `main` branch.

### Also in 1.5.0 (first shipped here; was 1.4.2)

#### Changed
- **Popup layout:** one width (420 px) whatever the text, and one spacing rhythm (12 px between sections, 6 px between rows). The title is smaller and lighter. Before the first click the popup shows only the title, the "Translate selected text" button and one hint line: "Sends your selection (primary clipboard) to DeepL." The rest appears with the first result or message.
- **Source preview:** at most two lines, cut with an ellipsis. The full text is still sent.
- **Language pill:** the secondary language moved from a lone "Secondary language: …" line to a small pill with a cycle icon, on the same row as "English → Spanish". It shows only when the result went into a secondary language and there is more than one to choose from.
- **Copy button:** a compact "Copy to clipboard" pill, right-aligned; after a copy it says "Copied" with a check.
- **Preferences:** two pages, "General" and "Style notes"; Alt+G and Alt+S switch between them. The shortcut row shows the keys as a compact label with an icon button to clear it. Shorter subtitles. A new "About" group shows the version and opens the website, the source code and the issue tracker when you click a row. "Check usage" stays clickable while a check runs, so keyboard focus is not lost; a second click during a check does nothing.

#### Added
- Smoke checks for the new layout: idle popup, pill hidden for a result in the main language or with one secondary language and shown with three, preview at most two lines, same popup width for short and long results, the theme icons the popup uses on GNOME 48 to 51, and the About links (opened in a stand-in browser that only records the address).
- `tools/screenshot.sh` drives the real popup of either edition with a fake DeepL client, for any state: idle, result, long result, nothing selected, several languages, light or dark.
- Smoke checks for the rename: the popup header text and the Preferences window title.

## [1.4.1] - 2026-12-18

A sturdier 1.4.0 for people who install it fresh. What the extension reads and sends has not changed.

### Changed
- **Panel icon:** the panel button now uses an icon shipped in the zip (`icons/automagic-translate-symbolic.svg`, two speech bubbles with an A and a character). The old icon came from the system theme, and on GNOME 51 it exists only in a legacy folder that may go away. The new one recolors like any symbolic icon.
- **Style notes:** when DeepL answers HTTP 400, the text is translated again without the note only if DeepL's message names the custom instructions. The popup then says what DeepL answered. Any other 400 shows DeepL's own message, for example "DeepL says: Bad request. Reason: Value for 'target_lang' not supported.", and is not retried.

### Added
- **Style note for all languages:** a row at the top of the "Style notes" group (setting `style-note-all`, up to 300 characters). It is sent to DeepL as a custom instruction with every translation, before the note for the target language, so a tone such as "casual, never stiff" need not be typed per language. Empty notes are left out. When DeepL refuses the notes, the retry drops both.
- The smoke test checks the panel icon and both 400 cases against the fake DeepL. It also types into Preferences with a virtual keyboard: it pastes a key and presses Enter, captures a shortcut, types a style note and presses Check usage, and checks the keyring, the settings and the fake DeepL. It also checks the request with only the all-languages note, with both notes and with neither, and types into the new row.
- `tools/screenshot.sh` takes `APT_SHOT_SCHEME` to try the light and dark color schemes.

## [1.4.0] - 2026-12-18

The extensions.gnome.org edition. Nothing is read or sent until you ask.

### Changed
- **Privacy:** opening the popup reads nothing and sends nothing. The text selection is read, and sent to DeepL, only when you click "Translate selected text" or press a shortcut you set yourself. A hint under the button says so.
- **Shortcut:** no default shortcut. Set one in Preferences under "Keyboard shortcut"; changes apply at once.
- **Copy:** a "Copy to clipboard" button. Auto-copy and click-to-copy on the result are gone.
- **Usage:** Preferences contact DeepL only when you click "Check usage".
- **API key:** saved to GNOME Keyring when you press the row's apply button or Enter, with a confirmation toast. An empty key removes it. A key changed in Preferences works without a restart.
- **Language cycle:** clicking "Secondary language" only changes the target language; it sends nothing. The next "Translate selected text" click uses it.
- **Preferences:** "Secondary language 1" is always set; empty slots keep their place. A shortcut needs Ctrl, Alt or Super.
- **Requests:** DeepL requests use JSON bodies, header auth and a 30 second timeout.
- **Code:** the panel UI moved to `indicator.js`; `translator.js` moved to `lib/`. No objects at import time; `disable()` destroys everything.

### Added
- **Style notes:** one optional note per language (up to 300 characters), sent to DeepL as a custom instruction, for example "Costa Rican Spanish, casual but professional". When DeepL refuses a note for a language, the text is translated without it and the popup says so.
- `tools/package.sh` builds the upload zip with Python only; `tools/install.sh` installs it.
- `tools/smoke-headless.sh` now drives the popup and Preferences in a throwaway headless shell, against a local fake DeepL and a private keyring.

### Fixed
- **Long translations** were cut off at 300 pixels instead of scrolling. A CSS `min-height` on the result label made the scroll area treat it as short.
- Lines in Greek, Arabic, Hebrew, Thai and other scripts were dropped from the selection; the cleanup now keeps any line with a letter or digit.
- Portuguese text with main language Portuguese (Brazil) or (Portugal) was treated as foreign.

### Removed
- Settings `api-key` (the old dconf copy of the key), `auto-copy-to-primary` and `auto-copy-to-secondary`. Keys stored in dconf before 1.0 are no longer migrated: enter the key again.
- `install.sh`, `package-flat.sh`, `validate-extension.sh` and `GEMINI.md`.

## [1.3.1] - 2026-12-18

### Fixed
- **GNOME 51:** The extension failed to load with `No property vertical on StBoxLayout`. GNOME 51 removed the `vertical` property; the popup now uses `orientation`.
- **Compatibility:** Declared support for GNOME Shell 51.

### Added
- `tools/smoke-headless.sh` loads a package in a throwaway headless GNOME Shell and reports the extension state.

## [1.3.0] - 2026-03-23

Built as zip v5 (2026-03-21) and v6 (2026-05-18); never uploaded to extensions.gnome.org.

### Added
- **Formality** setting (automatic, formal, informal) for languages that have both.
- **Direction label** such as "Spanish → English" above the result.
- **Usage** of the DeepL quota in Preferences.
- **Editable shortcut** in Preferences.
- Declared support for GNOME Shell 50.

### Changed
- One translation request in the common case: translate to the main language first, and a second request only when the text is already in the main language.
- Language buttons replaced by one indicator that cycles through the secondary languages.
- All inline styles moved to `stylesheet.css`.
- Error messages for HTTP 413, 429 and 5xx; texts over 5,000 characters are refused before sending.

### Fixed
- DeepL stopped accepting the key in the query string (2025-11); requests now send `Authorization: DeepL-Auth-Key`.
- The Free endpoint is chosen for keys that end in `:fx`.
- A newer translation is never overwritten by an older, slower one.
- 2026-05-17: a stray brace in `lib/keyring.js` stopped the extension from loading on GNOME 50.
- 2026-05-18: Preferences failed on GNOME 50 (`Adw.PasswordEntryRow` has no subtitle). Selections lose image placeholders and emoji-only lines.

## [1.2.3] - 2026-03-21

Work between 1.2.2 and 1.3.0 that ran with `version-name` still at 1.2.1 in `metadata.json`.

### Changed
- Fewer clicks: the popup translated the selection shown in it with one click on the preview.
- A keyboard shortcut translation closed the popup after copying (removed again on 2026-05-18).
- The last translation was cached, so reopening the popup showed it without a new request.

## [1.2.2] - 2026-01-13

### Changed
- **UI:** Renamed "Translate to:" back to "Secondary Language:".
- **UX:** Clicking a secondary language button now immediately triggers a translation into that language.

## [1.2.1] - 2026-01-13

### Fixed
- **Critical Fix:** Removed infinite loop in UI update logic that caused extension crash on load.

## [1.2.0] - 2026-01-13

### Added
- **Global Keyboard Shortcut:** Added support for a global shortcut (Default: `Super+T`) to translate the current selection and open the popup instantly.
- **Shortcut Settings:** New section in preferences to view the configured keyboard shortcut.

## [1.1.0] - 2026-01-13

### Changed
- **EGO Compliance:** Added explicit 'Translate Selection' button to comply with GNOME privacy guidelines (no automatic network requests on menu open).
- **UI:** Added a source text preview to the popup so users can verify text before sending to DeepL.
- **Packaging:** Removed compiled schemas from the zip package.

## [1.0.0] - 2026-01-13

Initial public release of the rebranded and modernized extension.

### Added
- **Secure API key storage** using GNOME Keyring (libsecret).
- **Strict Privacy:** Only translates highlighted text (PRIMARY selection); never reads your system clipboard.
- **Smart Logic:** Automatically detects if text is in your main language or a foreign one and translates accordingly.
- **Split Auto-copy:** Separate settings to auto-copy translations to your main language vs. secondary languages.
- **Click-to-copy:** Manually click any translation result to copy it to the clipboard.
- **Internationalization:** Full `gettext` support for community translations.
- **Modern UI:** Clean, flat header bar with standard GNOME symbolism.
- **Modern Architecture:** Fully modernized for GNOME 45-49 (ESM, async/await, Soup 3).

### Security
- API keys are encrypted at rest in the GNOME Keyring, never stored in plain text dconf settings.

### Technical Notes
- Support for GNOME Shell 48 and 49.
- Built-in automatic migration for legacy users.