## What changed and why

<!-- One or two sentences. Link the issue if there is one. -->

## Branch

- [ ] Against `main` (standard edition, must follow the EGO guidelines)
- [ ] Against `plus` (Plus only)

## Checks

- [ ] `npx eslint .` passes
- [ ] Loaded in a throwaway shell with `tools/smoke-headless.sh`, or tested in my own session on GNOME Shell: ____
- [ ] On `main`: nothing new reads the selection or clipboard, or contacts the network, without a user click
- [ ] `disable()` is still synchronous and cleans up everything `enable()` made
- [ ] I did not paste a DeepL key anywhere
