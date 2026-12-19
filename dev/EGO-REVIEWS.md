# EGO review history

Every review the extensions.gnome.org (EGO) team wrote on this extension,
copied from the notification emails in yo@juan-de-costa-rica.com
(read 2026-12-18). The reviewer each time was JustPerfection.
Review pages need Juan's EGO login.

Extension pages: the first upload was "DeepL Translator" (EGO 8668,
uuid `deepl-translator@juan-de-costa-rica`, now gone). It was replaced by
"Automagic Panel Translator", EGO 8709, uuid
`automagic-panel-translator@juan-de-costa-rica`. Nothing was ever approved.

## 2025-10-21, "DeepL Translator" version 2, review 65675: rejected

1. Please remove `stylesheet` from `metadata.json`. Not needed.
2. You should call `abort()` on disable or destroy (line 9 `translator.js`):
   `Soup.Session.abort()`.
3. Please mention in the description that this extension is using clipboards
   (guideline "Clipboard access must be declared").

## 2025-10-26, "Automagic Panel Translator" 4.0 (1), review 65939

"Newer version uploaded."

## 2025-10-26, "Automagic Panel Translator" 4.0 (2), review 65941: rejected

1. Please remove `schemas/gschemas.compiled`. Not needed for 45+ packages.
2. Don't create instance of objects in global scope (line 6-12
   `lib/keyring.js`). Guidelines: "Only use initialization for static
   resources", "Destroy all objects".
3. Add the copyright notice for the `lib/keyring.js` since the code is from
   another extension.
4. You cannot use and send the clipboard to the server just by opening the
   menu (line 61 `extension.js`). Guideline: "Clipboard access must be declared".
5. How users know the button (line 268 `extension.js`) is using their
   clipboard content?

## 2026-01-26, "Automagic Panel Translator" 1.1 (4), review 67908: rejected

1. You should mention about clipboard in the description.
2. Still sending the data automatically without user knowledge (line 506
   `extension.js`).
3. What is the text of the label (line 226 `extension.js`)? User should know
   that is using their clipboard. Like using "Use Clipboard Text" as the
   label's text.

Line numbers do not match the local v2 or v4 zips exactly. Around those lines
in the 1.1 code sit the click-to-copy result label (226) and the auto-copy
to clipboard after a translation (506). Reading: the reviewer counts the
PRIMARY selection as a clipboard, wants every read and every send to follow a
click on a control whose label says so, and does not accept silent copies.

## After 2026-01-26

Zips v5 (2026-03-21) and v6 (2026-05-18) were built but never uploaded.
Juan used the extension locally and stopped the submission.

## 2026-12-19, "Automagic Panel Translator (CTT Edition)" 1.5.1 (1), review 80251

New listing, extension 12412, uploaded by the author as 1.5.1 with
shell-version 48 to 51. Status: Unreviewed. The author's note on the review
page answers the three earlier reviews point by point. EGO's own Shexli
shows only `EGO-A-005` (declared clipboard use, `indicator.js:344` and
`:470`).
