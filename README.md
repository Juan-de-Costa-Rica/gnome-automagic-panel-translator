# Automagic Panel Translator

Select text, click the GNOME panel icon, read the DeepL translation.

[![License: GPL-2.0-or-later](https://img.shields.io/badge/license-GPL--2.0--or--later-green)](LICENSE)
[![GNOME Shell 48 to 51](https://img.shields.io/badge/GNOME%20Shell-48%20to%2051-blue)](https://www.gnome.org/)

**Site:** <https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/>

The extension picks the direction for you. Text in another language goes to your main language. Text in your main language goes to the secondary language you choose. It uses your own DeepL API key and keeps it in GNOME Keyring.

## Two editions

| | Standard (branch `main`) | Plus (branch `plus`) |
|---|---|---|
| Where | [extensions.gnome.org](https://extensions.gnome.org/extension/8709/automagic-panel-translator/) (not approved yet) and GitHub | GitHub only |
| ID | `automagic-panel-translator@juan-de-costa-rica` | `automagic-panel-translator-plus@juan-de-costa-rica` |
| Release tags | `v1.4.0` | `plus-v1.4.0` |
| Open the popup | Shows a "Translate selected text" button. Reads nothing. | Reads the selection and translates at once. |
| Shortcut | None until you set one | Super+T |
| Copy | "Copy to clipboard" button | The button, plus auto-copy per direction |
| Clipboard fallback | No | Optional, off by default |

The standard edition follows the extensions.gnome.org rules: it reads your selection and contacts DeepL only after you click a control that says so, or press a shortcut you set. Plus does more on its own, which those rules do not allow. The two use different IDs and settings, so installing one never overwrites the other. Enable only one at a time. Both share one DeepL key.

## Install

You need GNOME Shell 48, 49, 50 or 51, and a DeepL API key (see below).

**From GNOME Extensions:** no version is approved yet. Use a release zip until it is.

**From a release zip:** download the zip for your edition from the [releases page](https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/releases), then:

```bash
gnome-extensions install --force automagic-panel-translator@juan-de-costa-rica.v1.4.0.zip
gnome-extensions enable automagic-panel-translator@juan-de-costa-rica
```

For Plus, use `automagic-panel-translator-plus@juan-de-costa-rica.v1.4.0.zip` and the `-plus` ID. On Wayland, log out and back in before you enable it, so GNOME Shell finds the new extension.

## DeepL key

1. Make a DeepL API account at <https://www.deepl.com/pro-api>. The Free plan gives 500,000 characters a month.
2. Open the preferences (`gnome-extensions prefs <ID>`, or the gear in the popup).
3. Paste the key into **DeepL API key**.

A key that ends in `:fx` uses the Free endpoint (`api-free.deepl.com`). Any other key uses the Pro endpoint (`api.deepl.com`).

## Privacy

- **Read:** the selected text (the primary selection), when you ask for a translation. Plus can also read the clipboard when nothing is selected, if you turn that on.
- **Sent:** the text, the target language and the formality to DeepL over HTTPS. The usage check in preferences asks DeepL for your character count when you click **Check usage**. Nothing else leaves your machine.
- **Written:** the clipboard, when you click **Copy to clipboard** (Plus can also auto-copy). Settings go to dconf.
- **Key:** stored in GNOME Keyring through libsecret. Never in dconf or in a file.
- No analytics, no telemetry, no update checks.

## Build from source

You need only `python3`.

```bash
git clone https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator.git
cd gnome-automagic-panel-translator
tools/package.sh          # writes dist/automagic-panel-translator@juan-de-costa-rica.v<version>.zip
gnome-extensions install --force dist/*.zip
```

Use `git checkout plus` first for the Plus edition. Lint with ESLint and the config in `eslint.config.mjs`:

```bash
npm install --no-save eslint@10.17.0 @eslint/js@10.0.1
npx eslint .
```

`tools/smoke-headless.sh ZIP` loads a zip in a throwaway headless GNOME Shell and exits 0 when the shell reports the extension active. It never touches your session or settings.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Report bugs on the [issue tracker](https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/issues). Report security problems as described in [SECURITY.md](SECURITY.md).

## License

[GPL-2.0-or-later](LICENSE). `lib/keyring.js` is based on code from gsconnect by Andy Holmes, also GPL-2.0-or-later.
