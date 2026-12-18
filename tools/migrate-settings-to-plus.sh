#!/usr/bin/env bash
# migrate-settings-to-plus.sh: copy the EGO edition's settings into Plus.
#
# Reads the EGO edition's dconf path with `dconf dump`, keeps only the keys
# the Plus schema knows (read from schemas/ next to this script), maps the
# two renamed keys (translate-shortcut to plus-translate-shortcut,
# auto-copy-to-primary to auto-copy-to-main) and loads the result into the
# Plus path with `dconf load`. An empty EGO shortcut is not copied, so Plus
# keeps Super+T. Before loading it saves the Plus path's current values to a
# backup file and prints the command that restores them. The DeepL key
# needs no migration: both editions read the same keyring item.
#
# Usage: tools/migrate-settings-to-plus.sh [--dry-run] [--from-file DUMP]
#   --dry-run         print what would be loaded, change nothing
#   --from-file DUMP  read a saved `dconf dump` instead of the live path
# Exit: 0 on success or dry run, 1 when the schema is missing or dconf fails.
set -euo pipefail

EGO_PATH=/org/gnome/shell/extensions/automagic-panel-translator/
PLUS_PATH=/org/gnome/shell/extensions/automagic-panel-translator-plus/
SCHEMA=$(cd "$(dirname "$0")/.." && pwd)/schemas/org.gnome.shell.extensions.automagic-panel-translator-plus.gschema.xml
DRY=0
FROM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --from-file) FROM=$2; shift ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
  shift
done
[ -f "$SCHEMA" ] || { echo "missing $SCHEMA" >&2; exit 1; }

if [ -n "$FROM" ]; then DUMP=$(cat "$FROM"); else DUMP=$(dconf dump "$EGO_PATH"); fi

LOAD=$(printf '%s\n' "$DUMP" | python3 -I -c '
import sys, xml.etree.ElementTree as ET
known = {k.get("name") for k in ET.parse(sys.argv[1]).getroot().iter("key")}
renamed = {"translate-shortcut": "plus-translate-shortcut", "auto-copy-to-primary": "auto-copy-to-main"}
section, out = None, []
for line in sys.stdin.read().splitlines():
    line = line.strip()
    if line.startswith("["):
        section = line
        continue
    if section != "[/]" or "=" not in line:
        continue
    key, value = line.split("=", 1)
    key = renamed.get(key, key)
    if key not in known:
        print(f"skip {key} (Plus has no such key)", file=sys.stderr)
        continue
    if key == "plus-translate-shortcut" and value.strip() in ("[]", "@as []"):
        print("skip empty shortcut (Plus keeps its default)", file=sys.stderr)
        continue
    out.append(f"{key}={value}")
if out:
    print("[/]")
    print("\n".join(out))
' "$SCHEMA")

if [ -z "$LOAD" ]; then
  echo "Nothing to copy from $EGO_PATH."
  exit 0
fi
echo "== will load into $PLUS_PATH"
printf '%s\n' "$LOAD"
if [ "$DRY" = 1 ]; then
  echo "== dry run: nothing changed"
  exit 0
fi

BACKUP_DIR=${XDG_STATE_HOME:-$HOME/.local/state}/automagic-panel-translator-plus
mkdir -p "$BACKUP_DIR"
BACKUP=$BACKUP_DIR/dconf-before-migrate-$(date +%Y%m%d-%H%M%S).ini
dconf dump "$PLUS_PATH" >"$BACKUP"
printf '%s\n' "$LOAD" | dconf load "$PLUS_PATH"
echo "== loaded. Backup of the previous Plus values: $BACKUP"
echo "To undo: dconf reset -f $PLUS_PATH && dconf load $PLUS_PATH < $BACKUP"
