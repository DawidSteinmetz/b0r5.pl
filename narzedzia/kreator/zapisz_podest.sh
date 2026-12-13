#!/usr/bin/env bash
# Zapisuje wzór podestu do assets/kreator/podest-wzor.png (1920 × 1080): Chrome bez okna, z osobnym profilem.
cd "$(dirname "$0")/../.." || exit 1
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$(cygpath -m "$TEMP")/kreator-chrome" --no-first-run --hide-scrollbars --force-device-scale-factor=1 --window-size=1920,1080 --virtual-time-budget=60000 --screenshot="$(pwd -W)/assets/kreator/podest-wzor.png" "file:///$(pwd -W)/narzedzia/kreator/podest.html" 2>&1 | grep written
