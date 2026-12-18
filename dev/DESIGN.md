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

Both can be installed at once without clashing (different panel item ids,
different settings). Only one should be enabled; Plus shows a note in its
prefs if the EGO edition is also enabled. (Optional, not required.)

## Behaviour per edition

The rule for `main`: nothing is read from a selection or clipboard, and
nothing is sent to DeepL, until the user clicks a control or presses a
shortcut whose label says exactly that. Clipboard writes happen only on an
explicit Copy click. The metadata description declares the selection read,
the DeepL network call and the clipboard write. This answers reviews 65675,
65941 and 67908 (`dev/EGO-REVIEWS.md`).

| Behaviour | `main` (EGO) | `plus` |
|---|---|---|
| Open the popup | shows a button "Translate selected text"; reads nothing | reads the selection and translates at once |
| Source of text | PRIMARY selection, read on the click | PRIMARY; optional fallback to CLIPBOARD when nothing is selected (setting, off by default) |
| Keyboard shortcut | off by default; the user sets one in prefs, whose label says it sends the selection to DeepL | Super+T by default |
| Copy result | a "Copy to clipboard" button | same button, plus auto-copy toggles (to main language, to secondary language) |
| Close after shortcut + copy | no | optional toggle, off by default |
| Language cycle | changes the target; translates again only if the user already clicked Translate for this text | translates again at once |
| Quota display in prefs | on a "Check usage" button click | same |

Shared by both: smart direction (foreign text to main language, main-language
text to the chosen secondary language), formality, language list, API key in
GNOME Keyring, the direction label, Free versus Pro endpoint from the key.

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
- One packaging script per branch, `tools/package.sh`, that needs no `zip`
  binary (Python zipfile), puts files at the zip root, and never ships
  `gschemas.compiled`, dev files or docs.
- GitHub Pages serves `docs/` from `main`. The site covers both editions.

## Out of scope

- Other translation backends. DeepL only.
- A Flathub or RPM package.
