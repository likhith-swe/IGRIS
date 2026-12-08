#!/bin/bash
set -e

DB_NAME="${POSTGRES_DB:-igris_quant}"
export DATABASE_URL="${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/${DB_NAME}?schema=public}"
export PORT="${PORT:-5000}"

if [ -d "/var/lib/postgresql/data" ] && [ ! -d "/var/lib/postgresql/data/base" ]; then
    echo "Initializing local PostgreSQL cluster..."
    mkdir -p /var/run/postgresql
    chown -R postgres:postgres /var/run/postgresql /var/lib/postgresql/data
    su postgres -c "pg_ctl initdb -D /var/lib/postgresql/data"
    echo "host all all 127.0.0.1/32 scram-sha-256" >> /var/lib/postgresql/data/pg_hba.conf
fi

if command -v pg_ctl >/dev/null 2>&1 && [ -d "/var/lib/postgresql/data/base" ]; then
    su postgres -c "pg_ctl start -D /var/lib/postgresql/data -o '-p 5432' -l /tmp/postgres.log" || true
    until su postgres -c "pg_isready -p 5432" > /dev/null 2>&1; do
      sleep 1
    done
    su postgres -c "psql -d postgres -c \"CREATE DATABASE ${DB_NAME};\"" 2>/dev/null || true
fi

SCHEMA_PATH="../database/prisma/schema.prisma"
if [ -d "../database/prisma/migrations" ]; then
    echo "Applying Prisma migrations..."
    npx prisma migrate deploy --schema="${SCHEMA_PATH}"
else
    echo "Syncing Prisma schema (non-destructive, no --accept-data-loss)..."
    npx prisma db push --schema="${SCHEMA_PATH}"
fi

echo "Starting IGRIS Express backend on port ${PORT}..."
exec node dist/server.js
