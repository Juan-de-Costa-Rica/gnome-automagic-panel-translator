# Changelog

All notable changes to the Automagic Panel Translator extension will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.1] - 2026-12-19

### Changed
- **Clearer popup.** The popup now leads with the translation and has no title row. Your source text sits on top, muted, with a thin bar on its left. The direction ("English → Spanish") sits right above the result, next to one button per secondary language (ES, FR, DE) when you have two or more; a click translates the shown text into that language, as the old pill did. The gear and the "Copy" button share the bottom row. With nothing selected, the popup shows one short hint instead of an empty box.
- **Clearer errors.** Errors show a warning icon on a tinted card instead of an "Error:" prefix. When the key is missing or refused, an "Open Preferences" button appears; when your DeepL quota is used up, an "Open DeepL account" button opens your account page in the browser, only when you click it.
- Nothing changed in what the extension reads or sends.

## [1.5.0] - 2026-12-18

Plus is now the main product, with the plain name: **Automagic Panel Translator**. It reads your selection and translates as soon as you open the menu or press Super+T. The edition for extensions.gnome.org is now the **CTT Edition**; CTT means Click To Translate, because it waits for your click. 1.5.0 also brings the popup and Preferences work of 1.4.2, which was never released on its own, and three fixes.

### Changed
- **New identity:** uuid `automagic-panel-translator@juan-de-costa-rica`, settings schema and path `org.gnome.shell.extensions.automagic-panel-translator`, gettext domain `automagic-panel-translator`, shortcut setting `translate-shortcut`. The popup header says "Automagic Panel Translator".
- **Panel icon:** the speech bubbles without the plus sign. The CTT Edition's icon has a small pointer instead.
- **Branch and tags:** this edition moved from GitHub branch `plus` to `main`, and its tags from `plus-v*` to `v*`. Its releases are marked Latest.
- **Preferences:** the "Automatic actions" group text no longer says "Plus". The "DeepL usage" group says "Check usage asks DeepL for your character count." Before, it said DeepL is contacted only on "Check usage", which read false next to translate on open. "Report a problem" opens the issue tracker; before it opened a broken address under the `plus` branch.

### Fixed
- **Clipboard fallback:** a result you copied (or auto-copied) is no longer sent back to DeepL. Before, the guard held for one popup open and missed results with several paragraphs. Now the clipboard counts as nothing for as long as it still holds the last result the extension wrote, compared without regard to spacing.
- **Language pill during a request:** clicking the pill while a translation runs now cancels it and sends again to the new language. Before, the pill showed the new language next to a result in the old one.

### What users of 1.4.x must do
- **You used Plus** (`automagic-panel-translator-plus@juan-de-costa-rica`): install the `v1.5.0` zip. Copy your settings with `tools/migrate-settings.sh` from this branch (`--dry-run` first shows what it would copy; it saves a backup and prints the undo), or set them again in Preferences. Then run `gnome-extensions uninstall automagic-panel-translator-plus@juan-de-costa-rica`. Your DeepL key is kept: every edition reads the same keyring entry.
- **You used the 1.4.x standard edition** (`automagic-panel-translator@juan-de-costa-rica`): this edition now has that ID. Installing the `v1.5.0` zip replaces the standard edition with this one and keeps your settings, so opening the menu starts translating at once. To keep Click To Translate, install the CTT Edition instead (see its changelog on the `ctt` branch).

### Also in 1.5.0 (first shipped here; was 1.4.2)

#### Changed
- **Popup layout:** one width (420 px) whatever the text, and one spacing rhythm (12 px between sections, 6 px between rows). The title is smaller and lighter.
- **No Translate button and no hint in the popup:** opening the menu and the shortcut already translate, and while the menu is open the selection cannot change, so the button only repeated the same request. The disclosure now opens the "Automatic actions" group in Preferences: "Opening the menu or pressing the shortcut sends your selection to DeepL at once. Copying replaces what is on your clipboard."
- **Nothing selected:** the result box says "Select some text, then open this menu or press Super+T.", with your real shortcut, or without that part when none is set.
- **Source preview:** at most two lines, cut with an ellipsis. The full text is still sent.
- **Language pill:** the secondary language moved from a lone "Secondary language: …" line to a small pill with a cycle icon, on the same row as "English → Spanish". It shows only when the result went into a secondary language and there is more than one to choose from (this edition starts with one, Spanish).
- **Copy button:** a compact "Copy to clipboard" pill, right-aligned; after a copy, or an auto-copy, it says "Copied" with a check.
- **Preferences:** two pages, "General" and "Style notes"; Alt+G and Alt+S switch between them. The shortcut row shows the keys as a compact label with an icon button to clear it. Shorter subtitles, without "On by default" and "Off by default". A new "About" group shows the version and opens the website, the source code and the issue tracker when you click a row. "Check usage" stays clickable while a check runs, so keyboard focus is not lost; a second click during a check does nothing.

#### Added
- Smoke checks for the new layout: no Translate button and no hint, the nothing-selected message with and without a shortcut, pill hidden for a result in the main language or with one secondary language and shown with three, preview at most two lines, same popup width for short and long results, the theme icons the popup uses on GNOME 48 to 51, and the About links (opened in a stand-in browser that only records the address).
- `tools/screenshot.sh` drives the real popup of either edition with a fake DeepL client, for any state: result, long result, nothing selected, several languages, light or dark.

## [1.4.1] - 2026-12-18

Plus 1.4.1, merged from the extensions.gnome.org edition 1.4.1. What Plus reads and sends has not changed.

### Changed
- **Panel icon:** the panel button now uses an icon shipped in the zip (`icons/automagic-translate-symbolic.svg`, two speech bubbles with an A and a character, and a small plus sign so you can tell Plus from the other edition at a glance). The old icon came from the system theme, and on GNOME 51 it exists only in a legacy folder that may go away. The new one recolors like any symbolic icon.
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

### Plus edition 1.4.0 (Plus only, not in the standard edition)

<!-- Plus-only block: keep it when merging core; core never edits it. -->

First release of the Plus edition: the same translator as the standard edition, without the extra clicks that extensions.gnome.org rules require. Installed from GitHub only. Everything above is here too.

#### Added in Plus
- **Own identity:** uuid `automagic-panel-translator-plus@juan-de-costa-rica`, its own settings and its own shortcut name, so it can run next to the standard edition. Both read the same DeepL key in GNOME Keyring.
- **Translate on open:** opening the popup reads the selection and translates at once. Reopening on the same selection reuses the shown result and sends nothing.
- **Super+T** opens the popup and translates, by default.
- **Auto-copy per direction:** into a secondary language on by default, into your main language off.
- **Clipboard fallback:** when nothing is selected, optionally translate what you copied last. Off by default.
- **Close after shortcut and copy:** optional, off by default.
- **Language button** translates again at once, in one request, only when that changes the result.
- `tools/migrate-settings-to-plus.sh` copies the standard edition's settings into Plus, with a backup and an undo command.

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