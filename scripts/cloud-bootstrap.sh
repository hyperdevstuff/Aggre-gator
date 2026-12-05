#!/usr/bin/env bash
# Bootstrap an isolated PostgreSQL 18 development environment in this checkout.
set -euo pipefail
umask 077

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd "$ROOT"
STATE="$ROOT/.codex-postgres"
DATA="$STATE/data"
SOCKET="$STATE/socket"
MODE=${1:-bootstrap}
if [[ $# -gt 1 || ( "$MODE" != bootstrap && "$MODE" != --start-db ) ]]; then
  echo "Usage: $0 [--start-db]" >&2
  exit 2
fi
fail() { echo "cloud-bootstrap: $*" >&2; exit 1; }

# Debian's versioned binaries are often not on PATH. PG_BIN can select another
# PostgreSQL 18 installation; never silently use an older major version.
if [[ -z ${PG_BIN:-} ]]; then
  PG_BIN=/usr/lib/postgresql/18/bin
  if [[ ! -x "$PG_BIN/initdb" ]] && initdb=$(command -v initdb); then
    PG_BIN=$(dirname -- "$initdb")
  fi
fi
[[ -x "$PG_BIN/initdb" ]] || fail "PostgreSQL 18 binaries not found at $PG_BIN; set PG_BIN."
for executable in initdb pg_ctl psql createdb; do
  [[ -x "$PG_BIN/$executable" ]] || fail "Missing $PG_BIN/$executable"
done
[[ $("$PG_BIN/initdb" --version) =~ PostgreSQL\)\ 18([.[:space:]]|$) ]] || fail "PG_BIN must contain PostgreSQL 18."
command -v openssl >/dev/null || fail "openssl is required."
command -v flock >/dev/null || fail "flock is required."
if [[ "$MODE" == bootstrap ]]; then
  command -v bun >/dev/null || fail "Bun is required."
fi

# Keep the credentials and port with this checkout's cluster.
if [[ ! -e "$STATE" ]]; then
  [[ "$MODE" == bootstrap ]] || fail "No workspace database exists; run the full bootstrap first."
  mkdir -m 700 -p "$STATE"
fi
[[ -d "$STATE" && ! -L "$STATE" ]] || fail "$STATE must be a directory, not a symlink."
exec 9>"$STATE/bootstrap.lock"
flock 9
if [[ ! -e "$STATE/credentials" ]]; then
  [[ "$MODE" == bootstrap && ! -e "$DATA" ]] || fail "Missing credentials for existing workspace database."
  { openssl rand -hex 32; openssl rand -hex 32; } > "$STATE/credentials.tmp"
  mv "$STATE/credentials.tmp" "$STATE/credentials"
fi
[[ -f "$STATE/credentials" && ! -L "$STATE/credentials" ]] || fail "Invalid credentials file."
mapfile -t credentials < "$STATE/credentials"
[[ ${#credentials[@]} == 2 && ${credentials[0]} =~ ^[0-9a-f]{64}$ && ${credentials[1]} =~ ^[0-9a-f]{64}$ ]] || fail "Invalid credentials file."
password=${credentials[0]}
secret=${credentials[1]}
port=${PGPORT:-55432}
[[ "$port" =~ ^[0-9]{1,5}$ ]] && (( 10#$port >= 1024 && 10#$port <= 65535 )) || fail "PGPORT must be between 1024 and 65535."
port=$((10#$port))
if [[ -e "$STATE/port" ]]; then
  [[ ! -L "$STATE/port" && $(cat "$STATE/port") == "$port" ]] || fail "PGPORT differs from this workspace's recorded port."
else
  [[ ! -e "$DATA" ]] || fail "Missing port for existing workspace database."
  printf '%s\n' "$port" > "$STATE/port"
fi

# Other dotenv files can change Bun's effective settings. Refuse them instead of
# guessing precedence, including ignored files left by a previous setup.
for dir in "$ROOT" "$ROOT/app" "$ROOT/client"; do
  for file in "$dir"/.env "$dir"/.env.*; do
    [[ -e "$file" || -L "$file" ]] || continue
    case "$file" in
      "$ROOT/app/.env.example"|"$ROOT/app/.env.test.example"|"$ROOT/client/.env.example"|"$ROOT/app/.env.local"|"$ROOT/app/.env.test.local"|"$ROOT/client/.env.local") ;;
      *) fail "Unexpected dotenv file $file; move it aside before bootstrap." ;;
    esac
  done
done

# Render expected files first and compare byte-for-byte on reruns. This both
# preserves existing files and prevents a modified file from targeting another DB.
tmp=$(mktemp -d "$STATE/env.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
dev_url="postgresql://postgres:$password@127.0.0.1:$port/aggregator"
test_url="postgresql://postgres:$password@127.0.0.1:$port/aggregator_test"
cat > "$tmp/app" <<ENV
# Managed by scripts/cloud-bootstrap.sh; disposable workspace credentials.
BETTER_AUTH_SECRET=$secret
BETTER_AUTH_URL=http://localhost:3001
CLIENT_URL=http://localhost:5180
DATABASE_URL=$dev_url
PORT=3001
NODE_ENV=development
TZ=UTC
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
MAIL_PROVIDER=none
RELOOP_API_KEY=
RELOOP_FROM=
ENFORCE_EMAIL_VERIFICATION=
TRUST_PROXY=
ENV
cat > "$tmp/test" <<ENV
# Managed by scripts/cloud-bootstrap.sh; disposable workspace credentials.
DATABASE_URL=$test_url
BETTER_AUTH_URL=http://localhost:3001
CLIENT_URL=http://localhost:5180
BETTER_AUTH_SECRET=$secret
NODE_ENV=test
TZ=UTC
MAIL_PROVIDER=none
ENFORCE_EMAIL_VERIFICATION=true
ENV
cat > "$tmp/client" <<'ENV'
# Managed by scripts/cloud-bootstrap.sh; disposable workspace configuration.
VITE_API_URL=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3001
VITE_PORT=5180
ENV
for pair in "app:$ROOT/app/.env.local" "test:$ROOT/app/.env.test.local" "client:$ROOT/client/.env.local"; do
  source_file=${pair%%:*}; target=${pair#*:}
  if [[ -e "$target" || -L "$target" ]]; then
    [[ -f "$target" && ! -L "$target" ]] && cmp -s "$tmp/$source_file" "$target" || fail "$target is unmanaged or modified; move it aside before bootstrap."
  fi
done
for pair in "app:$ROOT/app/.env.local" "test:$ROOT/app/.env.test.local" "client:$ROOT/client/.env.local"; do
  source_file=${pair%%:*}; target=${pair#*:}
  [[ -e "$target" ]] || cp "$tmp/$source_file" "$target"
done

mkdir -p "$SOCKET"
[[ -d "$SOCKET" && ! -L "$SOCKET" ]] || fail "Invalid socket directory."
# Clear inherited PostgreSQL and application settings for every database command.
clean=(env -i "HOME=$HOME" "PATH=$PATH" TZ=UTC)
if [[ ! -e "$DATA" ]]; then
  [[ "$MODE" == bootstrap ]] || fail "No cluster exists; run the full bootstrap first."
  printf '%s\n' "$password" > "$tmp/password"
  "${clean[@]}" "$PG_BIN/initdb" -D "$tmp/data" -U postgres --pwfile="$tmp/password" --auth=scram-sha-256 --encoding=UTF8 --locale=C
  # Quote the workspace socket path for postgresql.conf, including apostrophes.
  socket_setting=${SOCKET//\\/\\\\}
  socket_setting=${socket_setting//\'/\'\'}
  cat >> "$tmp/data/postgresql.conf" <<CONFIG
listen_addresses = '127.0.0.1'
port = $port
unix_socket_directories = '$socket_setting'
timezone = 'UTC'
log_timezone = 'UTC'
CONFIG
  mv "$tmp/data" "$DATA"
fi
[[ -f "$DATA/PG_VERSION" && $(cat "$DATA/PG_VERSION") == 18 && ! -L "$DATA" ]] || fail "Invalid workspace PostgreSQL 18 cluster."
if ! "${clean[@]}" "$PG_BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
  "${clean[@]}" "$PG_BIN/pg_ctl" -D "$DATA" -l "$STATE/postgres.log" -w start 9>&-
fi
# Use the workspace socket, not a server that happens to listen on PGPORT.
pg=("${clean[@]}" "PGPASSWORD=$password" "$PG_BIN/psql" -X -v ON_ERROR_STOP=1 -h "$SOCKET" -p "$port" -U postgres -d postgres)
"${pg[@]}" -Atqc "SELECT 1" >/dev/null || fail "Cannot connect to workspace cluster."
if [[ "$MODE" == --start-db ]]; then
  echo "Workspace PostgreSQL is ready on 127.0.0.1:$port."
  exit 0
fi
for database in aggregator aggregator_test; do
  if [[ $("${pg[@]}" -Atqc "SELECT 1 FROM pg_database WHERE datname = '$database'") != 1 ]]; then
    "${clean[@]}" "PGPASSWORD=$password" "$PG_BIN/createdb" -h "$SOCKET" -p "$port" -U postgres "$database"
  fi
done

bun install --frozen-lockfile
"${clean[@]}" "DATABASE_URL=$dev_url" bun run db:migrate
"${clean[@]}" bun run db:migrate:test
echo "Bootstrap complete. Workspace PostgreSQL is ready on 127.0.0.1:$port."
