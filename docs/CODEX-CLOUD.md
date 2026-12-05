# Codex Cloud: native PostgreSQL

Use a fresh Linux checkout as a regular user with Bun 1.3+, native PostgreSQL
**18**, `openssl`, and `flock` (from util-linux). Provide Bun and PostgreSQL in
the Cloud environment before running the bootstrap. The script looks for
`initdb`, `pg_ctl`, `psql`, and `createdb` under `/usr/lib/postgresql/18/bin`
or alongside `initdb` on `PATH`. Set `PG_BIN` if your binaries are in another
directory. Run commands from the repository root.

## Install script

Put the following in the Codex Cloud environment's install script:

```bash
bash scripts/cloud-bootstrap.sh
```

The bootstrap uses `bun install --frozen-lockfile` with the repository's Bun
lifecycle-script settings, creates a private workspace-local PostgreSQL cluster
in `.codex-postgres`, and generates disposable local configuration and auth
credentials. It starts PostgreSQL on port **55432** by default, creates separate
`aggregator` and `aggregator_test` databases, and runs both
`bun run db:migrate` and `bun run db:migrate:test`. Processes and database
sessions use UTC; outbound mail is disabled. This is disposable development
configuration. Use fresh demo data and keep the generated local files and
database directory out of commits.

The bootstrap is idempotent and may be run again. It refuses to replace
unmanaged or modified environment files; preserve or move those files yourself
before setting up a fresh workspace. Set `PGPORT` consistently on each run if
55432 is unavailable. Keep the workspace data directory and generated env files
together; they contain the credentials needed to reconnect.

## Start and restart

A new task may start with PostgreSQL stopped even when the workspace files
persist. Put this command in a persistent start skill or run it from the
repository root when beginning a task:

```bash
bash scripts/cloud-preview.sh
```

The preview restarts the existing cluster, builds the client with
`VITE_API_URL=`, and serves that build through the API
using an absolute `CLIENT_DIST_DIR`. Its default origin is
`http://localhost:3000` and default `PORT` is `3000`. It sets `CLIENT_URL` and
`BETTER_AUTH_URL` to `PREVIEW_ORIGIN` and keeps mail disabled. It runs in the
foreground. Stop it with Ctrl-C. To restart PostgreSQL on its own, run
`bash scripts/cloud-bootstrap.sh --start-db`. Run the full bootstrap again
when migrations need applying. To use a different application port, run

```bash
PORT=3002 PREVIEW_ORIGIN=http://localhost:3002 bash scripts/cloud-preview.sh
```

For a hosted preview, add the chosen application port under **Edit Environment
→ HTTP Previews** and choose **Apply to this chat**. Set `PREVIEW_ORIGIN` to
the authenticated preview origin supplied by Codex Cloud (scheme and host,
with no path) and start `bash scripts/cloud-preview.sh`. Open that origin in
your browser. Both auth URLs must match the browser's origin. For an SSH-only
environment, run the localhost smoke check below.

## Fresh demo data

For an interactive preview, open `/signup` and create a disposable local
account with a demo email address and password. In the sidebar open
**Collection options**, choose **New collection**, and click **Create collection**.
From the new collection’s options, open **Share** and set **Visibility** to
**Public**. Visit `/explore` to see the published collection.

## Verify

Run the tests after the bootstrap, then start the preview in a separate shell
and run the smoke check:

```bash
TZ=UTC bun run test
bash scripts/cloud-smoke.sh
```

If the preview uses another port, pass that port to the smoke command too:
`PORT=3002 bash scripts/cloud-smoke.sh`. The smoke check verifies `/health`,
the Explore document and its JavaScript at `/explore`, and the Explore JSON
from `/u/explore` on the same origin. See
[ADR-002](decisions/002-public-page-rendering.md) for how the API distinguishes
browser navigations from data requests. The test command explicitly loads
`app/.env.test.local`. The test migration config loads the same file with
override enabled, so both commands target the test database even when a
development env exists.

For an interactive split API/Vite development workflow, see the
[README](../README.md). Production deployment is separate; see
[Deploying Aggregator](DEPLOY.md).
