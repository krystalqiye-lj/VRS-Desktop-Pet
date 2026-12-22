#!/bin/bash
# Trusted local helper. No part of the downloaded installer runs here.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
unset UNZIP UNZIPOPT ZIPINFO ZIPINFOOPT
url=$1 version=$2 size=$3 sha=$4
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
dir=$(mktemp -d "${TMPDIR:-/tmp}/VRS-update.XXXXXXXX")
trap 'rm -rf -- "$dir"' EXIT
cd "$dir"
curl -q --fail --silent --location --max-redirs 5 --proto '=https' --proto-redir '=https' \
  --connect-timeout 15 --max-time 1800 --retry 2 --max-filesize "$size" -o update.zip "$url"
[[ $(wc -c < update.zip) -eq "$size" ]]
hash() { shasum -a 256 "$1" | awk '{print $1}'; }
[[ $(hash update.zip) == "$sha" ]]
# Write only these two regular files. Never use paths or links from a ZIP.
installer='安装 VRS Desktop Pet.command'
payload=VRS-Payload.tar.gz
(ulimit -f 2048; unzip -p update.zip '* VRS Desktop Pet.command' > "$installer")
(ulimit -f 4194304; unzip -p update.zip "$payload" > "$payload")
[[ -s "$installer" && -s "$payload" ]]
grep -Fqx "expected='$(hash "$payload")'" "$installer"
grep -Fqx "set_plist_string \"\$plist\" CFBundleShortVersionString \"$version\"" "$installer"
rm update.zip
chmod 700 "$installer"
trap - EXIT
printf '%s/%s' "$dir" "$installer"
