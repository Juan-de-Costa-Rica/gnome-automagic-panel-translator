#!/usr/bin/env bash
# package.sh: build the extensions.gnome.org zip of this branch.
#
# Puts the runtime files at the zip root: metadata.json, the JS modules,
# stylesheet.css, icons/*.svg, the schema XML and LICENSE. Never ships
# gschemas.compiled (GNOME 45+ compiles schemas on install), dev docs or
# tools. Needs only python3, no zip binary. Checks the result before it
# reports success.
#
# Usage: tools/package.sh [OUT_DIR]     (default OUT_DIR: dist/)
# Output: OUT_DIR/<uuid>.v<version-name>.zip, path printed on the last line.
# Exit: 0 on success, 1 when a file is missing or a check fails.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT_DIR=${1:-$ROOT/dist}
mkdir -p "$OUT_DIR"
OUT_DIR=$(cd "$OUT_DIR" && pwd)

python3 -I - "$ROOT" "$OUT_DIR" <<'PY'
import json, pathlib, sys, zipfile

root, out_dir = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
meta = json.loads((root / 'metadata.json').read_text())
files = ['metadata.json', 'extension.js', 'indicator.js', 'prefs.js', 'stylesheet.css', 'LICENSE']
files += sorted(str(p.relative_to(root)) for p in (root / 'lib').glob('*.js'))
files += sorted(str(p.relative_to(root)) for p in (root / 'icons').glob('*.svg'))
files += [f"schemas/{meta['settings-schema']}.gschema.xml"]

missing = [f for f in files if not (root / f).is_file()]
if missing:
    sys.exit(f'missing: {missing}')
for key in ('uuid', 'name', 'description', 'shell-version', 'settings-schema', 'version-name'):
    if key not in meta:
        sys.exit(f'metadata.json lacks {key}')

zip_path = out_dir / f"{meta['uuid']}.v{meta['version-name']}.zip"
# A fixed timestamp and mode make the zip depend only on file contents, so
# the same tree always gives the same sha256.
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for f in files:
        info = zipfile.ZipInfo(f, date_time=(1980, 1, 1, 0, 0, 0))
        info.external_attr = 0o644 << 16
        info.compress_type = zipfile.ZIP_DEFLATED
        zf.writestr(info, (root / f).read_bytes())

with zipfile.ZipFile(zip_path) as zf:
    names = zf.namelist()
assert names == files, names
assert not any(n.endswith('gschemas.compiled') for n in names)
print('\n'.join(f'  {n}' for n in names))
print(zip_path)
PY
