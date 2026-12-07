#!/bin/sh
# Jalankan Gemini CLI dengan GEMINI_API_KEY dari .gemini/.env
set -a
. /home/container/.gemini/.env
set +a
export HOME=/home/container
export GEMINI_CLI_TRUST_WORKSPACE=true
export GEMINI_CLI_TRUST_WORKSPACE=true
exec /home/container/.npm-global/bin/gemini "$@"
