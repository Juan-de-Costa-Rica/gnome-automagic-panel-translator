# Design: two editions of Automagic Panel Translator

Decided 2026-12-18 by the chepe agent with Juan's full autonomy on the
project ("You have full autonomy to make decisions about the project and the
direction of both branches"). Change a decision here, with the new fact that
changed it, before code moves away from it.

## Goal

1. The extension works again on bluefin (GNOME 51). Done in `e1d5fa6`.
2. Two editions, both public on GitHub:
   - **Automagic Panel Translator** (branch `main`): follows every
     extensions.gnome.org rule, and gets submitted there.
   - **Automagic Panel Translator Plus** (branch `plus`): Juan's daily
     driver, with the conveniences EGO rejects. Installed from GitHub only.
3. A short product site on GitHub Pages and release zips for both editions.

## Why two branches, not one tree with a flag

Juan asked for branches. EGO reviewers read every line of the zip, so the EGO
zip must not carry dormant auto-send code behind a flag. `plus` is `main` plus
a short stack of feature commits; `main` merges into `plus` after each EGO
change, never the other way. Keep Plus changes small and local so the merge
stays easy.

## Why Plus has its own UUID

GNOME's extension updater matches by UUID. If Plus kept the EGO UUID, an
approved EGO release would overwrite Juan's Plus install on the next update
check. So:

| | EGO edition (`main`) | Plus (`plus`) |
|---|---|---|
| uuid | `automagic-panel-translator@juan-de-costa-rica` (EGO 8709) | `automagic-panel-translator-plus@juan-de-costa-rica` |
| settings schema | `org.gnome.shell.extensions.automagic-panel-translator` | `org.gnome.shell.extensions.automagic-panel-translator-plus` |
| gettext domain | `automagic-panel-translator` | `automagic-panel-translator-plus` |
| keyring schema | `org.gnome.shell.extensions.automagic-panel-translator` | the same one, on purpose: one DeepL key serves both |
| shortcut settings key | `translate-shortcut` | `plus-translate-shortcut` |

Both can be installed and enabled at once without clashing (different panel
item ids, settings and keybinding names; proven in a headless GNOME 51.1
shell, `dev/FACTS.md`). Two icons in the panel is clutter, so the docs still
say to enable one. No prefs note about the other edition: the side-by-side
run showed nothing breaks, so the note would solve no problem.

## Behaviour per edition

The rule for `main`: nothing is read from a selection or clipboard, and
nothing is sent to DeepL, until the user clicks a control or presses a
shortcut whose label says exactly that. Clipboard writes happen only on an
explicit Copy click. The metadata description declares the selection read,
the DeepL network call and the clipboard write. This answers reviews 65675,
65941 and 67908 (`dev/EGO-REVIEWS.md`).

| Behaviour | `main` (EGO) | `plus` |
|---|---|---|
| Open the popup | shows a button "Translate selected text" and one hint line; reads nothing | reads the selection and translates at once; the same selection with the same settings reuses the shown result; no Translate button and no hint (the disclosure opens the "Automatic actions" group in prefs) |
| Source of text | PRIMARY selection, read on the click | PRIMARY; optional fallback to CLIPBOARD when nothing is selected (`clipboard-fallback`, off) |
| Keyboard shortcut | off by default; the user sets one in prefs, whose label says it sends the selection to DeepL | Super+T by default |
| Copy result | a "Copy to clipboard" button | same button, plus `auto-copy-to-main` (off) and `auto-copy-to-secondary` (on) |
| Close after shortcut + copy | no | `close-after-shortcut-copy`, off |
| Language cycle | a pill on the direction row, shown only when the result went into a secondary language and there are two or more; changes the target only; the next Translate click uses it | same pill; sends the shown main-language text again, in one request |
| Quota display in prefs | on a "Check usage" button click | same |
| Style notes | one optional note per language and one for all languages, sent as DeepL custom instructions | same |
| Long results | scroll inside a 300 px area | same |

Shared by both: style notes (one per target language plus one for all
languages, `style-note-all`; up to 300 characters each, sent as
`custom_instructions: [allNote, languageNote]` with empty ones left out,
all-languages first; DeepL accepts up to 10 of 300 characters each. On HTTP
400 whose message names the instructions the request is retried once without
both notes and the popup says so), smart direction (foreign text to main language, main-language
text to the chosen secondary language), formality, language list, API key in
GNOME Keyring, the direction label, Free versus Pro endpoint from the key.

## Decisions taken for the 1.4.2 layout (2026-12-18)

- **Sections and rhythm.** Header, then (EGO only) the Translate button and
  its hint, then the output. 12 px between sections, 6 px between rows; a
  fixed 420 px width. Secondary text fades by opacity, not a fixed colour,
  so it suits light and dark popups.
- **EGO hint** "Sends your selection (primary clipboard) to DeepL.": short,
  and it still names the clipboard, as review 67908.3 asked.
- **Pill only in writing mode.** A result in the main language does not
  depend on the secondary language, so the pill would only confuse there.
- **Plus has no Translate button.** While the popup is open the selection
  cannot change, so the button only repeated the request.
- **Preview** is one paragraph cut at two lines: Pango drops whole
  paragraphs past a height limit without an ellipsis.
- **Prefs** in two pages, General and Style notes, with an About group.
  "Check usage" stays sensitive while busy, since GTK drops the keyboard
  focus from a focused button made insensitive.

## Decisions taken while building 1.4.0 (2026-12-18)

- **Labels.** Popup: "Translate selected text", hint "Reads your text
  selection (the primary clipboard) and sends it to DeepL.", "Secondary
  language: X", "Copy to clipboard" then "Copied". The reviewer asked for
  labels that say the clipboard is used (67908.3); the hint names the
  primary selection as a clipboard in the reviewer's own terms.
- **Preview after the click.** The source text shows only after the click,
  because showing it before would mean reading the selection on menu open.
- **No dconf key migration.** 1.4.0 drops the `api-key` setting and the
  code that moved a dconf key into the keyring. Only pre-1.0 GitHub installs
  had a key in dconf; they enter it again. Less code for the reviewer to
  question.
- **Removed settings** `auto-copy-to-primary` and `auto-copy-to-secondary`
  from `main`. Plus brings them back in its own schema.
- **Key read per request.** The shell reads the key from the keyring on
  each Translate click, so a key changed in Preferences works without a
  restart and no retry-on-403 hack is needed.
- **No resend on language cycle.** The first build resent the shown text
  when the language changed. The review before landing found that a
  reviewer would see a send behind a label that does not say so (review
  67908.3), so in `main` the language button only changes the target.
  Plus keeps the instant resend.
- **Shortcut capture** needs Ctrl, Alt or Super, so neither a plain letter
  nor Shift plus a letter can steal typing. Escape or leaving the button
  cancels; "Clear" empties it.
- **Secondary slots.** Slot 1 has no "None", so there is always one
  secondary language. `available-languages` keeps empty slots as empty
  entries ("ES,,FR"), so each row reopens where it was.
- **Translator boundary.** `lib/translator.js` exposes
  `translate(text, sourceLang, targetLang, {formality, styleNote, cancellable})`
  returning `{text, detectedSourceLang, styleNoteSkipped}`, so Plus can put a
  second engine behind the same call.
- **Long text root cause.** A CSS `min-height` on the result label replaced
  the label's own minimum height; `St.Viewport` sizes scroll content by
  `MAX(min_height, visible height)`, so the content never grew past 300 px.
  `min-height` now sits on the scroll view. See `dev/FACTS.md`.

## Decisions taken while building Plus (2026-12-18)

Juan's old wishes were working ideas, kept only when they make "select
text, get translation" faster and calmer.

- **Translate on open: kept**, it is the point of Plus. Improved: reopening
  the popup on the same selection, with the same languages, formality and
  notes, shows the result again with no request. A second look costs no
  quota and does not flash "Translating...". The shortcut and the Translate
  button always send fresh.
- **Auto-copy per direction: kept**, renamed. `auto-copy-to-primary`
  became `auto-copy-to-main`: "primary" read like the PRIMARY selection,
  which Plus never writes. Defaults follow Juan's settings: copy what he
  writes (into a secondary language, ready to paste), not what he reads.
- **Clipboard fallback: kept, off by default.** The clipboard can hold
  something old or private, such as a password, that the user never meant
  to send. Improved: clipboard text equal to the shown result counts as
  nothing, so an auto-copied result is not translated back on the next open.
- **Super+T: kept.** Free on bluefin (`dev/FACTS.md`).
- **Close after shortcut + copy: kept, off by default.** It closes only when
  the shortcut started the translation and auto-copy copied the result.
  Errors and uncopied results keep the popup open, so a failure is never
  hidden behind a closed popup.
- **Language cycle resend: kept, narrowed.** It resends only when the shown
  result went into a secondary language (the only case the secondary
  language changes), in one request, since the text is known to be in the
  main language.
- **Own shortcut key name.** `Main.wm.addKeybinding` names are global in
  the shell. Two extensions that bind the same name clash: the second add
  fails, and removing one removes the other. Plus binds
  `plus-translate-shortcut`.
- **Plus defaults:** `available-languages` `'ES'` and `formality`
  `'prefer_less'`, as Juan uses it.
- **Merge-friendly layout.** The Plus prefs group lives in
  `lib/plusPrefs.js` and its test in `tools/smoke-helper-plus/`, files that
  `main` lacks, so merges from `main` touch few Plus lines. See
  `dev/BRANCHES.md`.

## Supported GNOME versions

48, 49, 50, 51. Use only APIs present in 48. GNOME 51 removed
`St.BoxLayout.vertical` (use `orientation`), deprecated the actor event
signals such as `button-press-event` (prefer `St.Button` `clicked` or
Clutter gesture actions when they exist in 48), and throws if `disable()`
is async. Keep `disable()` sync.

## Release layout

- Tags: `v1.4.0` for the EGO edition, `plus-v1.4.0` for Plus.
- Zip names: `automagic-panel-translator@juan-de-costa-rica.v1.4.0.zip` and
  `automagic-panel-translator-plus@juan-de-costa-rica.v1.4.0.zip`.
- One packaging script per branch, `tools/package.sh [OUT_DIR]`, that needs
  no `zip` binary (Python zipfile), puts files at the zip root, and never
  ships `gschemas.compiled`, dev files or docs. It ships `LICENSE`.
- `tools/smoke-headless.sh ZIP` is the real-shell proof: it drives the popup,
  the keyring, the shortcut and Preferences in a throwaway headless shell,
  against a local fake DeepL (`tools/smoke-helper/`).
- GitHub Pages serves `docs/` from `main`. The site covers both editions.

## Out of scope

- Other translation backends. DeepL only.
- A Flathub or RPM package.
