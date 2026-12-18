# Contributing

Thanks for helping. Bug reports, fixes and translations are welcome.

## Report a bug

Open an issue with the bug template. Include:

- Your GNOME Shell version (`gnome-shell --version`) and the edition (standard or Plus).
- The extension state: `gnome-extensions info automagic-panel-translator@juan-de-costa-rica`.
- Log lines from the time of the failure: `journalctl --user -b -g automagic`.

Never paste your DeepL key. Strip it from any log you share.

## Two branches

- `main` is the standard edition. It must follow the [extensions.gnome.org review guidelines](https://gjs.guide/extensions/review-guidelines/review-guidelines.html). The key rule here: nothing is read from the selection or clipboard, and nothing is sent to DeepL, until the user clicks a control or presses a shortcut whose label says so.
- `plus` is `main` plus a short stack of commits for features that rule out EGO. `main` merges into `plus`. Never the other way.

Send fixes for shared code to `main`. Send Plus-only features to `plus`. If you are not sure, ask in the issue first.

## Make a change

1. Fork the repo and branch from `main` (or `plus`).
2. Keep changes small. One idea per pull request.
3. Run `npx eslint .` (see the README). The CI job runs the same check.
4. Test in a throwaway shell: `tools/package.sh && tools/smoke-headless.sh dist/*.zip`. It needs GNOME Shell installed and never touches your session.
5. Open a pull request. Fill in the template.

## Code rules

- GJS, ES modules, 4-space indent, single quotes, semicolons (the ESLint config enforces these).
- Support GNOME Shell 48 to 51 with one code base. Use only APIs that exist in 48.
- `disable()` must be synchronous. Destroy every object and cancel every request you create in `enable()`.
- Do not create objects at module scope.
- Do not add a network call or a clipboard access on `main` without a user click. Say what the control does in its label.
- No telemetry, no new network hosts.
- Keep user-visible strings in `_()` for translation.

## License

By contributing you agree that your work is licensed under GPL-2.0-or-later, like the rest of the project.
