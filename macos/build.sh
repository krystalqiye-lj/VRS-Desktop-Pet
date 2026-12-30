#!/usr/bin/env bash
# Rebuild the Apple Silicon installer on Ubuntu 24.04 from the public 3.2.1 ZIP.
set -euo pipefail
export LC_ALL=C TZ=UTC
umask 022
[[ $# == 2 ]] || { echo "Usage: bash macos/build.sh BASE.zip OUTPUT_DIR" >&2; exit 2; }
src=$(dirname "$(realpath "$0")")
base=$(realpath -e -- "$1")
pin=2d3a95b252694916e1bc91140c85da6ec2762fccdc96ed4b18abe0a6244bc67a
[[ $(sha256sum < "$base") == "$pin  -" ]] || { echo "Incorrect 3.2.1 base ZIP" >&2; exit 1; }

bash "$src/stage.test.sh"
mkdir -p -- "$2"
out=$(realpath -- "$2")
tmp=$(mktemp -d "$out/.vrs-build.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
unzip -p "$base" VRS-Payload.tar.gz | tar -xzf - payload
cp -R "$src/payload/." payload/
# Only discard audited files from this temporary staging directory.
# Removed Kwon frames must also be absent from sprite-data.js.
while IFS= read -r path; do
  [[ "$path" == Sources/* && "$path" != *..* && -f "payload/$path" ]] || {
    echo "Invalid or missing omission: $path" >&2; exit 1;
  }
  rm -- "payload/$path"
done < "$src/omit.txt"
find payload -depth -type d -empty -delete

# Keep both paths. Store the identical artwork just once in the tar stream.
shun=payload/Sources/AsaiShun/assets
cmp "$shun/idle-original.png" "$shun/special-gaze-0.png"
ln -f "$shun/idle-original.png" "$shun/special-gaze-0.png"

node "$src/prepare-holidays.cjs" "$tmp/payload"
node "$src/holiday.test.cjs" "$tmp/payload/Sources"
node "$src/shun.test.cjs" "$tmp/payload/Sources/AsaiShun"
node "$src/heye.test.cjs" "$tmp/payload/Sources/HeYe"
node "$src/kwon.test.cjs" "$tmp/payload/Sources/Kwon"
node "$src/idle.test.cjs" "$tmp/payload/Sources"
find payload -type d -exec chmod 755 {} +
find payload -type f -exec chmod 644 {} +
payload_hash() {
  find payload -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1
}
manifest=$(payload_hash)
[[ $manifest == "$(cat "$src/payload.sha256")" ]] || { echo "Payload manifest mismatch: $manifest" >&2; exit 1; }

tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --format=ustar -cf - payload |
  xz -T2 --block-size=192MiB --lzma2=preset=3,dict=64MiB -c > VRS-Payload.tar.gz
# Older stage-update.sh looks up this exact filename inside the ZIP.
# Extract by header, like the installer, and verify all paths including links.
mkdir restored
tar -xf VRS-Payload.tar.gz -C restored
[[ $(cd restored && payload_hash) == "$manifest" ]] || { echo 'Payload round-trip failed' >&2; exit 1; }
node "$src/artwork.test.cjs" "$tmp/restored/payload/Sources"
digest=$(sha256sum VRS-Payload.tar.gz | cut -d' ' -f1)
installer='安装 VRS Desktop Pet.command'
sed "s/@SHA256@/$digest/g" "$src/install.command" > "$installer"
chmod 755 "$installer"
bash -n "$installer"
grep -Fxq "expected='$digest'" "$installer"
install -m 644 "$src/使用说明.txt" 使用说明.txt

# Fixed ZIP timestamps, UTF-8 filenames and Unix permissions for macOS Archive Utility.
asset=VRS-Desktop-Pet-macOS-AppleSilicon-v3.2.14.zip
python3 - "$asset" "$installer" VRS-Payload.tar.gz 使用说明.txt <<'PY'
import os, shutil, sys, zipfile
dest, *names = sys.argv[1:]
with zipfile.ZipFile(dest, 'w') as archive:
    for name in names:
        entry = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
        entry.external_attr = os.stat(name).st_mode << 16
        with open(name, 'rb') as source, archive.open(entry, 'w') as target:
            shutil.copyfileobj(source, target)
with zipfile.ZipFile(dest) as archive:
    if archive.namelist() != names or archive.testzip() or any(
        not item.file_size or (item.external_attr >> 16) & 0o777 != mode
        for item, mode in zip(archive.infolist(), (0o755, 0o644, 0o644))
    ):
        sys.exit('Invalid installer ZIP')
PY
mv -fT "$asset" "$out/$asset"
sha256sum "$out/$asset"
