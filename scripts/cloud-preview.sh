#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd "$root"
port=${PORT:-3000}
if ! [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
  echo 'PORT must be between 1 and 65535.' >&2
  exit 2
fi
origin=${PREVIEW_ORIGIN:-http://localhost:$port}
origin=$(bun --no-env-file -e '
  try {
    const value = process.argv[1];
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) ||
        (value !== url.origin && value !== `${url.origin}/`)) throw new Error();
    console.log(url.origin);
  } catch {
    console.error("PREVIEW_ORIGIN must be an HTTP(S) origin, with no path.");
    process.exit(2);
  }
' "$origin")

bash scripts/cloud-bootstrap.sh --start-db
VITE_API_URL= NODE_ENV=production TZ=UTC bun run build

cd app
echo "Starting same-origin preview for $origin on port $port."
exec env -i "HOME=$HOME" "PATH=$PATH" TZ=UTC NODE_ENV=development \
  "PORT=$port" "CLIENT_DIST_DIR=$root/client/dist" \
  "CLIENT_URL=$origin" "BETTER_AUTH_URL=$origin" MAIL_PROVIDER=none \
  bun --env-file=.env.local src/index.ts
