# Design: two editions of Automagic Panel Translator

Decided 2026-12-18 with Juan's full autonomy on the project ("You have full
autonomy to make decisions about the project and the direction of both
branches"). Change a decision here, with the new fact that changed it, before
code moves away from it. Sections dated before 1.5.0 keep the names of their
time: "EGO edition" or "standard" for today's CTT Edition, "Plus" for today's
main edition.

## Goal

1. The extension works again on GNOME 51. Done in `e1d5fa6`.
2. Two editions, both public on GitHub:
   - **Automagic Panel Translator** (branch `main`): the main edition and
     Juan's daily driver, with the conveniences EGO rejects. Installed from
     GitHub only.
   - **Automagic Panel Translator (CTT Edition)** (branch `ctt`): CTT means
     Click To Translate. Follows every extensions.gnome.org rule, and gets
     submitted there.
3. A short product site on GitHub Pages and release zips for both editions.

## Why two branches, not one tree with a flag

Juan asked for branches. EGO reviewers read every line of the zip, so the EGO
zip must not carry dormant auto-send code behind a flag. `main` is `ctt` plus
a short stack of feature commits; `ctt` merges into `main` after each change,
never the other way. Keep main-only changes small and local so the merge
stays easy: they live in files `ctt` lacks where they can
(`lib/autoPrefs.js`, `tools/smoke-helper-main/`, `tools/migrate-settings.sh`).

## Names (renamed in 1.5.0)

Until 1.4.x the EGO edition had the plain names and the full edition was
"Plus". In 1.5.0 Juan made the full edition the main product, with the plain
names, and named the EGO edition the "CTT Edition": CTT means Click To
Translate. He rejected "Lite", because the edition is not less, it waits for
a click, and "GNOME Extensions edition", because both are GNOME extensions.
Nobody outside used the 1.4.x zips yet, so a clean break cost least then.

| | Main edition (`main`) | CTT Edition (`ctt`) |
|---|---|---|
| name | Automagic Panel Translator | Automagic Panel Translator (CTT Edition) |
| uuid | `automagic-panel-translator@juan-de-costa-rica` | `automagic-panel-translator-ctt@juan-de-costa-rica` |
| settings schema and path | `org.gnome.shell.extensions.automagic-panel-translator` | `org.gnome.shell.extensions.automagic-panel-translator-ctt` |
| gettext domain | `automagic-panel-translator` | `automagic-panel-translator-ctt` |
| shortcut settings key | `translate-shortcut` | `ctt-translate-shortcut` |
| keyring schema | `org.gnome.shell.extensions.automagic-panel-translator`, attribute `api-key=translator` | the same one, on purpose: one DeepL key serves both |
| tags | `v1.5.0` (Latest) | `ctt-v1.5.0` |
| panel icon | two speech bubbles | the same, with a small pointer |

- **Own uuid per edition.** GNOME's extension updater matches by uuid, so an
  approved EGO release must never overwrite a main-edition install. EGO
  listing 8709 holds the plain uuid and was never approved; it stays, as it
  reserves that uuid, now the main edition's. The CTT Edition goes to EGO as
  a new listing.
- **Own shortcut key name.** `Main.wm.addKeybinding` names are global in the
  shell. Two extensions that bind the same name clash: the second add fails,
  and removing one removes the other.
- **No title in the popup.** Both editions open straight on content; the
  name shows on the panel button's accessible name, in the metadata and in
  the Preferences window title.
- **Migration.** `tools/migrate-settings.sh` (main edition only) copies the
  old Plus settings into the main path, keeps only keys the schema knows,
  maps `plus-translate-shortcut` to `translate-shortcut`, saves a backup and
  prints the undo. CTT Edition users set their preferences again.

Both can be installed and enabled at once without clashing (different panel
item ids, settings and keybinding names; proven in a headless GNOME 51.1
shell). Two icons in the panel is clutter, so the docs still say to enable
one. No prefs note about the other edition: the side-by-side run showed
nothing breaks, so the note would solve no problem.

## Behaviour per edition

The rule for `ctt`: nothing is read from a selection or clipboard, and
nothing is sent to DeepL, until the user clicks a control or presses a
shortcut whose label says exactly that. Clipboard writes happen only on an
explicit Copy click. The metadata description declares the selection read,
the DeepL network call and the clipboard write. This answers reviews 65675,
65941 and 67908 (`dev/EGO-REVIEWS.md`).

