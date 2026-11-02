#!/usr/bin/env bash
# Run the adapter against real PostgreSQL, MySQL and SQL Server, each in a pinned
# Docker image bound to 127.0.0.1, then remove them. Throwaway passwords, generated
# per run. SQL Server's image is x86-64; on ARM hosts it runs under emulation or
# not at all, in which case that test is skipped.
set -euo pipefail
cd "$(dirname "$0")/.."
PW="T$(openssl rand -hex 12)!a"
cleanup() { docker rm -f i3x-hist-pg i3x-hist-mysql i3x-hist-mssql >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
docker run -d --name i3x-hist-pg -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD="$PW" postgres:16.4 >/dev/null
docker run -d --name i3x-hist-mysql -p 127.0.0.1:53306:3306 -e MYSQL_ROOT_PASSWORD="$PW" mysql:8.4.2 >/dev/null
ENC=$(node -p "encodeURIComponent(process.argv[1])" "$PW")
MSSQL=""
docker run -d --name i3x-hist-mssql --platform linux/amd64 -p 127.0.0.1:51433:1433 -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD="$PW" \
  mcr.microsoft.com/mssql/server:2022-CU14-ubuntu-22.04 >/dev/null 2>&1 || true
sleep 8
if [ "$(docker inspect -f '{{.State.Running}}' i3x-hist-mssql 2>/dev/null)" = "true" ]; then
  MSSQL="mssql://sa:$ENC@127.0.0.1:51433/master?trustServerCertificate=true"
else
  echo "# SQL Server container did not stay up on this host ($(uname -m)); that test is skipped"
fi
export I3X_TEST_PG="postgres://postgres:$ENC@127.0.0.1:55432/postgres"
export I3X_TEST_MYSQL="mysql://root:$ENC@127.0.0.1:53306"
export I3X_TEST_MSSQL="$MSSQL"
if [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 22 ]; then
  node --import tsx --test tests/dialects.test.ts
else
  # No Node 22 here: run the test in a pinned container on the host network (Linux).
  docker run --rm --network host -v "$PWD:/app" -v i3x-hist-node-modules:/app/node_modules -w /app \
    -e I3X_TEST_PG -e I3X_TEST_MYSQL -e I3X_TEST_MSSQL node:22.11.0 \
    bash -c "npm ci --silent --no-audit --no-fund >/dev/null 2>&1; node --import tsx --test tests/dialects.test.ts"
fi
