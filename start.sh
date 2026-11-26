#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -x .venv/bin/python ]]; then
  python3 -m venv .venv
fi
.venv/bin/python -m pip install -r backend/requirements.lock.txt
(cd frontend && npm ci && npm run build)
printf '\nCampusCache is ready at http://127.0.0.1:8000\n\n'
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
