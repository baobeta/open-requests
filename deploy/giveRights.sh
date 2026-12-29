set -eu
PGPASSWORD=$(cat /run/secrets/database-password)
PROGRAM_PASSWORD=$(cat /run/secrets/program-password)
export PGPASSWORD PROGRAM_PASSWORD
psql --no-psqlrc --quiet --set=ON_ERROR_STOP=1 <<'SQL'
SET log_min_error_statement = panic;
\getenv program_password PROGRAM_PASSWORD
SELECT 'CREATE ROLE open_requests_program' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'open_requests_program') \gexec
ALTER ROLE open_requests_program WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'program_password';
GRANT USAGE ON SCHEMA public, drizzle TO open_requests_program;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO open_requests_program;
GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO open_requests_program;
SQL
echo 'The page and the worker may use the tables, and nothing else'
