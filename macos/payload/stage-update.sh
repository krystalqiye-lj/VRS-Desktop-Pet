#!/bin/bash
# Trusted local helper. Neither mode launches the installer or changes its quarantine.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
unset CDPATH UNZIP UNZIPOPT ZIPINFO ZIPINFOOPT
[[ $# == 4 || $# == 5 ]]
url=$1 version=$2 size=$3 sha=$4 mode=${5-prepare}
[[ $mode == prepare || $mode == verify ]]
[[ $version =~ ^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$ ]]
[[ $size =~ ^[1-9][0-9]{0,9}$ && "$size" -le 2147483648 ]]
[[ $sha =~ ^[a-f0-9]{64}$ ]]
root=https://github.com/krystalqiye-lj/VRS-Desktop-Pet/releases/download
case "$url" in
  "$root/macos-v$version/"*|"$root/v$version/"*) ;;
  *) exit 1 ;;
esac
file=${url#"$root/"}
case "${file#*/}" in
  "VRS-Desktop-Pet-macOS-AppleSilicon-v$version.zip"|"VRS-Desktop-Pet-macOS-v$version.zip") ;;
  *) exit 1 ;;
esac

# Walk one component at a time. Never follow a redirected cache or replace a link.
[[ $HOME == /* && $HOME != *$'\n'* && $HOME != *$'\r'* ]]
dir=${HOME%/}
[[ -d "$dir" && -O "$dir" && ! -L "$dir" ]]
for part in Library 'Application Support' VRS-Desktop Updates "$version-$sha"; do
  dir="$dir/$part"
  [[ ! -L "$dir" ]]
  if [[ ! -e "$dir" ]]; then
    [[ $mode == prepare ]]
    mkdir "$dir"
  fi
  [[ -d "$dir" && -O "$dir" && ! -L "$dir" ]]
done
cd -P "$dir"
installer='安装 VRS Desktop Pet.command'
payload=VRS-Payload.tar.gz
for target in update.zip "$installer" "$payload"; do
  [[ ! -L "$target" ]]
  if [[ -e "$target" ]]; then
    [[ -f "$target" && -O "$target" ]]
    case "$OSTYPE" in
      darwin*) links=$(stat -f '%l' "$target") ;;
      *) links=$(stat -c '%h' "$target") ;;
    esac
    [[ $links == 1 ]]
  fi
done

# Only prepare can create staging files. A failed download leaves existing files intact.
work=''
trap 'if [[ -n $work ]]; then rm -rf -- "$work"; fi' EXIT
stage_dir() {
  [[ $mode == prepare ]]
  if [[ -z $work ]]; then work=$(mktemp -d .stage.XXXXXXXX); fi
}
hash() { shasum -a 256 < "$1" | awk '{print $1}'; }
valid_zip() {
  [[ -s "$1" && $(wc -c < "$1") -eq "$size" && $(hash "$1") == "$sha" ]]
}
archive=update.zip
if ! valid_zip "$archive"; then
  stage_dir
  archive="$work/update.zip"
  curl -q --fail --silent --location --max-redirs 5 --proto '=https' --proto-redir '=https' \
    --connect-timeout 15 --max-time 1800 --retry 2 --max-filesize "$size" -o "$archive" "$url"
  valid_zip "$archive"
fi

# Reject multiple or nested matches. Use fixed output names even if unzip renders
# the Chinese prefix differently. Never extract a path or symlink from the ZIP.
unzip -Z1 "$archive" </dev/null | awk '
  / VRS Desktop Pet\.command$/ { if (index($0, "/")) bad=1; commands++ }
  $0=="VRS-Payload.tar.gz" { payloads++ }
  END { exit (bad || commands!=1 || payloads!=1) }
'
stage_member() {
  local target=$1 pattern=$2 limit=$3
  if [[ -s "$target" ]] && unzip -p "$archive" "$pattern" </dev/null | cmp -s - "$target"; then
    return 0
  fi
  stage_dir
  (ulimit -f "$limit"; unzip -p "$archive" "$pattern" </dev/null > "$work/$target")
  [[ -s "$work/$target" ]]
}
stage_member "$installer" '* VRS Desktop Pet.command' 2048
stage_member "$payload" "$payload" 4194304
script="$installer"
data="$payload"
if [[ -n $work && -f "$work/$installer" ]]; then script="$work/$installer"; fi
if [[ -n $work && -f "$work/$payload" ]]; then data="$work/$payload"; fi
digest=$(hash "$data")
grep -Fqx "expected='$digest'" "$script"
grep -Fqx "set_plist_string \"\$plist\" CFBundleShortVersionString \"$version\"" "$script"

# Keep already verified files in place, including the exact command the user approved.
if [[ -n $work ]]; then
  for target in update.zip "$payload" "$installer"; do
    if [[ -f "$work/$target" ]]; then mv -f "$work/$target" "$target"; fi
  done
fi
if [[ ! -x "$installer" ]]; then
  [[ $mode == prepare ]]
  chmod 700 "$installer"
fi
printf '%s/%s' "$dir" "$installer"
