#!/bin/bash
# VRS Desktop Pet macOS Apple Silicon v3.2.5 single-package release installer
set -euo pipefail

fail(){ echo ""; echo "安装失败：$1" >&2; read -r -p "按回车关闭。" || true; exit 1; }
cleanup(){ [[ -n "${tmp:-}" && -d "${tmp:-}" ]] && /bin/rm -rf "$tmp" || true; }
trap cleanup EXIT
trap 'echo ""; echo "安装没有完成。请把这个终端窗口截图发给发布者。"; read -r -p "按回车关闭。" || true' ERR

[[ "$(/usr/bin/uname -s)" == "Darwin" ]] || fail "这个安装包仅支持 macOS。"
# Apple Silicon check. This remains 1 even when Terminal happens to run under Rosetta.
arm64_ok="$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null || echo 0)"
[[ "$arm64_ok" == "1" ]] || fail "这个版本仅支持 Apple Silicon（M 系列芯片）的 Mac。"

root="$(cd "$(dirname "$0")" && pwd)"
payload_source="$root/VRS-Payload.tar.gz"
[[ -f "$payload_source" ]] || fail "安装资源不完整：缺少 VRS-Payload.tar.gz。请重新下载并完整解压发布包。"
expected='@SHA256@'

apps="$HOME/Applications"
target="$apps/VRS Desktop Pet.app"
state="$HOME/Library/Application Support/VRS-Desktop"
backups="$state/Backups"
/bin/mkdir -p "$apps" "$backups"
tmp="$(/usr/bin/mktemp -d "$apps/.vrs-release-build.XXXXXX")"
payload="$payload_source"
actual="$(/usr/bin/shasum -a 256 "$payload" | /usr/bin/awk '{print $1}')"
[[ "$actual" == "$expected" ]] || fail "安装资源校验失败。请重新下载发布包。"
# Keep the legacy filename for existing updaters. Let macOS tar detect XZ by its header.
/usr/bin/tar -xf "$payload" -C "$tmp" || fail "安装资源解压失败。请检查磁盘空间并重新完整解压下载的 ZIP。"
src="$tmp/payload"
sources="$src/Sources"

for f in   manager.js update-core.js check-update.js stage-update.sh update-config.json VRS-Icon-1024.png   Sources/HeYe/animation-core.js Sources/HeYe/wolf-rig.js Sources/HeYe/wolf-parts/atlas.png Sources/HeYe/os-core.js Sources/HeYe/desktop.js   Sources/Kwon/sprite-data.js Sources/Kwon/interaction-core.js Sources/Kwon/frame-player.js Sources/Kwon/native-runtime.js Sources/Kwon/os-core.js Sources/Kwon/desktop.js   Sources/ChiYunChang/hit-masks.js Sources/ChiYunChang/animation-core.js Sources/ChiYunChang/os-core.js Sources/ChiYunChang/desktop.js   Sources/AsaiShun/pet.js Sources/AsaiShun/engine.js Sources/AsaiShun/os-core.js Sources/AsaiShun/os-ui.js Sources/AsaiShun/frames.json   Sources/CuiJaehee/main.js
do
  [[ -f "$src/$f" ]] || fail "内部资源缺少 $f，请重新下载。"
done
for d in Sources/HeYe/base-frames Sources/HeYe/wolf-parts Sources/Kwon/assets Sources/ChiYunChang/assets Sources/AsaiShun/assets Sources/CuiJaehee/assets; do
  [[ -d "$src/$d" ]] || fail "内部素材缺少 $d，请重新下载。"
done

for frame in blink doze drowsy ear-flick ear-touch gift1 gift2 gift3 gift4 gift5 giftGiggle giftHover giftPeek giftPress glance idle joke1 joke2 joke3 joke4 joke5 lift lift-grumpy mac1 mac2 mac3 mac4 mac5 praise shy sleep tail-shy tail-startle tsundere; do
  [[ -s "$sources/ChiYunChang/assets/$frame.png" ]] || fail "池允昌的图片缺失，请完整解压后再试。"
done

