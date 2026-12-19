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
# headless shell, where the helper types into it with a virtual keyboard
# and screenshots it. Preferences talk to the fake DeepL too: the script
# rewrites the Free endpoint in the throwaway copy of lib/translator.js. Prints the checks, every log line that
# names the extension or a JS error, and the extension state.
#
# The tested extension's uuid comes from the zip's metadata.json, so the same
# script tests either edition. --with OTHER.zip (repeatable) installs and
# enables more extensions next to it, to prove they do not clash; their state
# is printed and must be ACTIVE too. The helper gets the uuid in
# APT_SMOKE_UUID. The CTT Edition (a uuid with "-ctt@") uses tools/smoke-helper;
# any other uuid uses tools/smoke-helper-main when that folder exists (the main
# product's branch), else tools/smoke-helper.
#
# Usage: tools/smoke-headless.sh path/to/extension.zip [--load-only] [--with OTHER.zip]... [seconds]
# Run it on a GNOME desktop where gnome-shell is installed.
# Exit: 0 when every extension is ACTIVE, the log has no JS error and every
# helper check passed; 1 otherwise.
set -u

TOOLS=$(cd "$(dirname "$0")" && pwd)
ZIP=$(readlink -f "$1")
shift
FULL=1
SECS=12
WITH=()
while [ $# -gt 0 ]; do
  case "$1" in
    --load-only) FULL=0 ;;
    --with) [ -f "${2:-}" ] || { echo "--with needs a zip file" >&2; exit 1; }
            WITH+=("$(readlink -f "$2")"); shift ;;
    *) SECS=$1 ;;
  esac
  shift
done

# Print the uuid in a zip's metadata.json.
zip_uuid() {
  python3 -I -c 'import json, sys, zipfile; print(json.loads(zipfile.ZipFile(sys.argv[1]).read("metadata.json"))["uuid"])' "$1"
}

UUID=$(zip_uuid "$ZIP") || exit 1
HELPER=apt-smoke-helper@tools.invalid
HELPER_SRC=$TOOLS/smoke-helper
case "$UUID" in *-ctt@*) ;; *) [ -d "$TOOLS/smoke-helper-main" ] && HELPER_SRC=$TOOLS/smoke-helper-main ;; esac
T=$(mktemp -d /tmp/apt-smoke.XXXXXX)
EXT_DIR="$T/data/gnome-shell/extensions"
mkdir -p "$T/config" "$T/run" "$T/cache"
chmod 700 "$T/run"

# Unpack a zip into its uuid folder and compile its schemas.
install_zip() {
  mkdir -p "$EXT_DIR/$2" && (cd "$EXT_DIR/$2" && unzip -q "$1" && glib-compile-schemas --strict schemas)
}

install_zip "$ZIP" "$UUID" || exit 1
ENABLED="\"$UUID\""
OTHERS=""
for Z in "${WITH[@]}"; do
  U=$(zip_uuid "$Z") || exit 1
  case " $UUID $OTHERS " in *" $U "*) echo "$U given twice" >&2; exit 1 ;; esac
  install_zip "$Z" "$U" || exit 1
  ENABLED="$ENABLED, \"$U\""
  OTHERS="$OTHERS $U"
done
if [ "$FULL" = 1 ]; then
  mkdir -p "$EXT_DIR/$HELPER"
  cp "$HELPER_SRC"/metadata.json "$HELPER_SRC"/extension.js "$EXT_DIR/$HELPER/"
  ENABLED="$ENABLED, \"$HELPER\""
fi
ENABLED="[$ENABLED]"

# Links opened from Preferences go to a stand-in browser that only appends
# the URI to checks.json.uris, so no real browser or profile is touched.
mkdir -p "$T/data/applications"
printf '#!/bin/sh\necho "$1" >> "%s"\n' "$T/checks.json.uris" >"$T/uri-sink.sh"
chmod +x "$T/uri-sink.sh"
printf '[Desktop Entry]\nType=Application\nName=URI sink\nExec=%s %%u\nMimeType=x-scheme-handler/http;x-scheme-handler/https;\nNoDisplay=true\n' \
  "$T/uri-sink.sh" >"$T/data/applications/apt-uri-sink.desktop"
printf '[Default Applications]\nx-scheme-handler/http=apt-uri-sink.desktop\nx-scheme-handler/https=apt-uri-sink.desktop\n' \
  >"$T/config/mimeapps.list"
[ "$FULL" = 1 ] && HELPER_NOTE="with helper $(basename "$HELPER_SRC")" || HELPER_NOTE="load only"
echo "== testing $UUID, $HELPER_NOTE${OTHERS:+, also enabled:$OTHERS}"

export XDG_DATA_HOME="$T/data" XDG_CONFIG_HOME="$T/config" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T/run"
export APT_SMOKE_OUT="$T/checks.json" APT_SMOKE_UUID="$UUID" ENABLED SECS FULL UUID OTHERS T EXT_DIR
unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS

# Everything on the private bus, the prefs app included, logs to session.log.
dbus-run-session -- bash -c '
  gsettings set org.gnome.shell enabled-extensions "$ENABLED"
  gsettings set org.gnome.shell disable-user-extensions false
  # Bluefin overrides the accent to slate; stock GNOME is blue, which users mostly see.
  gsettings set org.gnome.desktop.interface accent-color blue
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
    # The prefs process is a separate gjs process: point its Free endpoint at
    # the fake DeepL the helper keeps running, in this throwaway copy only.
    # The shell side already loaded the module and has its own check that the
    # Free key used the Free endpoint.
    PORT=$(cat "$APT_SMOKE_OUT.port" 2>/dev/null)
    [ -n "$PORT" ] && sed -i "s|^const FREE_API = .*|const FREE_API = '"'"'http://127.0.0.1:$PORT/v2'"'"';|" "$EXT_DIR/$UUID/lib/translator.js"
    dbus-update-activation-environment WAYLAND_DISPLAY=apt-smoke
    WAYLAND_DISPLAY=apt-smoke gnome-extensions prefs "$UUID"
    for i in $(seq 1 90); do [ -e "$APT_SMOKE_OUT.done" ] && break; sleep 1; done
  fi
  for U in $UUID $OTHERS; do
    gdbus call --session --dest org.gnome.Shell.Extensions --object-path /org/gnome/Shell/Extensions \
      --method org.gnome.Shell.Extensions.GetExtensionInfo "$U" >"$T/info-$U.txt" 2>&1
  done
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
for U in $UUID $OTHERS; do
  STATE=$(grep -oE "'state': <[0-9.]+>" "$T/info-$U.txt" | grep -oE "[0-9]+" | head -1)
  grep -oE "'(state|error)': <[^>]*>" "$T/info-$U.txt"
  echo "$U state=$STATE"
  [ "$STATE" = "1" ] || OK=0
done
echo "work=$T"
[ "$OK" = 1 ]
