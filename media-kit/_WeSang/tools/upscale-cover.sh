#!/bin/zsh
# Upscales a song's cover to 2048 × 2048: Upscayl's standard 4x model, then a 2048 JPEG (quality 92).
#   upscale-cover.sh <source image> <song folder>
# Writes "<song folder>/Image/<song> [Cover].jpg" (refuses if it exists); the source is left as it is.
# Needs Upscayl (free): brew install --cask upscayl. About a minute per image on an Apple Silicon Mac.
set -e
src="$1"; dir="${2%/}"
[[ -f "$src" && -d "$dir" ]] || { echo "usage: $0 <source image> <song folder>"; exit 1; }
song="${dir:t}"
out="$dir/Image/$song [Cover].jpg"
[[ -e "$out" ]] && { echo "exists: $out"; exit 1; }
R=/Applications/Upscayl.app/Contents/Resources
tmp="$(mktemp -d)/cover.png"
mkdir -p "$dir/Image"
"$R/bin/upscayl-bin" -i "$src" -o "$tmp" -s 4 -m "$R/models" -n upscayl-standard-4x -f png >/dev/null 2>&1
sips -Z 2048 -s format jpeg -s formatOptions 92 "$tmp" --out "$out" >/dev/null
rm -rf "${tmp:h}"
echo "$out: $(sips -g pixelWidth -g pixelHeight "$out" | awk '/pixel/{printf $2" "}')$(( $(stat -f %z "$out") / 1024 )) KB"