for frame in family1 family2 family3 family4 family5 family6 family7; do
  [[ -s "$sources/AsaiShun/assets/$frame.png" ]] || fail "浅井骏的全家福画面缺失，请重新完整解压。"
done

echo "正在构建 VRS Desktop Pet v3.2.5……"
built="$tmp/VRS Desktop Pet.app"
/bin/cat "$src/update-core.js" "$src/manager.js" > "$tmp/manager.js"
/usr/bin/osacompile -l JavaScript -s -o "$built" "$tmp/manager.js"
/bin/mkdir -p "$built/Contents/Helpers" "$built/Contents/Resources"

set_plist_string(){ local plist="$1" key="$2" value="$3"; /usr/libexec/PlistBuddy -c "Delete :$key" "$plist" >/dev/null 2>&1 || true; /usr/libexec/PlistBuddy -c "Add :$key string $value" "$plist"; }
set_plist_bool(){ local plist="$1" key="$2" value="$3"; /usr/libexec/PlistBuddy -c "Delete :$key" "$plist" >/dev/null 2>&1 || true; /usr/libexec/PlistBuddy -c "Add :$key bool $value" "$plist"; }
configure_helper(){
  local app="$1" bundle="$2" name="$3" version="$4" build="$5" plist="$1/Contents/Info.plist"
  set_plist_string "$plist" CFBundleIdentifier "$bundle"
  set_plist_string "$plist" CFBundleName "$name"
  set_plist_string "$plist" CFBundleDisplayName "$name"
  set_plist_string "$plist" CFBundleShortVersionString "$version"
  set_plist_string "$plist" CFBundleVersion "$build"
  set_plist_bool "$plist" LSUIElement true
  set_plist_bool "$plist" NSHighResolutionCapable true
  set_plist_bool "$plist" LSMultipleInstancesProhibited true
  /usr/bin/plutil -lint "$plist" >/dev/null
}

# 何晔
he_app="$built/Contents/Helpers/HeYe.app"
/bin/cat "$sources/HeYe/animation-core.js" "$sources/HeYe/wolf-rig.js" "$sources/HeYe/os-core.js" "$sources/HeYe/desktop.js" > "$tmp/heye.js"
/usr/bin/osacompile -l JavaScript -s -o "$he_app" "$tmp/heye.js"
/bin/mkdir -p "$he_app/Contents/Resources"
/usr/bin/ditto "$sources/HeYe/base-frames" "$he_app/Contents/Resources/base-frames"
/usr/bin/ditto "$sources/HeYe/wolf-parts" "$he_app/Contents/Resources/wolf-parts"
[[ -d "$sources/HeYe/foreground" ]] && /usr/bin/ditto "$sources/HeYe/foreground" "$he_app/Contents/Resources/foreground"
[[ -d "$sources/HeYe/assets" ]] && /usr/bin/ditto "$sources/HeYe/assets" "$he_app/Contents/Resources/assets"
configure_helper "$he_app" "com.vrs.desktop.merged.heye" "VRS · 何晔" "3.13.0" "31300"
/usr/bin/codesign --force --sign - "$he_app"

# 浅井骏
asai_app="$built/Contents/Helpers/AsaiShun.app"
/usr/bin/osacompile -l JavaScript -s -o "$asai_app" "$sources/AsaiShun/pet.js"
/usr/bin/ditto "$sources/AsaiShun/assets" "$asai_app/Contents/Resources/assets"
for f in engine.js os-core.js os-ui.js frames.json artwork-sha256.json; do [[ -f "$sources/AsaiShun/$f" ]] && /bin/cp "$sources/AsaiShun/$f" "$asai_app/Contents/Resources/$f"; done
configure_helper "$asai_app" "com.vrs.desktop.merged.asai" "VRS · 浅井骏" "0.4.3" "4301"
/usr/bin/codesign --force --sign - "$asai_app"

