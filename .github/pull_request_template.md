## What changed and why

<!-- One or two sentences. Link the issue if there is one. -->

## Branch

- [ ] Against `ctt` (CTT Edition and code both editions share; must follow the EGO guidelines)
- [ ] Against `main` (main edition only)

## Checks

- [ ] `npx eslint .` passes
- [ ] Loaded in a throwaway shell with `tools/smoke-headless.sh`, or tested in my own session on GNOME Shell: ____
- [ ] On `ctt`: nothing new reads the selection or clipboard, or contacts the network, without a user click
- [ ] `disable()` is still synchronous and cleans up everything `enable()` made
- [ ] I did not paste a DeepL key anywhere