| Behaviour | `ctt` (CTT Edition, EGO) | `main` (main edition) |
|---|---|---|
| Open the popup | shows a button "Translate selected text" and one hint line; reads nothing | reads the selection and translates at once; the same selection with the same settings reuses the shown result; no Translate button and no hint (the disclosure opens the "Automatic actions" group in prefs) |
| Source of text | PRIMARY selection, read on the click | PRIMARY; optional fallback to CLIPBOARD when nothing is selected (`clipboard-fallback`, off); a clipboard that still holds the last result we wrote counts as nothing |
| Keyboard shortcut | off by default; the user sets one in prefs, whose label says it sends the selection to DeepL | Super+T by default |
| Copy result | a "Copy to clipboard" button | same button, plus `auto-copy-to-main` (off) and `auto-copy-to-secondary` (on) |
| Close after shortcut + copy | no | `close-after-shortcut-copy`, off |
| Language choice | one chip per secondary language beside the direction, shown only when the result went into a secondary language and there are two or more; changes the target only; the next Translate click uses it | same chips; a chip sends the shown main-language text again, in one request; a click while a request runs cancels it and sends again to the new language |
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
- **Result first (1.5.1).** 1.4.2 made the header, the source and the
  direction all dim and small, so they read as one block. 1.5.1 went
  through three rounds of independent design review. Order: (CTT) a compact
  accent Translate button on the left edge with its caption under it; the
  source, muted, with a 2 px quote bar; the direction label with the
  language chips, right above the result card; the footer with the round
  gear on the left and Copy on the right. Errors drop the "Error:" prefix
  for a warning icon on a warm card; an error that one place can fix
  offers it in the footer (no key and 403: Open Preferences; 456: Open
  DeepL account). Nothing selected shows a dim icon and one caption, no
  card. Spacing: 12 px popup padding and between groups, 6 px from a label
  to its content; every group spans the width, so all edges line up. The
  bar is its own widget: St.Label paints no CSS border (seen on GNOME
  51.1). Text sizes are in em so text scaling applies.
- **EGO hint** "Sends the text you selected (primary clipboard) to DeepL.":
  one line, and it still names the clipboard, as review 67908.3 asked. The
  CTT copy button keeps the visible text "Copy to clipboard" for the same
  review; the main edition says "Copy".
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
  `min-height` now sits on the scroll view.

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
- **Super+T: kept.** Free in a stock GNOME 51 session.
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
  `main` lacks, so merges from `main` touch few Plus lines. (Renamed in
  1.5.0 to `lib/autoPrefs.js` and `tools/smoke-helper-main/`.)

## Supported GNOME versions

48, 49, 50, 51. Use only APIs present in 48. GNOME 51 removed
`St.BoxLayout.vertical` (use `orientation`), deprecated the actor event
signals such as `button-press-event` (prefer `St.Button` `clicked` or
Clutter gesture actions when they exist in 48), and throws if `disable()`
is async. Keep `disable()` sync.

## Release layout

- Tags: `v1.5.0` for the main edition (marked Latest), `ctt-v1.5.0` for the
  CTT Edition. The release workflow builds each from its branch, checks the
  tag against `version-name`, and takes the release notes from that
  version's CHANGELOG section.
- Zip names: `automagic-panel-translator@juan-de-costa-rica.v1.5.0.zip` and
  `automagic-panel-translator-ctt@juan-de-costa-rica.v1.5.0.zip`.
- One packaging script per branch, `tools/package.sh [OUT_DIR]`, that needs
  no `zip` binary (Python zipfile), puts files at the zip root, and never
  ships `gschemas.compiled`, dev files or docs. It ships `LICENSE`.
- `tools/smoke-headless.sh ZIP` is the real-shell proof: it drives the popup,
  the keyring, the shortcut and Preferences in a throwaway headless shell,
  against a local fake DeepL (`tools/smoke-helper/` for the CTT Edition,
  `tools/smoke-helper-main/` for the main edition).
- GitHub Pages serves `docs/` from `main`. The site covers both editions.

## Out of scope

- Other translation backends. DeepL only.
- A Flathub or RPM package.