# 权时焕
kwon_app="$built/Contents/Helpers/Kwon.app"
/bin/cat "$sources/Kwon/sprite-data.js" "$sources/Kwon/interaction-core.js" "$sources/Kwon/frame-player.js" "$sources/Kwon/os-core.js" "$sources/Kwon/native-runtime.js" "$sources/Kwon/desktop.js" > "$tmp/kwon.js"
/usr/bin/osacompile -l JavaScript -s -o "$kwon_app" "$tmp/kwon.js"
/usr/bin/ditto "$sources/Kwon/assets" "$kwon_app/Contents/Resources/assets"
configure_helper "$kwon_app" "com.vrs.desktop.merged.kwon" "VRS · 权时焕" "2.4.0" "2400"
/usr/bin/codesign --force --sign - "$kwon_app"

# 崔在熙
cui_app="$built/Contents/Helpers/CuiJaehee.app"
/usr/bin/osacompile -l JavaScript -s -o "$cui_app" "$sources/CuiJaehee/main.js"
/usr/bin/ditto "$sources/CuiJaehee/assets" "$cui_app/Contents/Resources/assets"
[[ -d "$sources/CuiJaehee/source" ]] && /usr/bin/ditto "$sources/CuiJaehee/source" "$cui_app/Contents/Resources/source"
[[ -f "$sources/CuiJaehee/manifest.json" ]] && /bin/cp "$sources/CuiJaehee/manifest.json" "$cui_app/Contents/Resources/manifest.json"
configure_helper "$cui_app" "com.vrs.desktop.merged.cui" "VRS · 崔在熙" "1.2.8" "12801"
/usr/bin/codesign --force --sign - "$cui_app"

# 池允昌
chi_app="$built/Contents/Helpers/ChiYunChang.app"
/bin/cat "$sources/ChiYunChang/hit-masks.js" "$sources/ChiYunChang/animation-core.js" "$sources/ChiYunChang/os-core.js" "$sources/ChiYunChang/desktop.js" > "$tmp/chi.js"
/usr/bin/osacompile -l JavaScript -s -o "$chi_app" "$tmp/chi.js"
/usr/bin/ditto "$sources/ChiYunChang/assets" "$chi_app/Contents/Resources/assets"
configure_helper "$chi_app" "com.vrs.desktop.merged.chi" "VRS · 池允昌" "1.2.0" "1200"
/usr/bin/codesign --force --sign - "$chi_app"

# App icon
iconset="$tmp/VRS.iconset"; /bin/mkdir -p "$iconset"
for px in 16 32 128 256 512; do
  /usr/bin/sips -z "$px" "$px" "$src/VRS-Icon-1024.png" --out "$iconset/icon_${px}x${px}.png" >/dev/null
  retina=$((px*2)); /usr/bin/sips -z "$retina" "$retina" "$src/VRS-Icon-1024.png" --out "$iconset/icon_${px}x${px}@2x.png" >/dev/null
done
/usr/bin/iconutil -c icns "$iconset" -o "$built/Contents/Resources/VRS.icns"
/bin/cp "$src/BUILD-ID.txt" "$built/Contents/Resources/BUILD-ID.txt"

/bin/cat "$src/update-core.js" "$src/check-update.js" > "$built/Contents/Resources/check-update.js"
/bin/cp "$src/stage-update.sh" "$built/Contents/Resources/stage-update.sh"
/bin/cp "$src/update-config.json" "$built/Contents/Resources/update-config.json"
plist="$built/Contents/Info.plist"
set_plist_string "$plist" CFBundleIdentifier "com.vrs.desktop.merged"
set_plist_string "$plist" CFBundleName "VRS Desktop Pet"
set_plist_string "$plist" CFBundleDisplayName "VRS Desktop Pet"
set_plist_string "$plist" CFBundleIconFile "VRS.icns"
set_plist_string "$plist" CFBundleShortVersionString "3.2.5"
set_plist_string "$plist" CFBundleVersion "3205"
set_plist_bool "$plist" LSUIElement true
set_plist_bool "$plist" NSHighResolutionCapable true
set_plist_bool "$plist" LSMultipleInstancesProhibited true
/usr/bin/plutil -lint "$plist" >/dev/null

