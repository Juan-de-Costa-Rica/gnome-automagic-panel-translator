#!/usr/bin/env bash
# screenshot.sh: save a PNG of the translator popup from a throwaway headless
# GNOME Shell.
#
# Like tools/smoke-headless.sh, it runs gnome-shell --headless on its own
# D-Bus with temp XDG dirs, so the real session and settings are never
# touched. It installs the extension zip and tools/screenshot-helper there,
# enables both, and waits for the helper to write the PNG. The helper drives
# the real popup with a fake DeepL client, so either edition lays itself out
# as it would for a real result; nothing goes over the network.
#
# Usage: tools/screenshot.sh EXTENSION_ZIP OUT.png [UUID]
# UUID defaults to the one in the zip's metadata.json. The state comes from:
#   APT_SHOT_SELECTION  text put in the primary selection ('' = nothing selected)
#   APT_SHOT_RESULT     the fake translation; APT_SHOT_DETECTED its source language (default EN)
#   APT_SHOT_ERROR      makes the fake translation fail with this message;
#                       APT_SHOT_ERROR_STATUS gives it an HTTP status, for example 456
#   APT_SHOT_TRANSLATE  1 clicks "Translate selected text" (CTT Edition; the main product translates on open)
#   APT_SHOT_LANGUAGES  sets available-languages, for example ES,FR,DE
#   APT_SHOT_SCROLL     1 scrolls the result halfway down
#   APT_SHOT_SCHEME     default, prefer-light or prefer-dark: the shell's color scheme
#   APT_SHOT_TEXT_SCALE the text scaling factor, for example 1.5
# Run it on a GNOME desktop where gnome-shell is installed.
# Exit: 0 when the PNG exists, 1 otherwise.
set -u

ZIP=$(readlink -f "$1")
OUT=$(readlink -f "$(dirname "$2")")/$(basename "$2")
UUID=${3:-$(python3 -I -c 'import json, sys, zipfile; print(json.loads(zipfile.ZipFile(sys.argv[1]).read("metadata.json"))["uuid"])' "$ZIP")}
HELPER_DIR=$(cd "$(dirname "$0")" && pwd)/screenshot-helper
HELPER=apt-screenshot-helper@tools.invalid
T=$(mktemp -d /tmp/apt-shot.XXXXXX)
mkdir -p "$T/data/gnome-shell/extensions/$UUID" "$T/data/gnome-shell/extensions/$HELPER" "$T/config" "$T/run" "$T/cache"
chmod 700 "$T/run"
(cd "$T/data/gnome-shell/extensions/$UUID" && unzip -q "$ZIP" && glib-compile-schemas schemas)
cp "$HELPER_DIR"/metadata.json "$HELPER_DIR"/extension.js "$T/data/gnome-shell/extensions/$HELPER/"

export XDG_DATA_HOME="$T/data" XDG_CONFIG_HOME="$T/config" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T/run"
export APT_SHOT_OUT="$T/shot.png" APT_SHOT_UUID="$UUID" APT_SHOT_SCHEME="${APT_SHOT_SCHEME:-}" APT_SHOT_TEXT_SCALE="${APT_SHOT_TEXT_SCALE:-}"
export APT_SHOT_SELECTION="${APT_SHOT_SELECTION:-}" APT_SHOT_RESULT="${APT_SHOT_RESULT:-}" APT_SHOT_DETECTED="${APT_SHOT_DETECTED:-}"
export APT_SHOT_ERROR="${APT_SHOT_ERROR:-}" APT_SHOT_ERROR_STATUS="${APT_SHOT_ERROR_STATUS:-}"
export APT_SHOT_TRANSLATE="${APT_SHOT_TRANSLATE:-}" APT_SHOT_LANGUAGES="${APT_SHOT_LANGUAGES:-}" APT_SHOT_SCROLL="${APT_SHOT_SCROLL:-}"
unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS

dbus-run-session -- bash -c '
  gsettings set org.gnome.shell enabled-extensions "[\"'"$UUID"'\", \"'"$HELPER"'\"]"
  gsettings set org.gnome.shell disable-user-extensions false
  # Bluefin overrides the accent to slate; stock GNOME is blue, which users mostly see.
  gsettings set org.gnome.desktop.interface accent-color blue
  [ -n "$APT_SHOT_SCHEME" ] && gsettings set org.gnome.desktop.interface color-scheme "$APT_SHOT_SCHEME"
  [ -n "$APT_SHOT_TEXT_SCALE" ] && gsettings set org.gnome.desktop.interface text-scaling-factor "$APT_SHOT_TEXT_SCALE"
  gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800 --wayland-display apt-shot >"'"$T"'/shell.log" 2>&1 &
  PID=$!
  for i in $(seq 1 40); do
    [ -e "'"$T"'/shot.png.done" ] || [ -e "'"$T"'/shot.png.failed" ] && break
    sleep 1
  done
  kill $PID; wait $PID 2>/dev/null
'
grep -i -E "apt-shot|JS ERROR" "$T/shell.log" | head -20
if [ -e "$T/shot.png.done" ] && [ -s "$T/shot.png" ]; then
  cp "$T/shot.png" "$OUT" && echo "saved $OUT (work dir $T)"
  exit 0
fi
cat "$T/shot.png.failed" 2>/dev/null
echo "no screenshot; log $T/shell.log"
exit 1
