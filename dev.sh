#!/usr/bin/env bash
# Start the stadium API and the Vite race UI together.
set -euo pipefail
cd "$(dirname "$0")"

if [[ ! -d web/node_modules ]]; then
  (cd web && npm install)
fi

python3 -m uvicorn server.app:app --host 127.0.0.1 --port 8000 &
api_pid=$!
trap 'kill "$api_pid"' EXIT

cd web
npm run dev
