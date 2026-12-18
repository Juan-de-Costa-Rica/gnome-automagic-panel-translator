#!/usr/bin/env bash
# smoke-headless.sh: load one extension zip in a throwaway headless GNOME Shell.
#
# Runs gnome-shell --headless on its own D-Bus, with a temp XDG_DATA_HOME,
# XDG_CONFIG_HOME and runtime dir, so the user's real session, settings and
# installed extensions are never touched. Enables only the given extension,
# lets the shell run for a few seconds, then prints every log line that names
# the extension or a JS error, and the extension state the shell reports.
#
# Usage: tools/smoke-headless.sh path/to/extension.zip [seconds]
# Exit: 0 when the shell reports the extension ACTIVE, 1 otherwise.
set -u

ZIP=$(readlink -f "$1")
SECS=${2:-12}
UUID=automagic-panel-translator@juan-de-costa-rica
T=$(mktemp -d /tmp/apt-smoke.XXXXXX)
mkdir -p "$T/data/gnome-shell/extensions/$UUID" "$T/config" "$T/run" "$T/cache"
chmod 700 "$T/run"
(cd "$T/data/gnome-shell/extensions/$UUID" && unzip -q "$ZIP" && glib-compile-schemas schemas)

export XDG_DATA_HOME="$T/data" XDG_CONFIG_HOME="$T/config" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T/run"
unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS

dbus-run-session -- bash -c '
  gsettings set org.gnome.shell enabled-extensions "[\"'"$UUID"'\"]"
  gsettings set org.gnome.shell disable-user-extensions false
  gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800 --wayland-display apt-smoke >"'"$T"'/shell.log" 2>&1 &
  PID=$!
  sleep '"$SECS"'
  gdbus call --session --dest org.gnome.Shell.Extensions --object-path /org/gnome/Shell/Extensions \
    --method org.gnome.Shell.Extensions.GetExtensionInfo "'"$UUID"'" >"'"$T"'/info.txt" 2>&1
  kill $PID; wait $PID 2>/dev/null
'
echo "== log lines about the extension or JS errors"
grep -i -E "automagic|JS ERROR|JS WARNING|TypeError|SyntaxError|ReferenceError" "$T/shell.log" | head -40
echo "== extension info"
# state 1 is ACTIVE (ENABLED on older shells); 3 ERROR, 4 OUT_OF_DATE.
STATE=$(grep -oE "'state': <[0-9.]+>" "$T/info.txt" | grep -oE "[0-9]+" | head -1)
grep -oE "'(state|error)': <[^>]*>" "$T/info.txt"
echo "state=$STATE log=$T/shell.log"
[ "$STATE" = "1" ]
