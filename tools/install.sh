#!/usr/bin/env bash
# install.sh: build the zip and install it for the current user.
#
# Runs tools/package.sh into a temp dir, then `gnome-extensions install
# --force`. GNOME Shell loads the new code only after you log out and in.
#
# Usage: tools/install.sh
# Exit: non-zero when packaging or installing fails.
set -euo pipefail

TMP=$(mktemp -d)
trap 'rm -r "$TMP"' EXIT
ZIP=$("$(dirname "$0")/package.sh" "$TMP" | tail -n 1)
gnome-extensions install --force "$ZIP"
echo "Installed $(basename "$ZIP"). Log out and back in, then run:"
echo "  gnome-extensions enable automagic-panel-translator@juan-de-costa-rica"
