#!/usr/bin/env bash
# smoke-headless.sh: load one extension zip in a throwaway headless GNOME Shell.
#
# Runs gnome-shell --headless on its own D-Bus, with a temp XDG_DATA_HOME,
# XDG_CONFIG_HOME and runtime dir, so the user's real session, settings,
# keyring and installed extensions are never touched. It enables the given
# extension and, unless --load-only, the test helper in tools/smoke-helper,
# which drives the popup against a local fake DeepL and a private secret
# service (oo7-daemon or gnome-keyring-daemon, HOME in the temp dir), checks each step,
# then waits while this script opens the preferences window inside the
# headless shell and screenshots it. Prints the checks, every log line that
# names the extension or a JS error, and the extension state.
#
# Usage: tools/smoke-headless.sh path/to/extension.zip [--load-only] [seconds]
# Run it where gnome-shell is installed (bluefin), not on the chepe box.
# Exit: 0 when the extension is ACTIVE, the log has no JS error and every
# helper check passed; 1 otherwise.
set -u

ZIP=$(readlink -f "$1")
shift
FULL=1
if [ "${1:-}" = "--load-only" ]; then FULL=0; shift; fi
SECS=${1:-12}
UUID=automagic-panel-translator@juan-de-costa-rica
HELPER=apt-smoke-helper@tools.invalid
HELPER_SRC=$(cd "$(dirname "$0")" && pwd)/smoke-helper
T=$(mktemp -d /tmp/apt-smoke.XXXXXX)
EXT_DIR="$T/data/gnome-shell/extensions"
mkdir -p "$EXT_DIR/$UUID" "$T/config" "$T/run" "$T/cache"
chmod 700 "$T/run"
(cd "$EXT_DIR/$UUID" && unzip -q "$ZIP" && glib-compile-schemas --strict schemas) || exit 1
ENABLED="[\"$UUID\"]"
if [ "$FULL" = 1 ]; then
  mkdir -p "$EXT_DIR/$HELPER"
  cp "$HELPER_SRC"/metadata.json "$HELPER_SRC"/extension.js "$EXT_DIR/$HELPER/"
  ENABLED="[\"$UUID\", \"$HELPER\"]"
fi

export XDG_DATA_HOME="$T/data" XDG_CONFIG_HOME="$T/config" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T/run"
export APT_SMOKE_OUT="$T/checks.json" ENABLED SECS FULL UUID T
unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS

# Everything on the private bus, the prefs app included, logs to session.log.
dbus-run-session -- bash -c '
  gsettings set org.gnome.shell enabled-extensions "$ENABLED"
  gsettings set org.gnome.shell disable-user-extensions false
  gsettings set org.gnome.shell welcome-dialog-last-shown-version "999"
  # A private secret service with an unlocked login keyring, for the key tests.
  mkdir -p "$T/home"
  if [ -x /usr/libexec/oo7-daemon ]; then
    printf smoke | HOME="$T/home" /usr/libexec/oo7-daemon --login >"$T/secrets.log" 2>&1 &
  elif command -v gnome-keyring-daemon >/dev/null; then
    printf smoke | HOME="$T/home" gnome-keyring-daemon --unlock --components=secrets >"$T/secrets.log" 2>&1
  fi
  gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800 --wayland-display apt-smoke >"$T/shell.log" 2>&1 &
  PID=$!
  sleep "$SECS"
  if [ "$FULL" = 1 ]; then
    for i in $(seq 1 60); do [ -e "$APT_SMOKE_OUT.ui-done" ] || [ -e "$APT_SMOKE_OUT.done" ] && break; sleep 1; done
    dbus-update-activation-environment WAYLAND_DISPLAY=apt-smoke
    WAYLAND_DISPLAY=apt-smoke gnome-extensions prefs "$UUID"
    for i in $(seq 1 40); do [ -e "$APT_SMOKE_OUT.done" ] && break; sleep 1; done
  fi
  gdbus call --session --dest org.gnome.Shell.Extensions --object-path /org/gnome/Shell/Extensions \
    --method org.gnome.Shell.Extensions.GetExtensionInfo "$UUID" >"$T/info.txt" 2>&1
  kill $PID; wait $PID 2>/dev/null
' >"$T/session.log" 2>&1

OK=1
if [ "$FULL" = 1 ]; then
  echo "== helper checks"
  if [ -s "$APT_SMOKE_OUT" ]; then
    python3 -I -c '
import json, sys
checks = json.load(open(sys.argv[1]))
for c in checks:
    print(("PASS " if c["pass"] else "FAIL ") + c["name"] + ("  [" + c["detail"][:160] + "]" if c["detail"] and not c["pass"] else ""))
passed = sum(c["pass"] for c in checks)
print(f"{passed}/{len(checks)} passed")
sys.exit(0 if checks and all(c["pass"] for c in checks) else 1)
' "$APT_SMOKE_OUT" || OK=0
  else
    echo "no checks written"; OK=0
  fi
fi
echo "== log lines about the extension or JS errors"
grep -h -i -E "automagic|apt-smoke: FAIL|JS ERROR|JS WARNING|TypeError|SyntaxError|ReferenceError|Gjs-CRITICAL" "$T/shell.log" "$T/session.log" | grep -v "apt-smoke: PASS" | head -40
if grep -q -E "JS ERROR|TypeError|SyntaxError|ReferenceError|Gjs-CRITICAL" "$T/shell.log" "$T/session.log"; then OK=0; fi
echo "== extension info"
# state 1 is ACTIVE (ENABLED on older shells); 3 ERROR, 4 OUT_OF_DATE.
STATE=$(grep -oE "'state': <[0-9.]+>" "$T/info.txt" | grep -oE "[0-9]+" | head -1)
grep -oE "'(state|error)': <[^>]*>" "$T/info.txt"
echo "state=$STATE work=$T"
[ "$STATE" = "1" ] || OK=0
[ "$OK" = 1 ]
