#!/usr/bin/env bash
# Робить звук мультяшним: вищий тон + трохи швидше + легке «булькання».
# Використання: scripts/cartoonize.sh вхід.mp3 public/sounds/вихід.mp3 [pitch=1.45]
set -euo pipefail
IN="$1"; OUT="$2"; PITCH="${3:-1.45}"
ffmpeg -y -i "$IN" -af "asetrate=44100*${PITCH},aresample=44100,vibrato=f=7:d=0.25,volume=1.2" -ac 1 "$OUT"
echo "Готово: $OUT"
