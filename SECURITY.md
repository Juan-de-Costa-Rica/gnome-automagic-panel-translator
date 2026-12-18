# Security policy

## Report a problem

Report security issues in private. Use GitHub's **Report a vulnerability** button on the Security tab of this repo. Do not open a public issue for a security problem.

Say what you found, how to reproduce it, and which edition and GNOME Shell version you used. This is a one-person project. There is no bug bounty and no fixed time to fix.

## What counts

- A way to read or leak the DeepL API key.
- A way to make the extension send text you did not ask it to send, or to send it anywhere but DeepL.
- A way to make the extension read or write the clipboard when it should not.
- Unsafe handling of DeepL replies that could run code in the shell.

## How the key is handled

- The key lives in GNOME Keyring through libsecret, in an entry labelled "DeepL API key (Automagic Panel Translator)". Both editions, Automagic Panel Translator and the CTT Edition, share it.
- The extension sends the key only to `api-free.deepl.com` or `api.deepl.com`, in an `Authorization` header over HTTPS. A key that ends in `:fx` selects the free host.
- The key is not written to dconf or to a file. Versions before 1.4.0 kept a legacy `api-key` setting for migration. Version 1.4.0 removes it.
- If you think a key leaked, revoke it in your DeepL account. Make a new one and paste it into the preferences.

## Supported versions

Only the latest release of each edition gets fixes.
