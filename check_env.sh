#!/usr/bin/env bash
# Says what is missing and how to fix it.
set -uo pipefail
here="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
if ! command -v node >/dev/null; then echo "Node.js is missing. Install version 20 or newer from https://nodejs.org"; exit 1; fi
if [ ! -d "$here/node_modules/@napi-rs/canvas" ]; then echo "@napi-rs/canvas is missing. Run: (cd \"$here\" && npm ci)"; exit 1; fi
exec node "$here/src/cli.mjs" check
