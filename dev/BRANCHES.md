# Editions: core `main` and the Plus repo

`main` of this repo is the extensions.gnome.org edition (core). Plus is
core plus a short stack of Plus-only commits (`dev/DESIGN.md` says what each
edition does). Changes flow one way: core into Plus, never back.

Two homes, one history:

- On the chepe box, Plus is its own repo of this Project:
  `chepe/gnome-automagic-panel-translator-plus` (Project repo name `plus`,
  worktree `../plus`). Its `main` is Plus. The box refuses a session push to
  `refs/heads/plus` ("is not this session's ref") and `chepe-agent land`
  lands only a repo's `main`, so a `plus` branch cannot be landed here.
- On GitHub, Plus will be the branch `plus` of
  `Juan-de-Costa-Rica/gnome-automagic-panel-translator`. Pushing there
  leaves the box: Juan approves first. The push maps Plus-repo `main` to
  GitHub `plus`: `git push github main:refs/heads/plus`.

## Bring core `main` changes into Plus

1. Land the change on core `main` as usual. Shared files (`lib/`,
   `prefs.js`, `indicator.js`, `tools/`, docs) change on core first.
2. In the Plus worktree, merge, never rebase: Plus history stays.

   ```bash
   cd ../plus
   git remote add core ../gnome-automagic-panel-translator   # once
   git fetch core main
   git merge core/main
   chepe-agent land --repo plus
   ```

   If the Plus repo has no `core` remote, fetch from the core Forgejo URL
   (`ssh://git@debian-langosta:2222/chepe/gnome-automagic-panel-translator.git`).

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
4. Before landing, run the smoke test on bluefin for the Plus zip alone and
   with the EGO zip (`tools/smoke-headless.sh PLUS.zip --with EGO.zip`).

## Plus-only commits

`git log --oneline core/main..main` in the Plus repo lists them. Today, oldest first:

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
- Plus: in the Plus repo after merging core `main`, `tools/package.sh` builds
  `automagic-panel-translator-plus@juan-de-costa-rica.v<version>.zip`;
  run both smoke runs, tag `plus-v<version>`, attach the zip to its own
  GitHub release. Never upload Plus to extensions.gnome.org.
- Moving a user from the EGO edition to Plus:
  `tools/migrate-settings-to-plus.sh --dry-run`, then without `--dry-run`
  (from the Plus repo). It saves a backup and prints the undo command.

## Release checklist

The install blocks hold versioned URLs and zip names. Change them with each release, in both files:

- `docs/index.html`: the two install blocks (`#plus`, `#standard`) and the two release page links.
- `README.md`: the two install blocks and the two release page links.
- Check the tags `v<version>` and `plus-v<version>` and the asset names match the URLs.
- Do not link extensions.gnome.org until the extension is approved and its page answers 200.
- After tagging, set each release body from its CHANGELOG section (`gh release edit TAG --notes-file`); GitHub's generated notes hold only a compare link.
- After the push, curl every public URL in both files and expect 200.
