#!/bin/bash
# Offline regression test. Run with bash macos/stage.test.sh.
set -euo pipefail
helper=$(cd "$(dirname "$0")" && pwd)/payload/stage-update.sh
tmp=$(mktemp -d "${TMPDIR:-/tmp}/VRS-stage.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
export HOME="$tmp/测试 Home" fixture="$tmp/source.zip" calls="$tmp/curl.log"
mkdir "$HOME"
: > "$calls"
root=https://github.com/krystalqiye-lj/VRS-Desktop-Pet/releases/download
updates="$HOME/Library/Application Support/VRS-Desktop/Updates"
installer='安装 VRS Desktop Pet.command'
payload=VRS-Payload.tar.gz

# Override curl in a fresh shell so that even a failed assertion cannot hit GitHub.
invoke() {
  bash -c '
    curl() {
      printf "%s\n" "$*" >> "$calls"
      while [[ $# -gt 0 && $1 != -o ]]; do shift; done
      [[ $# == 3 && $3 == "$url" ]] || return 22
      [[ -f "$fixture" ]] || { echo partial > "$2"; return 28; }
      cp "$fixture" "$2"
    }
    source "$0"
  ' "$helper" "$@" > "$tmp/out"
}
reject() {
  if invoke "$@"; then echo "Unexpected success: $*" >&2; exit 1; fi
  [[ ! -s "$tmp/out" ]]
}
accept() {
  invoke "${args[@]}" "$@"
  printf '%s/%s' "$cache" "$installer" | cmp - "$tmp/out"
  [[ -x "$cache/$installer" && -s "$cache/$payload" && -s "$cache/update.zip" ]]
}
# Include ctime and inode so that replacing or chmod'ing an identical file also fails.
snapshot() {
  python3 - "$1" <<'PY'
import os, sys
from pathlib import Path
path = Path(sys.argv[1])
for p in [path] + (sorted(path.rglob('*')) if path.is_dir() else []):
    s = os.lstat(p)
    print(str(p), s.st_ino, s.st_mode, s.st_size, s.st_mtime_ns, s.st_ctime_ns)
PY
}
readonly_reject() {
  local snapshot_before
  snapshot_before=$(snapshot "$HOME")
  reject "${args[@]}" verify
  [[ $(snapshot "$HOME") == "$snapshot_before" ]]
}
make_zip() {
  local v=$1 type=${2-normal}
  python3 - "$v" "$type" "$fixture" "$installer" "$payload" <<'PY'
import hashlib, sys, zipfile
version, kind, output, name, payload = sys.argv[1:]
data = ('payload ' + version + ' ' + kind).encode()
digest = hashlib.sha256(data).hexdigest()
if kind == 'wrong-hash': digest = '0' * 64
if kind == 'wrong-version': version = '0.0.0'
script = f"""#!/bin/bash
touch "$HOME/executed"
expected='{digest}'
set_plist_string "$plist" CFBundleShortVersionString "{version}"
"""
with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('../not-an-installer', 'never extract me')
    if kind == 'duplicate': z.writestr('Other VRS Desktop Pet.command', 'echo unexpected')
    if kind == 'nested': name = 'subdir/' + name
    z.writestr(name, script)
    if kind != 'missing': z.writestr(payload, data)
PY
  local url="$root/macos-v$v/VRS-Desktop-Pet-macOS-AppleSilicon-v$v.zip"
  if [[ $type == generic ]]; then url="$root/v$v/VRS-Desktop-Pet-macOS-v$v.zip"; fi
  local sha
  sha=$(shasum -a 256 < "$fixture" | awk '{print $1}')
  args=("$url" "$v" "$(wc -c < "$fixture" | tr -d ' ')" "$sha")
  cache="$updates/$v-$sha"
}

make_zip 3.2.9
readonly_reject
reject "${args[@]}" ''
reject "${args[@]}" run
reject "${args[@]}" prepare extra
reject "${args[0]}.exe" "${args[@]:1}"
reject "${args[0]/github.com/example.invalid}" "${args[@]:1}"
reject "${args[0]}" 3.3.0 "${args[@]:2}"
reject "${args[0]}" '../3.2.9' "${args[@]:2}"
reject "${args[@]:0:2}" 2147483649 "${args[3]}"
reject "${args[@]:0:3}" 'abc'
[[ ! -s "$calls" && ! -e "$HOME/Library" ]]

reject "${args[@]:0:2}" 1 "${args[3]}"
reject "${args[@]:0:3}" "$(printf '%064d' 0)"
[[ ! -e "$cache/update.zip" ]]
: > "$calls"
accept
[[ $(wc -l < "$calls") -eq 1 && ! -e "$updates/not-an-installer" ]]
cmp "$fixture" "$cache/update.zip"
mv "$fixture" "$tmp/good.zip"
: > "$calls"
before=$(snapshot "$HOME")
accept verify
accept prepare
[[ $(snapshot "$HOME") == "$before" && ! -s "$calls" ]]

# The original hash and version lines survive this change. They alone aren't enough.
printf '\necho tampered\n' >> "$cache/$installer"
readonly_reject
accept prepare
unzip -p "$tmp/good.zip" '* VRS Desktop Pet.command' | cmp - "$cache/$installer"
chmod 600 "$cache/$installer"
readonly_reject
accept prepare
approved=$(snapshot "$cache/$installer")
printf 'corrupt' > "$cache/$payload"
readonly_reject
accept prepare
rm "$cache/$payload"
readonly_reject
accept prepare
accept verify
[[ $(snapshot "$cache/$installer") == "$approved" && ! -s "$calls" ]]

# Reject redirected files and directories, including dangling symlinks and hardlinks.
for path in "$cache/$installer" "$cache/$payload" "$cache/update.zip" "$cache" "$updates"; do
  mv "$path" "$tmp/real"
  ln -s "$tmp/real" "$path"
  readonly_reject
  reject "${args[@]}" prepare
  [[ -L $path ]]
  rm "$path"
  mv "$tmp/real" "$path"
done
ln "$cache/$installer" "$tmp/hardlink"
readonly_reject
reject "${args[@]}" prepare
rm "$tmp/hardlink"
mv "$cache/$installer" "$tmp/original"
ln -s "$tmp/missing" "$cache/$installer"
readonly_reject
reject "${args[@]}" prepare
[[ ! -e "$tmp/missing" && ! -s "$calls" ]]
rm "$cache/$installer"
mv "$tmp/original" "$cache/$installer"

# A same-size ZIP edit must fail offline. A failed redownload must not erase the cache.
approved=$(snapshot "$cache/$installer")
printf 'X' | dd of="$cache/update.zip" bs=1 conv=notrunc 2>/dev/null
readonly_reject
[[ ! -s "$calls" ]]
reject "${args[@]}" prepare
[[ $(wc -l < "$calls") -eq 1 && $(head -c1 "$cache/update.zip") == X ]]
cp "$tmp/good.zip" "$fixture"
accept prepare
cmp "$fixture" "$cache/update.zip"
[[ $(wc -l < "$calls") -eq 2 && $(snapshot "$cache/$installer") == "$approved" ]]
accept verify
first="$cache"
first_state=$(snapshot "$first")

# Neither a different build of the same version nor a later release reuses this path.
make_zip 3.2.9 rebuilt
[[ $cache != "$first" ]]
accept prepare
accept verify
make_zip 3.3.0 generic
accept prepare
accept verify
[[ $(snapshot "$first") == "$first_state" ]]
for kind in wrong-version wrong-hash duplicate nested missing; do
  make_zip 3.3.1 "$kind"
  reject "${args[@]}" prepare
  [[ ! -e "$cache/$installer" && ! -e "$cache/$payload" && ! -e "$cache/update.zip" ]]
done
[[ ! -e "$HOME/executed" && -z $(find "$updates" -name '.stage.*' -print) ]]
echo "OK: offline staging, read-only verification, tamper detection, repair and cache isolation"
