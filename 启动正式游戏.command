#!/bin/zsh
set -e
cd -- "${0:A:h}"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
node tools/ensure-deps.mjs
exec node tools/showroom/open.mjs --game
