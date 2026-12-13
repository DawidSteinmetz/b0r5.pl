#!/usr/bin/env bash
# Zapisuje szablony ładowni do assets/misje/szablony. Chrome bez okna; wymaga serwera plików (moduły JS): bash zapisz.sh [http://localhost:8798]
cd "$(dirname "$0")/../../.." || exit 1
A="${1:-http://localhost:8798}"
zdjecie() { "/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$(cygpath -m "$TEMP")/szablony-chrome" --no-first-run --use-angle=gl --hide-scrollbars --force-device-scale-factor=1 --window-size="$2" --virtual-time-budget=30000 --screenshot="$(pwd -W)/assets/misje/szablony/$1.png" "$A/narzedzia/misje/wnetrze/$3" 2>&1 | grep written; }
zdjecie ladownia 1920,1080 'wnetrze.html?co=ladownia'
zdjecie ladownia-czesci 1536,1024 'wnetrze.html?co=czesci'
zdjecie ladownia-podglad 1920,1080 podglad.html
zdjecie ladownia-podglad-po 1920,1080 "podglad.html?palak=gora"
