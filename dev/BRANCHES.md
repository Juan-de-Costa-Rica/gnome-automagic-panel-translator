# Branches: `main` and `plus`

`main` is the extensions.gnome.org edition. `plus` is `main` plus a short
stack of Plus-only commits (`dev/DESIGN.md` says what each edition does).
Changes flow one way: `main` into `plus`, never back.

## Bring `main` changes into `plus`

1. Land the change on `main` as usual. Shared files (`lib/`, `prefs.js`,
   `indicator.js`, `tools/`, docs) change on `main` first.
2. Merge, never rebase: `plus` is pushed and public, so its history stays.

   ```bash
   git fetch origin
   git switch plus
   git merge origin/main
   git push origin HEAD:refs/heads/plus
   ```

3. Where conflicts come from, and the rule for each:
   - `indicator.js`: keep the Plus behaviour (open handler, options to
     `_translate`, auto-copy, cycle resend) around `main`'s new code.
   - `metadata.json`: keep the Plus uuid, name, description, url, gettext
     domain and settings schema; take `main`'s `shell-version` and
     `version-name`.
   - Schema: `main` edits `schemas/org.gnome.shell.extensions.automagic-panel-translator.gschema.xml`;
     git follows the rename to the `-plus` file. Keep the Plus defaults and
     keys, and the key name `plus-translate-shortcut`.
   - `prefs.js`: keep the import and `page.add(buildPlusGroup(settings))`,
     the Plus API group text and the Super+T shortcut subtitle.
   - `README.md`: keep the Plus block under the tagline.
4. Before pushing, run the smoke test on bluefin for the Plus zip alone and
   with the EGO zip (`tools/smoke-headless.sh PLUS.zip --with EGO.zip`).

## Plus-only commits

`git log --oneline origin/main..origin/plus` lists them. Today, oldest first:

- own identity, settings and shortcut name
- translate the selection as soon as the popup opens
- auto-copy toggles per direction
- optional clipboard fallback when nothing is selected
- Super+T by default
- optional close after the shortcut copies a result
- changing the secondary language translates again at once
- smoke helper for Plus, and the two editions side by side (`tools/smoke-helper-plus/`)
- settings migration script (`tools/migrate-settings-to-plus.sh`)
- README block

Plus-only files, never on `main`: `lib/plusPrefs.js`,
`tools/smoke-helper-plus/`, `tools/migrate-settings-to-plus.sh`.

## Release each edition

Same version number on both, from `metadata.json` `version-name`.

- EGO edition: on `main`, `tools/package.sh`, run the smoke test, tag
  `v<version>`, upload the zip to extensions.gnome.org and attach it to
  the GitHub release.
- Plus: on `plus` after merging `main`, `tools/package.sh` builds
  `automagic-panel-translator-plus@juan-de-costa-rica.v<version>.zip`;
  run both smoke runs, tag `plus-v<version>`, attach the zip to its own
  GitHub release. Never upload Plus to extensions.gnome.org.
- Moving a user from the EGO edition to Plus:
  `tools/migrate-settings-to-plus.sh --dry-run`, then without `--dry-run`
  (on `plus`). It saves a backup and prints the undo command.