/usr/bin/codesign --force --deep --sign - "$built"
/usr/bin/codesign --verify --deep --strict "$built"

# Stop existing VRS and old standalone pets to avoid duplicate characters during update.
/usr/bin/osascript -e 'if application id "com.vrs.desktop.merged" is running then tell application id "com.vrs.desktop.merged" to quit' >/dev/null 2>&1 || true
for old_id in org.vrs.heye.desktoppet.v2 local.vrs.asaijun.desktop-pet org.vrs.kwon.desktoppet.v2 com.vrs.cuifox.desktop org.vrs.chiyunchang.desktoppet.v1 com.vrs.desktop.merged.heye com.vrs.desktop.merged.asai com.vrs.desktop.merged.kwon com.vrs.desktop.merged.cui com.vrs.desktop.merged.chi; do
  /usr/bin/osascript -e "if application id \"$old_id\" is running then tell application id \"$old_id\" to quit" >/dev/null 2>&1 || true
done
/bin/sleep 0.5

# Clean up detached legacy Asai process if present.
asai_pid_file="$HOME/Library/Application Support/AsaiJunPet/pet.pid"
if [[ -f "$asai_pid_file" ]]; then
  asai_pid="$(/bin/cat "$asai_pid_file" 2>/dev/null || true)"
  if [[ "$asai_pid" =~ ^[0-9]+$ ]] && /bin/kill -0 "$asai_pid" 2>/dev/null; then
    asai_cmd="$(/bin/ps -ww -p "$asai_pid" -o command= 2>/dev/null || true)"
    [[ "$asai_cmd" == *"/pet.js"* ]] && /bin/kill -TERM "$asai_pid" 2>/dev/null || true
  fi
  /bin/rm -f "$asai_pid_file" "$HOME/Library/Application Support/AsaiJunPet/ready.pid"
fi

# Backup an older merged build, then atomically replace it.
if [[ -e "$target" ]]; then
  stamp="$(/bin/date +%Y%m%d-%H%M%S)-$$"
  backup="$backups/VRS Desktop Pet-$stamp.app"
  /bin/mv "$target" "$backup"
  echo "已备份旧版应用到 $backup"
fi
if ! /bin/mv "$built" "$target"; then
  if [[ -n "${backup:-}" && -d "$backup" && ! -e "$target" ]]; then
    /bin/mv "$backup" "$target"
  fi
  fail "无法完成应用替换，请检查用户应用程序文件夹的可用空间和权限。"
fi
lsreg='/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'
[[ -x "$lsreg" ]] && "$lsreg" -f "$target" >/dev/null 2>&1 || true
/usr/bin/touch "$target"
/usr/bin/open -n "$target"

manager_ok=false
for i in {1..40}; do
  /bin/sleep 0.25
  r="$(/usr/bin/osascript -e 'application id "com.vrs.desktop.merged" is running' 2>/dev/null || true)"
  if [[ "$r" == "true" ]]; then
    /bin/sleep 1.5
    r2="$(/usr/bin/osascript -e 'application id "com.vrs.desktop.merged" is running' 2>/dev/null || true)"
    [[ "$r2" == "true" ]] && manager_ok=true && break
  fi
done
[[ "$manager_ok" == "true" ]] || fail "VRS 主程序没有稳定启动。"

echo ""
echo "VRS Desktop Pet v3.2.5 安装完成。"
echo "应用位置：$target"
echo "浅井骏的生日全家福只在每年 6 月 17 日开放。当天清醒时可点击、等待自动互动，或从右键菜单送礼。"
echo "启动时会先出现角色选择器，可选择只开一个或同时开多个。"
echo "之后也可以从菜单栏 VRS 的「选择角色…」 随时增减角色。"
echo "五个角色仍可分别调整大小、位置和开关。"
echo "以后直接双击 VRS Desktop Pet.app 即可启动。"
echo "启动后会自动检查更新，运行期间每 6 小时检查一次。"
echo "也可以从菜单栏 VRS 选择检查更新或关闭自动检查。"
echo ""
read -r -p "按回车关闭这个窗口。" || true
