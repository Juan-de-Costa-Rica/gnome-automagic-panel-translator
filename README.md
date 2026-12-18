# Automagic Panel Translator

Select text, click the GNOME panel icon, read the DeepL translation.

> **You are on the `plus` branch: Automagic Panel Translator Plus.** This edition reads your text selection and sends it to DeepL as soon as you open its menu or press its shortcut (Super+T by default), with no extra click. It can also copy results to the clipboard at once, fall back to the clipboard when nothing is selected, and translate again when you change the language. Preferences, group **Automatic actions**, turns each of these on or off. Moving from the standard edition? `tools/migrate-settings-to-plus.sh` copies your settings; your DeepL key is shared already.

[![License: GPL-2.0-or-later](https://img.shields.io/badge/license-GPL--2.0--or--later-green)](LICENSE)
[![GNOME Shell 48 to 51](https://img.shields.io/badge/GNOME%20Shell-48%20to%2051-blue)](https://www.gnome.org/)

**Site:** <https://juan-de-costa-rica.github.io/gnome-automagic-panel-translator/>

![The Plus edition popup in GNOME Shell 51, with demo text](docs/popup.png)

The extension picks the direction for you. Text in another language goes to your main language. Text in your main language goes to the secondary language you choose. It uses your own DeepL API key and keeps it in GNOME Keyring.

## Two editions

| | Plus (branch `plus`) | Standard (branch `main`) |
|---|---|---|
| Status | **Available now**, GitHub zip | Coming to extensions.gnome.org (not approved yet). GitHub zip meanwhile |
| ID | `automagic-panel-translator-plus@juan-de-costa-rica` | `automagic-panel-translator@juan-de-costa-rica` |
| Release tags | `plus-v1.4.1` | `v1.4.1` |
| Open the popup | Reads the selection and translates at once | Shows a "Translate selected text" button. Reads nothing |
| Shortcut | Super+T | None until you set one |
| Copy | "Copy to clipboard" button, plus auto-copy per direction (replaces the clipboard; secondary language on by default, main language off) | "Copy to clipboard" button |
| Clipboard fallback | Optional, off by default | No |
| Style notes | Yes | Yes |

Plus is the full edition. It does things the extensions.gnome.org rules do not allow, so it is distributed from GitHub only. The standard edition follows those rules: it reads your selection and contacts DeepL only after you click a control that says so, or press a shortcut you set. The two use different IDs and settings, so installing one never overwrites the other. They can run together without clashing (separate settings and shortcuts, one shared key), but you would see two panel icons, so enable one. Both share one DeepL key.

Coming from the standard edition? The `plus` branch has `tools/migrate-settings-to-plus.sh` for the move.

## Style notes

Each language can have one short note, up to 300 characters, for example "Costa Rican Spanish, casual but professional". The extension sends it to DeepL as custom instructions with every translation into that language. One more note, **All languages**, goes with every translation whatever the language, for a tone such as "casual, never stiff"; it is sent first. Set the notes in the **Style notes** group in preferences. If DeepL refuses a note, the extension translates again without it and says so.

## Install

You need GNOME Shell 48, 49, 50 or 51, and a DeepL API key (see below).

**From GNOME Extensions:** the standard edition is coming; no version is approved yet. Use a release zip until it is.

**From a release zip (both editions are available now):** copy the block for your edition. Step 1 downloads and installs the zip. Log out and back in (Wayland) so GNOME Shell finds the new extension. Step 2 enables it and opens Preferences. Then paste your DeepL key in Preferences.

Plus ([release page](https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/releases/tag/plus-v1.4.1)):

```bash
curl -LO https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/releases/download/plus-v1.4.1/automagic-panel-translator-plus@juan-de-costa-rica.v1.4.1.zip
gnome-extensions install --force automagic-panel-translator-plus@juan-de-costa-rica.v1.4.1.zip
```

Log out and back in (Wayland). Then copy this:

```bash
gnome-extensions enable automagic-panel-translator-plus@juan-de-costa-rica
gnome-extensions prefs automagic-panel-translator-plus@juan-de-costa-rica
# paste your DeepL key in the window that opens
```

Standard ([release page](https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/releases/tag/v1.4.1)):

```bash
curl -LO https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/releases/download/v1.4.1/automagic-panel-translator@juan-de-costa-rica.v1.4.1.zip
gnome-extensions install --force automagic-panel-translator@juan-de-costa-rica.v1.4.1.zip
```

Log out and back in (Wayland). Then copy this:

```bash
gnome-extensions enable automagic-panel-translator@juan-de-costa-rica
gnome-extensions prefs automagic-panel-translator@juan-de-costa-rica
# paste your DeepL key in the window that opens
```

## DeepL key

1. Make a DeepL API account at <https://www.deepl.com/pro-api>. The Free plan gives 500,000 characters a month.
2. Open the preferences (`gnome-extensions prefs <ID>`, or the gear in the popup).
3. Paste the key into **DeepL API key**.

A key that ends in `:fx` uses the Free endpoint (`api-free.deepl.com`). Any other key uses the Pro endpoint (`api.deepl.com`).

## Privacy

- **Read:** the selected text (the primary selection), when you ask for a translation. Plus can also read the clipboard when nothing is selected, if you turn that on.
- **Sent:** the text, the target language, the formality and your style notes (the one for all languages and the one for that language) to DeepL over HTTPS. The usage check in preferences asks DeepL for your character count when you click **Check usage**. Nothing else leaves your machine.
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

Run `git checkout plus` first to build the Plus edition. Lint with ESLint and the GNOME rules in `eslint.config.mjs` (`eslint-config-gnome` is not on npm, so install it from GNOME's GitLab):

```bash
npm install --no-save eslint@9.39.5 @eslint/config-helpers@0.7.0 \
  "git+https://gitlab.gnome.org/World/javascript/eslint-config-gnome.git#c479d059e8d9ea99c3b53c2ea43abf7fdb05eb51"
npx eslint .
```

`tools/smoke-headless.sh ZIP` loads a zip in a throwaway headless GNOME Shell and exits 0 when the shell reports the extension active. It never touches your session or settings.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Report bugs on the [issue tracker](https://github.com/Juan-de-Costa-Rica/gnome-automagic-panel-translator/issues). Report security problems as described in [SECURITY.md](SECURITY.md).

## License

[GPL-2.0-or-later](LICENSE). `lib/keyring.js` is based on code from gsconnect by Andy Holmes, also GPL-2.0-or-later.
