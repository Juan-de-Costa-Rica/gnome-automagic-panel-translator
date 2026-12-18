#!/usr/bin/env bash
# smoke-versions.sh: run tools/smoke-headless.sh on older GNOME Shell versions.
#
# For each requested version it builds a small podman image (distro packages
# only, labelled apt-smoke=1), runs the unchanged smoke test inside a --rm
# container against the given extension zip, and prints the real
# `gnome-shell --version`, the smoke output and the exit code. Nothing is
# installed on the host and nothing of the user's session is touched: the
# container has its own /tmp, D-Bus, keyring and headless shell.
#
# Usage: tools/smoke-versions.sh [--clean] ZIP [VERSION...]
#   VERSION is 48, 49 or 50 (default: all three). The image for each is in
#   IMAGE below; the real shell version is printed so a wrong pick shows.
#   --clean (no ZIP needed) removes every image this script built (label
#   apt-smoke=1, untagged ones included) and lists what is left. The pulled
#   base images (debian, fedora) are not labelled: remove them by hand only
#   if you did not have them before.
# Set APT_SMOKE_DUMP=1 to print the shell, session and secret-service logs of a
# failing run. Set APT_SMOKE_SAVE=DIR to copy each run's screenshots to
# DIR/<version>/ on the host. Run it where podman is (bluefin), with this tools/ directory beside it.
# Exit: 0 when every requested version passed, 1 otherwise.
set -u

HERE=$(cd "$(dirname "$0")" && pwd)

# version -> base image, and the family that picks the package manager.
declare -A IMAGE=([48]=debian:trixie [49]=fedora:43 [50]=fedora:44)
declare -A FAMILY=([48]=deb [49]=rpm [50]=rpm)

# Packages the headless shell, the prefs window and the smoke script need.
DEB_PKGS="gnome-shell gnome-shell-common mutter-common dbus dbus-bin dbus-daemon gnome-keyring libglib2.0-bin unzip python3 libgl1-mesa-dri libgles2 gir1.2-adw-1 gir1.2-gtk-4.0 gir1.2-secret-1 adwaita-icon-theme procps"
RPM_PKGS="gnome-shell mesa-dri-drivers dbus-daemon dbus-tools gnome-keyring glib2 unzip python3 libadwaita libsecret procps-ng adwaita-icon-theme"

if [ "${1:-}" = "--clean" ]; then
  podman images --filter label=apt-smoke=1 --format '{{.ID}} {{.Repository}}:{{.Tag}}'
  IDS=$(podman images -q --filter label=apt-smoke=1)
  [ -n "$IDS" ] && podman rmi $IDS 2>&1
  echo "== images left"; podman images
  exit 0
fi

[ $# -ge 1 ] || { echo "usage: $0 [--clean] ZIP [48|49|50...]" >&2; exit 2; }
ZIP=$(readlink -f "$1")
[ -f "$ZIP" ] || { echo "no such zip: $1" >&2; exit 2; }
shift
VERSIONS=("$@")
[ ${#VERSIONS[@]} -eq 0 ] && VERSIONS=(48 49 50)
for v in "${VERSIONS[@]}"; do
  [ -n "${IMAGE[$v]:-}" ] || { echo "unknown version: $v (use 48, 49 or 50)" >&2; exit 2; }
done

build() { # version
  local v=$1 d
  d=$(mktemp -d /tmp/apt-versions-build.XXXXXX)
  if [ "${FAMILY[$v]}" = deb ]; then
    cat >"$d/Containerfile" <<EOC
FROM ${IMAGE[$v]}
LABEL apt-smoke=1
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends $DEB_PKGS && rm -rf /var/lib/apt/lists/*
EOC
  else
    cat >"$d/Containerfile" <<EOC
FROM ${IMAGE[$v]}
LABEL apt-smoke=1
RUN dnf install -y --setopt=install_weak_deps=False $RPM_PKGS && dnf clean all
EOC
  fi
  podman build -q -t "apt-smoke:$v" "$d" >/dev/null
  local rc=$?
  rm -rf "$d"
  return $rc
}

FAILED=0
for v in "${VERSIONS[@]}"; do
  echo "######## GNOME $v (${IMAGE[$v]})"
  if ! build "$v"; then echo "BUILD FAILED"; FAILED=1; continue; fi
  SAVE=()
  if [ -n "${APT_SMOKE_SAVE:-}" ]; then
    mkdir -p "$APT_SMOKE_SAVE/$v" && SAVE=(-v "$(readlink -f "$APT_SMOKE_SAVE/$v")":/work/save)
  fi
  podman run --rm --security-opt label=disable --cap-add=IPC_LOCK -e APT_SMOKE_DUMP \
    -v "$HERE":/work/tools:ro -v "$ZIP":/work/ext.zip:ro "${SAVE[@]}" \
    "apt-smoke:$v" bash -c '
      echo "gnome-shell: $(gnome-shell --version)"
      # No logind in a container. The shell picks its systemd login manager
      # when /run/systemd/seats exists and then dies connecting to the
      # system bus; without it the shell uses its dummy login manager.
      mv /run/systemd/seats /run/systemd/seats.off 2>/dev/null
      # The shell also opens the system bus (end-session dialog, accounts).
      mkdir -p /run/dbus && dbus-daemon --system --fork
      bash /work/tools/smoke-headless.sh /work/ext.zip
      rc=$?
      [ -d /work/save ] && cp /tmp/apt-smoke.*/*.png /work/save/ 2>/dev/null
      if [ $rc -ne 0 ] && [ -n "${APT_SMOKE_DUMP:-}" ]; then
        for f in /tmp/apt-smoke.*/shell.log /tmp/apt-smoke.*/session.log /tmp/apt-smoke.*/secrets.log; do
          echo "---- $f"; tail -n 40 "$f"
        done
      fi
      exit $rc
    '
  rc=$?
  echo "######## GNOME $v exit=$rc"
  [ $rc -eq 0 ] || FAILED=1
done
exit $FAILED
