#!/usr/bin/env bash
# migrate-settings.sh: copy your old Plus settings into Automagic Panel Translator 1.5.
#
# Until 1.4.x this edition was "Automagic Panel Translator Plus", with its
# settings under /org/gnome/shell/extensions/automagic-panel-translator-plus/.
# Since 1.5.0 it uses /org/gnome/shell/extensions/automagic-panel-translator/.
# This script makes every setting the schema knows (read from schemas/ next to
# this script) in the new path equal to its value in the old Plus path: a key
# set in Plus is copied, with plus-translate-shortcut renamed to
# translate-shortcut; a known key not set in Plus is reset to its default, as
# Plus had it. Keys the schema does not know, such as leftovers from older
# versions, are left alone. Nothing changes when the Plus path is empty.
# Before it changes anything it saves the new path's values to a backup file
# and prints the command that restores them. The DeepL key needs no
# migration: every edition reads the same keyring entry.
#
# Usage: tools/migrate-settings.sh [--dry-run] [--from-file DUMP]
#   --dry-run         print what would change, change nothing
#   --from-file DUMP  read a saved `dconf dump` of the Plus path instead of the live one
# Exit: 0 on success or dry run, 1 when the schema is missing or dconf fails.
set -euo pipefail

OLD_PATH=/org/gnome/shell/extensions/automagic-panel-translator-plus/
NEW_PATH=/org/gnome/shell/extensions/automagic-panel-translator/
SCHEMA=$(cd "$(dirname "$0")/.." && pwd)/schemas/org.gnome.shell.extensions.automagic-panel-translator.gschema.xml
DRY=0
FROM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --from-file) FROM=${2:?--from-file needs a file}; shift ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
  shift
done
[ -f "$SCHEMA" ] || { echo "missing $SCHEMA" >&2; exit 1; }

if [ -n "$FROM" ]; then DUMP=$(cat "$FROM"); else DUMP=$(dconf dump "$OLD_PATH"); fi

# Prints "load KEY=VALUE" and "reset KEY" lines; notes go to stderr.
PLAN=$(printf '%s\n' "$DUMP" | python3 -I -c '
import sys, xml.etree.ElementTree as ET
known = [k.get("name") for k in ET.parse(sys.argv[1]).getroot().iter("key")]
renamed = {"plus-translate-shortcut": "translate-shortcut"}
section, found = None, {}
for line in sys.stdin.read().splitlines():
    line = line.strip()
    if line.startswith("["):
        section = line
        continue
    if section != "[/]" or "=" not in line:
        continue
    key, value = line.split("=", 1)
    key = renamed.get(key, key)
    if key in known:
        found[key] = value
    else:
        print(f"skip {key}: this edition has no such setting", file=sys.stderr)
if found:
    for key in known:
        print(f"load {key}={found[key]}" if key in found else f"reset {key}")
' "$SCHEMA")

if [ -z "$PLAN" ]; then
  echo "No setting this edition knows was found in $OLD_PATH. Nothing changed."
  exit 0
fi
LOAD=$(printf '%s\n' "$PLAN" | sed -n 's/^load //p')
RESET=$(printf '%s\n' "$PLAN" | sed -n 's/^reset //p')
echo "== will set in $NEW_PATH"
printf '%s\n' "$LOAD"
if [ -n "$RESET" ]; then
  echo "== will reset to the default (not set in Plus)"
  printf '%s\n' "$RESET"
fi
if [ "$DRY" = 1 ]; then
  echo "== dry run: nothing changed"
  exit 0
fi

BACKUP_DIR=${XDG_STATE_HOME:-$HOME/.local/state}/automagic-panel-translator
mkdir -p "$BACKUP_DIR"
BACKUP=$BACKUP_DIR/dconf-before-migrate-$(date +%Y%m%d-%H%M%S).ini
dconf dump "$NEW_PATH" >"$BACKUP"
# Say how to undo before changing anything, so a failure halfway still shows it.
echo "== backup of the previous values: $BACKUP"
echo "To undo: dconf reset -f $NEW_PATH && dconf load $NEW_PATH < $(printf '%q' "$BACKUP")"
{ echo "[/]"; printf '%s\n' "$LOAD"; } | dconf load "$NEW_PATH"
for KEY in $RESET; do dconf reset "$NEW_PATH$KEY"; done
echo "== done."
echo "The Plus settings in $OLD_PATH are untouched."
