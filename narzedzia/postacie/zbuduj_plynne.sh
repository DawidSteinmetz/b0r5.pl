#!/bin/sh
# Składa moduł gry. Wymaga Node.js.
cd "$(dirname "$0")" || exit 1
exec node zbuduj_plynne.mjs "$@"
